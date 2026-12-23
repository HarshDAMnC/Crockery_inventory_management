import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, LockKeyhole, Store } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
export default function Login() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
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
    <div className="login-main"><div className="login-form-wrap"><span className="mobile-brand"><Store size={19} /> Crockery Desk</span><div className="login-kicker"><LockKeyhole size={15} /> PRIVATE STORE ACCESS</div><h2>Welcome back.</h2><p className="login-subtitle">Sign in with the account invited by your store administrator.</p>
      {error && <div className="form-error">{error}</div>}
      <form onSubmit={submit} className="login-form">
        <label>Email address<input type="email" autoComplete="username" placeholder="you@store.com" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        <button className="button button-primary button-full" type="submit" disabled={busy}>{busy ? "Signing in…" : <>Sign in <ArrowRight size={17} /></>}</button>
      </form><p className="login-footnote">Access is invitation-only. Contact your store administrator if you need an account.</p>
    </div><span className="login-version">CROCKERY DESK <span>·</span> A QUIETLY CAPABLE STORE TOOL</span></div>
  </div>;
}