import "./review.css";
import SubmissionNotice from "../SubmissionNotice";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { api } from "../../../utils/api/http";
import ViolationPage from "../../../forms/ViolationPage";
import AssignmentStaffReview from "./AssignmentStaffReview";

type Task = { punishmentId: string; studentEmail: string; infractionName: string;
  state: string; officeId: string; historicalException?: boolean; officeStatus: string };
const labels: Record<string, string> = {
  ASSIGNED: "Ready to start", IN_PROGRESS: "In progress", SUBMITTED: "Awaiting review",
  COMPLETED: "Approved", REJECTED: "Revision requested", UNAVAILABLE: "Reflection configuration unavailable"
};

export default function ReflectionTasks({ student = false, onCount }: { student?: boolean; onCount?: (count: number) => void }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [history, setHistory] = useState<Task[]>();
  const showHistory = !!history;
  const [selected, setSelected] = useState<Task>();
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  const dirty = useRef(false);
  const save = useRef<() => Promise<boolean>>();
  const refresh = useCallback(async () => {
    try {
      const result = await api.get<Task[]>("/assignments/v1/cases/reflections");
      const active = result.data.filter(t => ["OPEN", "PENDING"].includes(t.officeStatus));
      onCount?.(active.filter(t => ["ASSIGNED","REJECTED","IN_PROGRESS"].includes(t.state)).length);
      setTasks(active);
      if (showHistory) {
        const past = await api.get<Task[]>("/assignments/v1/cases/reflections?history=true");
        setHistory(past.data.filter(t => t.officeStatus === "CLOSED"));
      }
      setFailed(false);
    } catch { setFailed(true); }
  }, [onCount, showHistory]);
  useEffect(() => {
    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("reps:reflection-reviewed", refresh);
    window.addEventListener("reps:office-closed", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("reps:reflection-reviewed", refresh);
      window.removeEventListener("reps:office-closed", refresh);
    };
  }, [refresh]);
  async function close() {
    if (dirty.current && !await save.current?.()) return;
    setSelected(undefined);
    void refresh();
  }
  const confirmation = <SubmissionNotice message={notice} dismiss={() => setNotice("")} />;
  if (failed && !selected) return <>{confirmation}<Button onClick={refresh}>Retry loading reflections</Button></>;
  const historical = selected?.officeStatus === "CLOSED";
  const pending = tasks.filter(t => student ? ["ASSIGNED","REJECTED","IN_PROGRESS"].includes(t.state) : t.state === "SUBMITTED");
  return <section className="reflection-tasks" aria-label="Level 4 reflections">
    {confirmation}
    <details open={pending.length > 0}>
      <summary>Level 4 reflections · {pending.length} {student ? "to do" : "to review"}</summary>
      <div className="reflection-list">
      {!tasks.length && <p>No active Level 4 cases.</p>}
      <Button onClick={() => setHistory(showHistory ? undefined : [])}>{showHistory ? "Hide history" : "Reflection history"}</Button>
      <Button onClick={refresh}>Refresh reflections</Button>
      {[...pending, ...tasks.filter(t => !pending.includes(t))].map(t => <article key={t.punishmentId} className={pending.includes(t) ? "needs-action" : ""}>
        <strong>{t.infractionName}{!student && " · " + t.studentEmail}</strong>
        <div>{t.state === "COMPLETED" ? "Approved · Awaiting administrator closure" : labels[t.state]} · Office referral {t.officeStatus.toLowerCase()}</div>
        {!student && <small>Office ID {t.officeId}</small>}
        <div><Button variant="outlined" onClick={() => setSelected(t)}>
          {!student && t.state === "SUBMITTED" ? "Review reflection" : "View reflection"}
        </Button></div>
      </article>)}
      {history && <section aria-label="Closed reflection history">
        <h3>Closed office referrals · Read only</h3>
        {!history.length && <p>No closed cases found.</p>}
        {history.map(t => <article key={t.punishmentId}>
          <strong>{t.infractionName} · {t.studentEmail}</strong>
          <div>{t.historicalException ? "Closed without approval · " : ""}{labels[t.state]} · {t.officeId}</div>
          <Button onClick={() => setSelected(t)}>View history</Button>
        </article>)}
      </section>}
      </div>
    </details>
    {selected && (student ? <Dialog open fullWidth maxWidth="sm" onClose={close}>
      <DialogTitle>My reflection</DialogTitle>
      <DialogContent dividers>
        <ViolationPage readOnlyHistory={historical} reflectionId={selected.punishmentId} onReflectionSubmitted={() => {
          setTasks(current => current.map(t => t.punishmentId === selected.punishmentId ? {...t, state: "SUBMITTED"} : t));
          setSelected(undefined);
          setNotice("Your reflection was submitted for review by your teacher or a school administrator.");
          void refresh();
        }} onDirtyChange={value => { dirty.current = value; }}
          onSaveReady={fn => { save.current = fn; }} />
      </DialogContent>
      <DialogActions><Button onClick={close}>Return to dashboard</Button></DialogActions>
    </Dialog> : <AssignmentStaffReview readOnlyHistory={historical} id={selected.punishmentId} onClose={close} onSaved={refresh} />)}
  </section>;
}
