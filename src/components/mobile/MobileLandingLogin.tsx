import { confirmedLogin, loginFailure } from "../../security/accountAccessFeedback";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import GoogleIcon from "@mui/icons-material/GMobiledataRounded";
import { baseUrl } from "../../utils/jsonData";
import "./mobile-landing.css";
import { useGoogleSignIn } from "../../security/useGoogleSignIn";
import "../../security/google-sign-in.css";

const MobileLandingLogin = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const googleSignIn = useGoogleSignIn();
  const loginPending = useRef(false);

  useEffect(() => {
    if (!window.matchMedia("(max-width: 767px), (pointer: coarse)").matches) {
      navigate("/login", { replace: true });
    }
  }, [navigate]);

  const routeByRole = (role: string) => {
    if (role === "ADMIN") return navigate("/m/admin");
    if (role === "TEACHER") return navigate("/m/teacher");
    if (role === "STUDENT") return navigate("/m/student");
    if (role === "GUIDANCE") return navigate("/dashboard/guidance");
    setError("Your account does not have a valid REPS role.");
  };

  const handlePasswordLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loginPending.current || googleSignIn.pending) return;
    const formData = new FormData(event.currentTarget);
    const username = String(formData.get("username") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    if (!username || !password) { setError("Enter your username and password."); return; }
    loginPending.current = true;
    setError("");
    setLoading(true);
    try {
      const response = await axios.post(`${baseUrl}/auth`, { username, password });
      const confirmed = confirmedLogin(response.data);
      if (!confirmed) { setError(loginFailure()); return; }
      const { user, token, role } = confirmed;

      sessionStorage.setItem("Authorization", token);
      sessionStorage.setItem("loginMethod", "PASSWORD");
      sessionStorage.setItem("userName", user.firstName || user.username || "");
      sessionStorage.setItem("schoolName", user.school ?? user.schoolName ?? "");
      sessionStorage.setItem("email", user.username || "");
      sessionStorage.setItem("role", role);
      routeByRole(role);
    } catch (error) {
      setError(loginFailure(error));
    } finally {
      loginPending.current = false;
      setLoading(false);
    }
  };

  return <main className="mobile-login-app">
    <section className="mobile-login-card">
      <img src="/repsLogo.png" alt="REPS" className="mobile-login-logo" />
      <p className="mobile-login-eyebrow">REPS DISCIPLINE</p>
      <h1>Welcome back</h1>
      <p>Sign in to manage the moments that matter at your school.</p>
      <form className="mobile-login-form" onSubmit={handlePasswordLogin} aria-label="Sign in with password" aria-busy={loading}>
        <label htmlFor="mobile-username">Username or email</label>
        <input id="mobile-username" name="username" type="text" autoComplete="username" disabled={loading} required />
        <label htmlFor="mobile-password">Password</label>
        <input id="mobile-password" name="password" type="password" autoComplete="current-password" disabled={loading} required />
        <button type="submit" className="mobile-login-submit" disabled={loading || googleSignIn.pending}>
          {loading ? "Signing in…" : "Sign In"}
        </button>
        <a href="/set-password">Have a school setup credential?</a>
        <a className="mobile-login-forgot" href="/forgot-password">Forgot password?</a>
        {error && <p className="mobile-login-error" role="alert">{error}</p>}
      </form>
      <div className="mobile-login-divider"><span>or continue with</span></div>
      <button type="button" className="mobile-login-google" disabled={loading || googleSignIn.pending}
        aria-busy={googleSignIn.pending} onClick={googleSignIn.signIn}>
        <GoogleIcon aria-hidden="true" /><span>{googleSignIn.pending ? "Opening Google…" : "Sign in with Google"}</span>
      </button>
      {googleSignIn.error && <p className="mobile-login-error" role="alert">{googleSignIn.error}</p>}
    </section>
    <p className="mobile-login-footer">Secure school access · Google sign-in</p>
  </main>;
};

export default MobileLandingLogin;
