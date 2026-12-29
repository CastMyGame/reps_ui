import "./review.css";
import React, { useEffect, useRef, useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { AssignmentTemplate } from "../../../types/assignments";
import { api } from "../../../utils/api/http";
import { canCustomizeAssignments } from "../../../utils/api/assignmentApi";
import { AssignmentView, WorkCommand, assignmentError, changeAssignment, loadAssignment } from "../../../utils/api/assignmentLifecycle";

export default function AssignmentStaffReview({ id, readOnlyHistory, onClose, onSaved, onResolve }: {
  id: string; readOnlyHistory?: boolean; onClose: () => void; onSaved: () => void; onResolve?: () => void;
}) {
  const [view, setView] = useState<AssignmentView>();
  const [templates, setTemplates] = useState<AssignmentTemplate[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const lock = useRef(false);
  const pending = useRef<{ key: string; command: WorkCommand }>();
  useEffect(() => {
    let active = true;
    loadAssignment(id).then(v => { if (active) { setView(v); setTemplateId(v.recovery?.originalId || ""); setFeedback(v.work.template?.level === 4 ? "" : v.work.feedback || ""); } }).catch(e => { if(active) setError(assignmentError(e)); }).finally(() => { if(active) setLoading(false); });
    Promise.all([api.get<AssignmentTemplate[]>("/assignments/v1/templates"), canCustomizeAssignments().catch(() => false)])
      .then(([r, enabled]) => { if(active) setTemplates(enabled ? r.data : r.data.filter(t => t.createdBySystem && !t.createdByUserId && !t.schoolId)); })
      .catch(() => { if(active) setCatalogError("Template catalog could not be loaded. Close and reopen this panel to retry."); });
    return () => { active = false; };
  }, [id]);
  const change = async (operation: string, details: Partial<WorkCommand>) => {
    if (!view || lock.current) return;
    lock.current = true; setBusy(true); setError(""); setMessage("");
    try {
    const key = JSON.stringify({ operation, version: view.work.version, ...details });
    if (pending.current?.key !== key) pending.current = { key, command: { version: view.work.version, actionId: crypto.randomUUID(), ...details } };
      const saved = await changeAssignment(id, operation, pending.current.command);
      setView(saved); pending.current = undefined;
      setMessage(operation === "bind" ? "Fresh attempt attached. Prior responses and history were preserved." : saved.work.template?.level === 4 ? "Review saved. Office closure requires approval and administrator remediation." : "Review saved. Notification delivery is tracked separately.");
      onSaved();
    } catch (e) { setError(assignmentError(e)); }
    finally { lock.current = false; setBusy(false); }
  };
  return <Dialog open onClose={() => { if (!lock.current) onClose(); }} aria-labelledby="assignment-staff-review-title" fullWidth maxWidth="sm">
    <DialogTitle id="assignment-staff-review-title">Assignment work and review</DialogTitle>
    <DialogContent dividers>
    {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    {!view ? <p>{loading ? "Loading saved work…" : "Saved work could not be loaded. Close and reopen this panel to retry."}</p> : <>
      <p>Assignment: {view.work.state.replace(/_/g, " ")}{view.work.template?.level === 4 ? " · Level 4 reflection · " + view.work.template.infractionName : " · Case: " + view.caseStatus}</p>
      <details><summary>Original case record and legacy history</summary>
        {view.originalRecord?.map((entry,index) => <p key={index}>{entry}</p>)}
        {Object.entries(view.legacyAnswerHistory || {}).map(([date,entries]) => <article key={date}><h4>{date}</h4>{entries.map((entry,index)=><p key={index}>{entry}</p>)}</article>)}
      </details>
      {!view.available && <p role="alert">Assignment unavailable. {view.work.unavailableReason}</p>}
      {view.work.restorativeResolution && <p>Resolved through restorative conversation by {view.work.restorativeResolution.teacherEmail}
        {" · "}{new Date(view.work.restorativeResolution.resolvedAt).toLocaleString()}. {view.work.restorativeResolution.reason}</p>}
      {view.canResolveRestoratively && onResolve && <Button type="button" disabled={busy} onClick={onResolve}>Resolve through restorative conversation</Button>}
      {!!view.work.template?.questions?.length && <h3>Student responses</h3>}
      {view.work.template?.questions?.map(q => <article className="review-response" key={q.id}><h4>{q.prompt}</h4><p>{view.work.answers[q.id]?.text ||
        view.work.answers[q.id]?.optionIds?.map(id => q.options?.find(o => o.id === id)?.label || id).join(", ") || "No answer saved"}</p>
        {view.work.answers[q.id]?.retryText && <p>Retry: {view.work.answers[q.id].retryText}</p>}</article>)}
      {view.work.submissions?.map(s => <details key={s.id}><summary>{s.outcome}{!s.template && " · Original question wording unavailable"} · {s.reviewer && s.reviewedAt ? s.reviewer + " · " + new Date(s.reviewedAt).toLocaleString() : s.submittedAt}</summary>
        {Object.entries(s.answers || {}).map(([key, answer]) => <p key={key}>{s.template?.questions?.find(q => q.id === key)?.prompt || key}: {answer.text || answer.optionIds?.map(id => s.template?.questions?.find(q => q.id === key)?.options?.find(o => o.id === id)?.label || id).join(", ")}</p>)}
        {s.feedback && <p>Feedback: {s.feedback}</p>}
      </details>)}
      {!readOnlyHistory && view.available && view.work.state === "SUBMITTED" && <>
        <label className="review-field">Feedback to student (optional)<textarea rows={5} aria-describedby="review-help" value={feedback} onChange={e => setFeedback(e.target.value)} disabled={busy} maxLength={2000} /></label>
        <p id="review-help">The student can read this feedback. Include a suggestion when requesting a revision.</p>
        <button type="button" disabled={busy} onClick={() => void change("review", { decision: "ACCEPT", feedback })}>{view.work.template?.level === 4 ? "Approve reflection" : "Accept and close assignment"}</button>{" "}
        <button type="button" disabled={busy || !feedback.trim()} onClick={() => void change("review", { decision: "REJECT", feedback })}>Request revision</button>
      </>}
      {!readOnlyHistory && !view.available && view.recovery && view.caseStatus === "OPEN" && <>
        {catalogError && <p role="alert">{catalogError}</p>}
        <p>Attach the intended active template for this infraction and level. This is an explicit staff action; no automatic replacement is made.</p>
        <label>Template<select aria-label="Template" value={templateId} onChange={e => setTemplateId(e.target.value)} disabled={busy}>
          <option value="">Choose the intended assignment</option>
          {view.recovery.originalId && <option value={view.recovery.originalId}>Original reference · {view.recovery.originalId}</option>}
          {view.recovery.releaseId && view.recovery.releaseId !== view.recovery.originalId &&
            <option value={view.recovery.releaseId}>Active REPS curriculum · {view.recovery.releaseId}</option>}
          {templates.filter(t => t.active !== false && t.id !== view.recovery?.originalId &&
            t.infractionName === view.recovery?.category && String(t.level) === view.recovery?.level).map(t => <option key={t.id} value={t.id}>{t.infractionName} · level {t.level} · {t.name || t.id}</option>)}
        </select></label>
        <p>{view.recovery.category} · Level {view.recovery.level}. This starts a fresh attempt. Earlier answers and grades stay in history and cannot count toward the new attempt.</p>
        <label>Recovery explanation<textarea aria-label="Recovery explanation" value={feedback} onChange={e => setFeedback(e.target.value)} disabled={busy} maxLength={2000} /></label>
        <label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} disabled={busy} />I verified this assignment and authorize recovery. Existing descriptions and submission history will be preserved.</label>
        <button type="button" disabled={busy || !templateId || !confirmed || !feedback.trim()} onClick={() => void change("bind", { templateId, confirmRestart: true, feedback })}>Attach assignment</button>
      </>}
    </>}
    </DialogContent>
    <DialogActions><Button type="button" onClick={onClose} disabled={busy}>Close</Button></DialogActions>
  </Dialog>;
}
