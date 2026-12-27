import React, { useEffect, useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { api } from "src/utils/api/http";
import "../referrals/review.css";
import AssignmentStaffReview from "../referrals/AssignmentStaffReview";

interface Review {
  student?: string;
  studentEmail: string;
  teacherEmail: string;
  date?: string;
  officeCode?: string;
  infraction?: string;
  level?: string;
  incident?: string;
  additionalEntries: string[];
  history: {date: string; level: string; incident?: string; assignmentState?: string; resolution?: string}[];
  reflectionStatus?: string;
  reflectionCaseId?: string;
  closureBlock?: string;
  reviews: {reviewer: string; reviewedAt: string; outcome: string; feedback?: string}[];
  status: string;
  closedBy?: string;
  closedOn?: string;
  remediation?: string;
  closedExplanation?: string;
}

const display = (value?: string) => value?.trim() ? value : "Unavailable";
const state = (value?: string) => value?.replace(/_/g, " ").toLowerCase() || "Unavailable";

export default function OfficeReviewDialog({ id, dismiss, onClosed }: {
  id: string; dismiss: () => void; onClosed: () => void;
}) {
  const [review, setReview] = useState<Review>();
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [revision, setRevision] = useState(0);
  function reload() {
    setReviewing(false);
    setReview(undefined);
    setError("");
    setRevision(value => value + 1);
  }
  useEffect(() => {
    let active = true;
    api.get<Review>(`/officeReferral/v1/${encodeURIComponent(id)}/review`)
      .then(response => { if (active) setReview(response.data); })
      .catch(() => { if (active) setError("Referral details could not be loaded. Close and reopen to retry."); });
    return () => { active = false; };
  }, [id, revision]);

  const closed = review?.status === "CLOSED";
  const blocked = review?.closureBlock;
  if (reviewing && review?.reflectionCaseId) return <AssignmentStaffReview id={review.reflectionCaseId}
    onClose={reload} onSaved={() => {
      window.dispatchEvent(new Event("reps:reflection-reviewed"));
      reload();
    }} />;
  async function resolve() {
    if (!review || blocked || closed || saving || !comment.trim()) return;
    setSaving(true);
    try {
      const response = await api.post("/officeReferral/v1/closeId", { id, comment: comment.trim() });
      const office = response.data?.officeReferral;
      if (office?.officeReferralId !== id || office.status !== "CLOSED") throw new Error("Closure unconfirmed");
      // The close response deliberately omits private remediation. Verify it on the admin-only read.
      const { data } = await api.get<Review>(`/officeReferral/v1/${encodeURIComponent(id)}/review`);
      if (data.status !== "CLOSED" || data.remediation !== comment.trim()) {
        setSaving(false);
        setError("The saved record does not match your remediation. Copy your notes and check the closed referral before retrying.");
        return;
      }
      onClosed();
    } catch {
      setError("Could not confirm closure. Your remediation is still here. Check your connection and retry.");
      setSaving(false);
    }
  }

  return <Dialog open fullWidth maxWidth="sm" aria-labelledby="office-review-title" onClose={() => { if (!saving) dismiss(); }}>
    <DialogTitle id="office-review-title">{closed ? "Closed office referral" : "Review office referral"}</DialogTitle>
    <DialogContent dividers className="office-review">
      {!review && !error && <p role="status">Loading incident details…</p>}
      {review && <>
        <dl>
          <dt>Student</dt><dd>{review.student && <strong>{review.student}<br /></strong>}{display(review.studentEmail)}</dd>
          <dt>Submitted by</dt><dd>{display(review.teacherEmail)}</dd>
          <dt>Created</dt><dd>{display(review.date)}</dd>
          <dt>Office reason</dt><dd>{display(review.officeCode)}</dd>
          <dt>Infraction</dt><dd>{display(review.infraction)}{review.level && " · Level " + review.level}</dd>
        </dl>
        <h3>Original incident description</h3>
        <div className="review-response">{display(review.incident)}</div>
        {review.additionalEntries?.length > 0 && <>
          <h3>Additional historical entries</h3>
          {review.additionalEntries.map((item, i) => <p key={i}>{display(item)}</p>)}
        </>}
        <h3>Prior interventions</h3>
        {review.history?.length ? <ul>{review.history.map((item, i) => <li key={i}>
          <strong>Level {item.level} · Closed {display(item.date)}</strong>
          <p>{display(item.incident)}</p>
          <p>Assignment status: {state(item.assignmentState)}</p>
          <p>Resolution: {display(item.resolution)}</p>
        </li>)}</ul> : <p>No linked intervention history available.</p>}
        <h3>Reflection review</h3>
        <p>{review.reflectionStatus ? "Status: " + state(review.reflectionStatus) : "No linked reflection available."}</p>
        {review.reflectionStatus?.startsWith("OPTIONAL_") && <p>Optional reflection. You can resolve this incident independently.</p>}
        {review.reflectionStatus === "OPTIONAL_SUBMITTED" && review.reflectionCaseId &&
          <Button onClick={() => setReviewing(true)}>Review optional reflection</Button>}
        {review.reviews?.map((entry, index) => <div key={index}>
          <p>{state(entry.outcome)} · {display(entry.reviewer)} · {new Date(entry.reviewedAt).toLocaleString()}</p>
          <p>Feedback to student: {entry.feedback || "None recorded"}</p>
        </div>)}
        {review.reflectionStatus && !review.reviews?.length && <p>No review recorded.</p>}
        {(closed || review.remediation || review.closedExplanation) && <>
          <h3>Office resolution</h3>
          {closed && <p>Closed by {display(review.closedBy)} · {display(review.closedOn)}</p>}
          <p>Administrator remediation: {display(review.remediation)}</p>
          {review.closedExplanation && <p>Resolution details: {review.closedExplanation}</p>}
        </>}
        {!closed && blocked && <>
          <p role="status">{blocked}</p>
          {review.reflectionStatus === "SUBMITTED" && review.reflectionCaseId &&
            <Button variant="contained" onClick={() => setReviewing(true)}>Review reflection</Button>}
          <Button onClick={reload}>Refresh status</Button>
        </>}
        {!closed && !blocked && <>
          <label className="review-field">Administrator remediation (required)
            <textarea rows={5} value={comment} disabled={saving} onChange={e => setComment(e.target.value)} />
          </label>
        </>}
      </>}
      {error && <p role="alert">{error}</p>}
    </DialogContent>
    <DialogActions>
      <Button disabled={saving} onClick={dismiss}>{closed ? "Done" : "Cancel"}</Button>
      {review && !closed && <Button variant="contained" disabled={saving || !!blocked || !comment.trim()} onClick={resolve}>
        {saving ? "Saving…" : "Close Referral"}
      </Button>}
    </DialogActions>
  </Dialog>;
}
