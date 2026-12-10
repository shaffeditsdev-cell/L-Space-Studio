// Two separate sign-in screens. Neither mentions or links to the other.
// Only the client screen offers "Create account"; staff accounts are made by the admin.
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { signIn, registerClient } from "../lib/auth.js";
import { logoUrl } from "../lib/fx.js";

function Card({ intro, title, children }) {
  useEffect(() => { document.title = title + " · L-Space Studio"; }, [title]);
  return <main className="auth">
    <div className="card">
      <header><img src={logoUrl} alt="L-Space" width="52" height="52" /><div><h1>L-Space Studio</h1><small>{intro}</small></div></header>
      <h2 style={{ marginTop: 6 }}>{title}</h2>
      {children}
    </div>
  </main>;
}

function SignInForm({ kind, after }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [err, setErr] = useState(params.get("expired") ? "Your session ended. Please sign in again." : "");
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true); setErr("");
    try { await signIn(kind, String(f.get("email")), String(f.get("password"))); navigate(after, { replace: true }); }
    catch (x) { setErr(x.message); setBusy(false); e.target.password.value = ""; e.target.password.focus(); }
  }
  return <form onSubmit={submit}>
    <label>Email<input name="email" type="email" autoComplete="username" required autoFocus maxLength={200} /></label>
    <label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={200} /></label>
    {err && <p className="warn" role="alert">{err}</p>}
    <p><button className="p" disabled={busy} style={{ width: "100%" }}>{busy ? "Signing in…" : "Sign in"}</button></p>
  </form>;
}

function CreateAccountForm() {
  const navigate = useNavigate();
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (f.password !== f.again) { setErr("The passwords do not match"); return; }
    setBusy(true); setErr("");
    try { await registerClient(f.name, f.email, f.password); navigate("/client/dashboard", { replace: true }); }
    catch (x) { setErr(x.message); setBusy(false); }
  }
  return <form onSubmit={submit}>
    <label>Your name<input name="name" autoComplete="name" required autoFocus maxLength={80} /></label>
    <label>Email<input name="email" type="email" autoComplete="email" required maxLength={200} /></label>
    <label>Password (at least 10 characters)<input name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={200} /></label>
    <label>Repeat password<input name="again" type="password" autoComplete="new-password" required minLength={10} maxLength={200} /></label>
    {err && <p className="warn" role="alert">{err}</p>}
    <p className="m">Once the studio links your project, you will see its progress, designs and invoices here.</p>
    <p><button className="p" disabled={busy} style={{ width: "100%" }}>{busy ? "Creating account…" : "Create account"}</button></p>
  </form>;
}

export const StaffLogin = () => <Card intro="Team workspace" title="Studio sign in"><SignInForm kind="staff" after="/" /></Card>;

export function ClientLogin() {
  const [create, setCreate] = useState(false);
  return <Card intro="Your project, designs and invoices" title={create ? "Create your account" : "Client portal"}>
    {create ? <CreateAccountForm key="c" /> : <SignInForm key="s" kind="client" after="/client/dashboard" />}
    <p className="m" style={{ textAlign: "center", marginBottom: 0 }}>
      {create ? "Already have an account? " : "New here? "}
      <button type="button" onClick={() => setCreate(!create)}>{create ? "Sign in" : "Create account"}</button>
    </p>
  </Card>;
}
