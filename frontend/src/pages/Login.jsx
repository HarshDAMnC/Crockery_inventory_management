import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Chrome, LockKeyhole, Store } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
export default function Login() {
  const { signIn, signInWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const googleEnabled = import.meta.env.VITE_ENABLE_GOOGLE_AUTH === "true";
  async function googleLogin() {
    setError("");
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err.message || "Google sign-in failed.");
      setBusy(false);
    }
  }
  async function submit(event) {
    event.preventDefault(); setError(""); setBusy(true);
    try { await signIn(email.trim(), password); navigate("/", { replace: true }); }
    catch (err) { setError(err.message || "Unable to sign in."); }
    finally { setBusy(false); }
  }
  return <div className="login-screen">
    <div className="login-aside">
      <div className="login-brand"><span className="brand-mark"><Store size={20} /></span><strong>Crockery Desk</strong></div>
      <div className="login-illustration"><div className="plate plate-one" /><div className="plate plate-two" /><div className="plate plate-three" /><span className="illustration-stamp">STORE OPERATIONS · 01</span></div>
      <div className="login-aside-copy"><span>KEEP THE SHELVES IN ORDER</span><h1>Good stock.<br />Clear numbers.<br /><em>Calm operations.</em></h1><p>A focused workspace for the everyday rhythm of your store.</p></div><small className="aside-footer">INVENTORY & SALES MANAGEMENT</small>
    </div>
    <div className="login-main"><div className="login-form-wrap"><span className="mobile-brand"><Store size={19} /> Crockery Desk</span><div className="login-kicker"><LockKeyhole size={15} /> PRIVATE STORE ACCESS</div><h2>Welcome back.</h2><p className="login-subtitle">Sign in with your store email address and password.</p>
      {error && <div className="form-error">{error}</div>}
      <form onSubmit={submit} className="login-form">
        <label>Email address<input type="email" autoComplete="username" placeholder="you@store.com" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        <button className="button button-primary button-full" type="submit" disabled={busy}>{busy ? "Signing in…" : <>Sign in <ArrowRight size={17} /></>}</button>
      </form>
      {googleEnabled && <><div className="login-divider"><span>OR</span></div><button className="button button-secondary button-full google-button" type="button" onClick={googleLogin} disabled={busy}><Chrome size={16} /> Continue with Google</button></>}
      <p className="login-footnote">Access is limited to accounts created by the store administrator in Supabase. Public registration is disabled.</p>
    </div><span className="login-version">CROCKERY DESK <span>·</span> A QUIETLY CAPABLE STORE TOOL</span></div>
  </div>;
}