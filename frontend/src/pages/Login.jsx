// Two separate sign-in screens. Neither mentions or links to the other.
// Only the client screen offers "Create account"; staff accounts are made by the admin.
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { signIn, registerClient, setupStatus, setupAdmin, googleSignIn, request } from "../lib/auth.js";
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
    <label>Password<PasswordInput name="password" autoComplete="current-password" required maxLength={200} /></label>
    {err && <p className="warn" role="alert">{err}</p>}
    <p><button className="p" disabled={busy} style={{ width: "100%" }}>{busy ? "Signing in…" : "Sign in"}</button></p>
    <Forgot kind={kind} />
  </form>;
}

/** "Forgot password?": the app sends no emails, so a reset is done by a person who can set passwords. */
function Forgot({ kind }) {
  const [open, setOpen] = useState(false);
  return <div className="forgot">
    <button type="button" className="linkish" onClick={() => setOpen(!open)} aria-expanded={open}>Forgot password?</button>
    {open && <p className="m">{kind === "staff"
      ? <>Ask another admin to sign in and open <b>People › Logins</b>, then press <b>Reset password</b> next to your name. Sign in with the new password and the app will ask you to choose your own.</>
      : <>Contact the L-Space team and they will set a new password for you. Sign in with it and you will be asked to choose your own. If your account uses Google, use <b>Continue with Google</b> instead.</>}</p>}
  </div>;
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
    <label>Password (at least 8 characters)<PasswordInput name="password" autoComplete="new-password" required minLength={8} maxLength={200} /></label>
    <label>Repeat password<PasswordInput name="again" autoComplete="new-password" required minLength={8} maxLength={200} /></label>
    {err && <p className="warn" role="alert">{err}</p>}
    <p className="m">Once the studio links your project, you will see its progress, designs and invoices here.</p>
    <p><button className="p" disabled={busy} style={{ width: "100%" }}>{busy ? "Creating account…" : "Create account"}</button></p>
  </form>;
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

/** "Continue with Google" (clients only). Shown only when the server has a Google client id configured.
 *  Google gives the page a signed ID token; the server verifies it and signs the client in. */
function GoogleButton() {
  const navigate = useNavigate();
  const box = useRef(null);
  const [err, setErr] = useState(""), [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => {
      const { clientId } = await request("GET", "/api/auth/google/config").catch(() => ({}));
      if (!clientId || !live) return;
      await loadGsi();
      if (!live || !window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        ux_mode: "popup",
        callback: async ({ credential }) => {
          setErr("");
          try { await googleSignIn(credential); navigate("/client/dashboard", { replace: true }); }
          catch (x) { setErr(x.message); }
        },
      });
      window.google.accounts.id.renderButton(box.current, { theme: "filled_black", shape: "pill", size: "large", text: "continue_with", width: Math.min(360, box.current.offsetWidth || 320) });
      setOn(true);
    })();
    return () => { live = false; };
  }, []);
  return <>
    <div hidden={!on}>
      <p className="m" style={{ textAlign: "center", margin: "6px 0" }}>or</p>
      <div ref={box} style={{ display: "flex", justifyContent: "center", minHeight: on ? 44 : 0 }} />
    </div>
    {err && <p className="warn" role="alert">{err}</p>}
  </>;
}

let gsi = null;
const loadGsi = () => (gsi ||= new Promise((ok, no) => {
  const s = document.createElement("script");
  s.src = "https://accounts.google.com/gsi/client"; s.async = true; s.onload = ok; s.onerror = no;
  document.head.appendChild(s);
}).catch(() => { gsi = null; }));

export function ClientLogin() {
  const [create, setCreate] = useState(false);
  return <Card intro="Your project, designs and invoices" title={create ? "Create your account" : "Client portal"}>
    {create ? <CreateAccountForm key="c" /> : <SignInForm key="s" kind="client" after="/client/dashboard" />}
    <GoogleButton />
    <p className="m" style={{ textAlign: "center", marginBottom: 0 }}>
      {create ? "Already have an account? " : "New here? "}
      <button type="button" onClick={() => setCreate(!create)}>{create ? "Sign in" : "Create account"}</button>
    </p>
  </Card>;
}
