import React, { useEffect, useRef, useState } from "react";
import { Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, TextField } from "@mui/material";
import { AssignmentView, WorkCommand, assignmentError, changeAssignment, loadAssignment } from "../../../utils/api/assignmentLifecycle";

export default function RestorativeResolutionDialog({ id, onClose, onResolved }: {
  id: string;
  onClose: () => void;
  onResolved: (saved: AssignmentView) => void;
}) {
  const [view, setView] = useState<AssignmentView>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const pending = useRef<WorkCommand>();

  useEffect(() => {
    let active = true;
    loadAssignment(id).then(saved => { if (active) setView(saved); })
      .catch(failure => { if (active) setError(`Could not load the referral. ${assignmentError(failure)}`); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  async function resolve(event: React.FormEvent) {
    event.preventDefault();
    if (!view?.canResolveRestoratively || lock.current) return;
    const reason = note.trim();
    if (!reason || !confirmed) {
      setError(!reason ? "Enter a reason for the restorative resolution." : "Confirm that the restorative conversation took place.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      if (pending.current?.feedback !== reason || pending.current.version !== view.work.version) {
        pending.current = { version: view.work.version, actionId: crypto.randomUUID(), feedback: reason, confirmResolution: true };
      }
      const saved = await changeAssignment(id, "resolve", pending.current);
      if (saved.caseStatus !== "CLOSED" || saved.work.state !== "STAFF_RESOLVED" || !saved.work.restorativeResolution) {
        setError("The resolution could not be confirmed. Your reason is still here. Try again to check the saved result.");
        return;
      }
      onResolved(saved);
    } catch (failure: any) {
      setError(assignmentError(failure));
      if (failure?.response?.status === 409) {
        try {
          const latest = await loadAssignment(id);
          setView(latest);
          setError(latest.canResolveRestoratively
            ? "The referral changed. Review your reason and confirm again to resolve the latest version."
            : "The referral changed and can no longer be resolved here. Your reason is still shown.");
          setConfirmed(false);
        } catch { /* Keep the original error and entered reason. */ }
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const eligible = view?.canResolveRestoratively;
  return <Dialog open onClose={() => { if (!lock.current) onClose(); }} aria-labelledby="restorative-resolution-title" fullWidth maxWidth="sm">
    <form onSubmit={resolve}>
      <DialogTitle id="restorative-resolution-title">Close referral through a restorative conversation</DialogTitle>
      <DialogContent>
        {loading && <p role="status">Checking referral eligibility…</p>}
        {view && !eligible && <p>This referral is currently ineligible for restorative resolution. Open Assignment work to review its status.</p>}
        {error && <Alert severity="error">{error}</Alert>}
        {(eligible || note) && <>
          <TextField autoFocus={eligible} margin="normal" fullWidth multiline minRows={3} label="Resolution reason"
            value={note} onChange={event => setNote(event.target.value)} disabled={busy || !eligible} inputProps={{maxLength: 2000}} />
          {eligible && <FormControlLabel label="I confirm that I held a restorative conversation with the student."
            control={<Checkbox checked={confirmed} onChange={event => setConfirmed(event.target.checked)} disabled={busy} />} />}
        </>}
      </DialogContent>
      <DialogActions>
        <Button type="button" onClick={onClose} disabled={busy}>Cancel</Button>
        {eligible && <Button variant="contained" type="submit" disabled={busy}>
          {busy ? "Saving resolution…" : "Resolve through restorative conversation"}
        </Button>}
      </DialogActions>
    </form>
  </Dialog>;
}
