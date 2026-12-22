import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { api } from "../../../utils/api/http";
import ViolationPage from "../../../forms/ViolationPage";
import AssignmentStaffReview from "./AssignmentStaffReview";

type Task = { punishmentId: string; studentEmail: string; infractionName: string;
  state: string; officeId: string; officeStatus: string };
const labels: Record<string, string> = {
  ASSIGNED: "Ready to start", IN_PROGRESS: "In progress", SUBMITTED: "Awaiting review",
  COMPLETED: "Approved", REJECTED: "Revision requested", UNAVAILABLE: "No reflection assigned"
};

export default function ReflectionTasks({ student = false, onCount }: { student?: boolean; onCount?: (count: number) => void }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selected, setSelected] = useState<Task>();
  const [failed, setFailed] = useState(false);
  const dirty = useRef(false);
  const save = useRef<() => Promise<boolean>>();
  const refresh = useCallback(async () => {
    try {
      const result = await api.get<Task[]>("/assignments/v1/cases/reflections");
      onCount?.(result.data.filter(t => ["ASSIGNED","REJECTED","IN_PROGRESS"].includes(t.state)).length);
      setTasks(result.data);
      setFailed(false);
    } catch { setFailed(true); }
  }, [onCount]);
  useEffect(() => {
    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("reps:office-closed", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("reps:office-closed", refresh);
    };
  }, [refresh]);
  async function close() {
    if (dirty.current && !await save.current?.()) return;
    setSelected(undefined);
    void refresh();
  }
  if (failed && !selected) return <Button onClick={refresh}>Retry loading reflections</Button>;
  if (!tasks.length && !selected) return null;
  const pending = tasks.filter(t => student ? ["ASSIGNED","REJECTED","IN_PROGRESS"].includes(t.state) : t.state === "SUBMITTED");
  return <section aria-label="Level 4 reflections" style={{background:"#fff", color:"#173451", padding:"1rem", border:"1px solid #c7d9e6", borderRadius:12, marginBottom:12, overflowWrap:"anywhere"}}>
    <details open={pending.length > 0}>
      <summary style={{cursor:"pointer", fontWeight:700}}>Level 4 reflections · {pending.length} {student ? "to do" : "to review"}</summary>
      <p>Office decisions and reflection approvals are separate.</p>
      <Button onClick={refresh}>Refresh reflections</Button>
      {[...pending, ...tasks.filter(t => !pending.includes(t))].map(t => <article key={t.punishmentId} style={{paddingBlock:10, borderTop:"1px solid #dae5ed"}}>
        <strong>{t.infractionName}{!student && " · " + t.studentEmail}</strong>
        <div>{labels[t.state]} · Office referral {t.officeStatus.toLowerCase()}</div>
        {!student && <small>Office ID {t.officeId}</small>}
        <div><Button variant="outlined" onClick={() => setSelected(t)}>
          {!student && t.state === "SUBMITTED" ? "Review reflection" : "View reflection"}
        </Button></div>
      </article>)}
    </details>
    {selected && (student ? <Dialog open fullWidth maxWidth="sm" onClose={close}>
      <DialogTitle>My reflection</DialogTitle>
      <DialogContent dividers>
        <ViolationPage reflectionId={selected.punishmentId} onDirtyChange={value => { dirty.current = value; }}
          onSaveReady={fn => { save.current = fn; }} />
      </DialogContent>
      <DialogActions><Button onClick={close}>Return to dashboard</Button></DialogActions>
    </Dialog> : <AssignmentStaffReview id={selected.punishmentId} onClose={close} onSaved={refresh} />)}
  </section>;
}
