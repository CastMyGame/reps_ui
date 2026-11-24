import { FormEvent, useLayoutEffect, useRef, useState } from "react";
import { Alert, Box, Button, Container, TextField } from "@mui/material";
import axios from "axios";
import { baseUrl } from "../utils/jsonData";
import { passwordGuidance, passwordValidation, setupFailure } from "./accountAccessFeedback";
// Read and remove the bearer fragment once. Never store it in browser storage or send it in a URL.
export default function SetPassword({ legacyToken }: { legacyToken?: string }) {
  const legacy = legacyToken !== undefined;
  const [credential, setCredential] = useState(() =>
    legacyToken ?? window.location.hash.slice(1),
  );
  useLayoutEffect(() => {
    if (window.location.hash)
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
  }, []);
  const [emailLink] = useState(() => legacy || !!credential);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current || complete) return;
    const validation = passwordValidation(password, confirmation);
    if (validation) {
      setMessage(validation);
      return;
    }
    if (!credential.trim() || (!emailLink && !username.trim())) {
      setMessage("Enter your REPS username and school setup credential, or use the complete link from your latest setup email.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = legacy
        ? await axios.post(`${baseUrl}/reset-password`, { token: credential, newPassword: password })
        : await axios.post(`${baseUrl}/account-access/complete`, {
        username: emailLink ? undefined : username.trim(),
        credential,
        newPassword: password,
      });
      if (response.status !== (legacy ? 200 : 204)) throw new Error("Unconfirmed setup response");
      setCredential("");
      setPassword("");
      setConfirmation("");
      setComplete(true);
    } catch (error) {
      setMessage(setupFailure(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Container maxWidth="sm">
      <Box sx={{ py: 3, color: "text.primary", bgcolor: "background.paper", px: { xs: 2, sm: 3 }, borderRadius: 2 }}>
        <h1>Set your REPS password</h1>
        {complete ? (
          <Alert severity="success">
            Password saved. <a href="/login">Sign in to REPS</a> with your
            school username and new password.
          </Alert>
        ) : (
          <>
            <p>
              {emailLink
                ? "This link works once and expires after 24 hours."
                : "Enter the REPS username and setup credential your school gave you. No personal email is required. The credential works once, expires after 15 minutes, and allows five guesses."}
            </p>
            <p>
              Do not share your password with staff or classmates.
            </p>
            <p id="password-guidance">{passwordGuidance}</p>
            {message && <Alert severity="error">{message}</Alert>}
            <form onSubmit={submit} aria-label="Password setup" aria-busy={busy}>
              <fieldset disabled={busy} style={{ minWidth: 0, margin: 0, padding: 0, border: 0 }}>
                {!emailLink && (
                  <>
                    <TextField
                      required
                      fullWidth
                      margin="normal"
                      label="REPS username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="username"
                    />
                    <TextField
                      required
                      fullWidth
                      margin="normal"
                      label="School setup credential"
                      type="password"
                      value={credential}
                      onChange={(e) => setCredential(e.target.value)}
                      autoComplete="off"
                      inputProps={{
                        maxLength: 32,
                        autoCapitalize: "characters",
                        spellCheck: false,
                      }}
                    />
                  </>
                )}
                <TextField
                  required
                  fullWidth
                  margin="normal"
                  label="New password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  inputProps={{ minLength: 12, maxLength: 72, "aria-describedby": "password-guidance" }}
                />
                <TextField
                  required
                  fullWidth
                  margin="normal"
                  label="Confirm new password"
                  type="password"
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  autoComplete="new-password"
                />
                <Button type="submit" disabled={busy}>
                  {busy ? "Saving password…" : "Save password"}
                </Button>
              </fieldset>
            </form>
            <p><a href="/forgot-password">Request new setup instructions</a> · <a href="/login">Back to sign in</a></p>
            <p>
              Have a private school Google account?{" "}
              <a href="/login">Use Google sign-in</a> with your registered
              school account. Disabled accounts still need administrator
              approval.
            </p>
          </>
        )}
      </Box>
    </Container>
  );
}
