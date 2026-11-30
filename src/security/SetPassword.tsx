import { FormEvent, useCallback, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Alert, Box, Button, Container, TextField } from "@mui/material";
import axios from "axios";
import { baseUrl } from "../utils/jsonData";
import { passwordGuidance, passwordValidation, setupFailure } from "./accountAccessFeedback";
const readFragment = () => window.location.hash || (window.location.href.includes("#") ? "#" : "");
const missingLink = "No setup credential was supplied. Open your latest setup email or enter a new school setup credential.";
function fragmentContext(fragment: string) {
  const value = fragment.slice(1);
  const valid = /^[A-Za-z0-9_-]{1,128}$/.test(value);
  return {
    credential: valid ? value : "",
    emailLink: !!fragment,
    message: fragment && !valid
      ? "This setup link is incomplete or malformed. Request new setup instructions or ask your school administrator to reissue it."
      : "",
  };
}
// Bearer authority stays in this component only, including same-tab replacements.
export default function SetPassword({ legacyToken }: { legacyToken?: string }) {
  const location = useLocation();
  const legacy = legacyToken !== undefined;
  const initial = legacy
    ? { credential: legacyToken, emailLink: true, message: legacyToken ? "" : missingLink }
    : fragmentContext(readFragment());
  const [credential, setCredential] = useState(initial.credential);
  const [emailLink, setEmailLink] = useState(initial.emailLink);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState(initial.message);
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const generation = useRef(0);
  const [renderedGeneration, setRenderedGeneration] = useState(0);
  const mounted = useRef(false);
  const fragmentActive = useRef(!legacy && !!readFragment());
  const previousRoute = useRef<string>();
  const previousLegacy = useRef(legacyToken);
  const replaceContext = useCallback((next: ReturnType<typeof fragmentContext>, hasFragment: boolean) => {
    generation.current++;
    setRenderedGeneration(generation.current);
    fragmentActive.current = hasFragment;
    lock.current = false;
    setCredential(next.credential);
    setEmailLink(next.emailLink);
    setUsername(""); setPassword(""); setConfirmation("");
    setMessage(next.message); setComplete(false); setBusy(false);
  }, []);
  const adoptFragment = useCallback(() => {
    const fragment = readFragment();
    const next = fragmentContext(fragment);
    replaceContext({ ...next, message: fragment ? next.message : missingLink }, !!fragment);
    if (fragment) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }, [replaceContext]);
  useLayoutEffect(() => {
    const requestGeneration = generation;
    mounted.current = true;
    setRenderedGeneration(generation.current);
    const changed = (event: HashChangeEvent) => {
      if (legacy) return;
      // A router effect may already have consumed this event's fragment. Do not
      // clear its new context or resurrect an older queued hashchange event.
      if (readFragment()) adoptFragment();
      else if (fragmentActive.current && !new URL(event.newURL || window.location.href).hash) adoptFragment();
    };
    window.addEventListener("hashchange", changed);
    return () => { mounted.current = false; requestGeneration.current++; window.removeEventListener("hashchange", changed); };
  }, [legacy, adoptFragment]);
  useLayoutEffect(() => {
    const route = location.key + location.pathname + location.search;
    const navigated = previousRoute.current !== undefined && previousRoute.current !== route;
    previousRoute.current = route;
    if (legacy) {
      if (previousLegacy.current !== legacyToken)
        replaceContext({ credential: legacyToken, emailLink: true, message: legacyToken ? "" : missingLink }, false);
      previousLegacy.current = legacyToken;
      if (readFragment()) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    } else if (readFragment()) adoptFragment();
    else if (navigated && !location.hash) adoptFragment();
  }, [location.key, location.pathname, location.search, location.hash, legacy, legacyToken, adoptFragment, replaceContext]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!legacy && readFragment()) { adoptFragment(); return; }
    if (renderedGeneration !== generation.current) return;
    if (lock.current || complete) return;
    const validation = passwordValidation(password, confirmation);
    if (validation) {
      setMessage(validation);
      return;
    }
    if (!credential.trim() || (!emailLink && !username.trim())) {
      setMessage(emailLink
        ? "This setup link has no usable credential. Request new setup instructions or open the complete link from your latest setup email."
        : "Enter your REPS username and school setup credential, or use the complete link from your latest setup email.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setMessage("");
    const attempt = generation.current;
    const currentAttempt = () => mounted.current && attempt === generation.current;
    try {
      const response = legacy
        ? await axios.post(`${baseUrl}/reset-password`, { token: credential, newPassword: password })
        : await axios.post(`${baseUrl}/account-access/complete`, {
        username: emailLink ? undefined : username.trim(),
        credential,
        newPassword: password,
      });
      if (!currentAttempt()) return;
      if (response.status !== (legacy ? 200 : 204)) throw new Error("Unconfirmed setup response");
      setCredential("");
      setPassword("");
      setConfirmation("");
      setComplete(true);
    } catch (error) {
      if (currentAttempt()) setMessage(setupFailure(error));
    } finally {
      if (currentAttempt()) { lock.current = false; setBusy(false); }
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
                <Button
                  type="submit"
                  disabled={busy}
                  className="password-setup-submit"
                  disableRipple
                  sx={{
                    "&&": { color: "#fff", backgroundColor: "#25444c" },
                    "&&:hover": { backgroundColor: "#1b343c" },
                    "&&.Mui-disabled": { color: "#52636d", backgroundColor: "#dce3e6" },
                    "&&:focus-visible, &&.Mui-focusVisible": {
                      outline: "3px solid #1976d2", outlineOffset: "3px",
                    },
                  }}
                >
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
