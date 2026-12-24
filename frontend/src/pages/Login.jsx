// Two separate sign-in screens. Neither mentions or links to the other.
// Staff sign in with a password. Clients need only their email, once the studio has added them.
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { signIn, setupStatus, setupAdmin } from "../lib/auth.js";
import { logoUrl } from "../lib/fx.js";
import { useTheme } from "../lib/theme.jsx";
import PasswordInput from "../components/PasswordInput.jsx";

function Card({ intro, title, children }) {
  useTheme("auth");
  useEffect(() => { document.title = title + " · LSPACE Studio"; }, [title]);
  return <main className="auth">
    <div className="card">
      <header><img src={logoUrl} alt="L-Space" width="52" height="52" /><div><h1>LSPACE Studio</h1><small>{intro}</small></div></header>
      <h2 style={{ marginTop: 6 }}>{title}</h2>
      {children}
    </div>
  </main>;
}

function SignInForm({ kind, after }) {
  const navigate = useNavigate(), staff = kind === "staff";
  const [params] = useSearchParams();
  const [err, setErr] = useState(params.get("expired") ? "Your session ended. Please sign in again." : "");
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true); setErr("");
    try { await signIn(kind, String(f.get("email")), staff ? String(f.get("password")) : undefined); navigate(after, { replace: true }); }
    catch (x) { setErr(x.message); setBusy(false); const box = staff ? e.target.password : e.target.email; if (staff) box.value = ""; box.focus(); }
  }
  return <form onSubmit={submit}>
    <label>Email<input name="email" type="email" autoComplete={staff ? "username" : "email"} required autoFocus maxLength={200} /></label>
    {staff ? <label>Password<PasswordInput name="password" autoComplete="current-password" required maxLength={200} /></label> : <p className="m">Use the email you gave the LSPACE team. No password is needed.</p>}
    {err && <p className="warn" role="alert">{err}</p>}
    <p><button className="p" disabled={busy} style={{ width: "100%" }}>{busy ? "Signing in…" : "Sign in"}</button></p>
    {staff && <Forgot />}
  </form>;
}

/** "Forgot password?": the app sends no emails, so a reset is done by a person who can set passwords. */
function Forgot() {
  const [open, setOpen] = useState(false);
  return <div className="forgot">
    <button type="button" className="linkish" onClick={() => setOpen(!open)} aria-expanded={open}>Forgot password?</button>
    {open && <p className="m">Ask another admin to sign in and open <b>People › Logins</b>, then press <b>Reset password</b> next to your name. Sign in with the new password and the app will ask you to choose your own.</p>}
  </div>;
}

/** First run only: create the admin account. Shown while the server says no admin exists yet. */
function CreateAdminForm({ tokenRequired }) {
  const navigate = useNavigate();
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (f.password !== f.again) { setErr("The passwords do not match"); return; }
    setBusy(true); setErr("");
    try { await setupAdmin({ name: f.name, email: f.email, password: f.password, token: f.token }); navigate("/", { replace: true }); }
    catch (x) { setErr(x.status === 404 ? "The admin account has already been created. Please sign in." : x.message); setBusy(false); }
  }
  return <form onSubmit={submit}>
    <p className="m" style={{ marginTop: 0 }}>Set up the studio's admin account. This is only possible once. After that, team logins are added by the admin in People › Logins.</p>
    <label>Your name<input name="name" autoComplete="name" required autoFocus maxLength={80} /></label>
    <label>Email<input name="email" type="email" autoComplete="email" required maxLength={200} /></label>
    <label>Password (at least 8 characters)<PasswordInput name="password" autoComplete="new-password" required minLength={8} maxLength={200} /></label>
    <label>Repeat password<PasswordInput name="again" autoComplete="new-password" required minLength={8} maxLength={200} /></label>
    {tokenRequired && <label>Setup code (from the server's .env)<PasswordInput name="token" autoComplete="off" required /></label>}
    {err && <p className="warn" role="alert">{err}</p>}
    <p><button className="p" disabled={busy} style={{ width: "100%" }}>{busy ? "Creating account…" : "Create admin account"}</button></p>
  </form>;
}

export function StaffLogin() {
  const [setup, setSetup] = useState(null), [create, setCreate] = useState(false);
  useEffect(() => { setupStatus().then((s) => { setSetup(s); setCreate(!!s.needed); }); }, []);
  if (!setup) return <Card intro="Team workspace" title="Studio sign in"><p className="m pulse">Loading…</p></Card>;
  return <Card intro="Team workspace" title={create ? "Create admin account" : "Studio sign in"}>
    {create ? <CreateAdminForm key="c" tokenRequired={setup.tokenRequired} /> : <SignInForm key="s" kind="staff" after="/" />}
    {setup.needed && <p className="m" style={{ textAlign: "center", marginBottom: 0 }}>
      {create ? "Already set up? " : "No admin account yet? "}
      <button type="button" onClick={() => setCreate(!create)}>{create ? "Sign in" : "Create account"}</button>
    </p>}
  </Card>;
}

export function ClientLogin() {
  return <Card intro="Your project, designs and invoices" title="Client portal"><SignInForm kind="client" after="/client/dashboard" /></Card>;
}
