import { FormEvent, useRef, useState } from "react";
import { Alert, Box, Button, Container, TextField } from "@mui/material";
import axios from "axios";
import { baseUrl } from "../utils/jsonData";
import { recoveryAcknowledgment, recoveryFailure } from "./accountAccessFeedback";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || complete) return;
    if (!email.trim()) { setError("Enter your registered REPS email."); return; }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await axios.post(`${baseUrl}/forgot-password`, { email: email.trim() });
      if (response.status !== 202) throw new Error("Unconfirmed recovery response");
      setComplete(true);
    } catch (requestError) {
      setError(recoveryFailure(requestError));
    } finally { lock.current = false; setBusy(false); }
  }
  return <Container component="main" maxWidth="sm">
    <Box sx={{ my: 3, p: { xs: 2, sm: 3 }, color: "text.primary", bgcolor: "background.paper", borderRadius: 2 }}>
      <h1>Request password setup</h1>
      <p>Use your registered REPS email. Your school must approve access first. Students without a private mailbox can ask their teacher for a school setup credential. Google login uses the same registered email; Gmail sending authorization is separate.</p>
      {error && <Alert severity="error">{error}</Alert>}
      {complete && <Alert severity="success">{recoveryAcknowledgment}</Alert>}
      <Box component="form" onSubmit={submit} aria-label="Account recovery" aria-busy={busy}>
        <TextField required fullWidth margin="normal" id="recovery-email" type="email" label="Enter email" autoComplete="email" value={email} disabled={busy || complete} onChange={e => setEmail(e.target.value)} />
        <Button type="submit" disabled={busy || complete} fullWidth variant="contained" sx={{ my: 2 }}>{busy ? "Requesting instructions…" : "Reset"}</Button>
      </Box>
      <p><a href="/login">Back to sign in</a> · <a href="/set-password">Use a school setup credential</a></p>
    </Box>
  </Container>;
}
