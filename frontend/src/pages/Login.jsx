// The one sign-in page, for everyone. Email first: a client goes straight in, anyone else is asked for a password.
// The account's role then decides which side opens. There is no sign-up: the studio adds people.
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { signIn, startSignIn, setupStatus, setupAdmin } from "../lib/auth.js";
import { logoUrl } from "../lib/fx.js";
import { useTheme } from "../lib/theme.jsx";
import PasswordInput from "../components/PasswordInput.jsx";

function Card({ title, sub, children }) {
  useTheme("auth");
  useEffect(() => { document.title = title + " · LSPACE"; }, [title]);
  return <main className="auth door">
    <div className="door-brand"><img src={logoUrl} alt="" width="56" height="56" /><b>LSPACE</b><span>Project portal</span></div>
    <div className="card">
      <h1>{title}</h1>
      {sub && <p className="m">{sub}</p>}
      {children}
    </div>
  </main>;
}

function SignInForm({ email, setEmail, asked, setAsked }) {
  const navigate = useNavigate(), form = useRef(null);
  const [params] = useSearchParams();
  const [err, setErr] = useState(params.get("expired") ? "Your session ended. Please sign in again." : "");
  const [busy, setBusy] = useState(false);
  useEffect(() => { form.current?.elements[asked ? "password" : "email"]?.focus(); }, [asked]);
  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.target), mail = String(f.get("email")).trim();
    setBusy(true); setErr("");
    try {
      if (asked) { await signIn("staff", mail, String(f.get("password"))); navigate("/", { replace: true }); }
      else if (await startSignIn(mail)) navigate("/client/dashboard", { replace: true });
      else { setEmail(mail); setAsked(true); setBusy(false); }
    } catch (x) {
      setErr(x.message); setBusy(false);
      const box = form.current?.elements[asked ? "password" : "email"];
      if (box) { if (asked) box.value = ""; box.focus(); }
    }
  }
  const back = () => { setErr(""); setAsked(false); };
  return <form onSubmit={submit} ref={form}>
    {asked
      ? <>
        <p className="door-mail"><b>{email}</b><button type="button" className="linkish" onClick={back}>Use a different email</button></p>
        <input type="hidden" name="email" value={email} />
        <label>Password<PasswordInput name="password" autoComplete="current-password" required maxLength={200} /></label>
      </>
      : <label>Email<input name="email" type="email" autoComplete="username" placeholder="you@example.com" autoCapitalize="none" spellCheck={false} required maxLength={200} defaultValue={email} /></label>}
    {err && <p className="warn" role="alert">{err}</p>}
    <p><button className="p" disabled={busy}>{busy ? "One moment…" : asked ? "Sign in" : "Continue"}</button></p>
    {asked ? <><Forgot /><p className="m">Are you a client? You don't need a password. Check the spelling of your email, or ask LSPACE to add it.</p></>
      : <p className="m">New client? LSPACE adds you first. Use the email you gave them.</p>}
  </form>;
}

/** "Forgot password?": the app sends no emails, so a reset is done by a person who can set passwords. */
function Forgot() {
  const [open, setOpen] = useState(false);
  return <div className="forgot">
    <button type="button" className="linkish" onClick={() => setOpen(!open)} aria-expanded={open}>Forgot password?</button>
    {open && <p className="m">Ask another admin to sign in and open <b>Team › Logins</b>, then press <b>Reset password</b> next to your name. Sign in with the new password and the app will ask you to choose your own.</p>}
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
    <p className="m" style={{ marginTop: 0 }}>Set up the studio's admin account. This is only possible once. After that, team logins are added by the admin in Team › Logins.</p>
    <label>Your name<input name="name" autoComplete="name" required autoFocus maxLength={80} /></label>
    <label>Email<input name="email" type="email" autoComplete="email" required maxLength={200} /></label>
    <label>Password (at least 8 characters)<PasswordInput name="password" autoComplete="new-password" required minLength={8} maxLength={200} /></label>
    <label>Repeat password<PasswordInput name="again" autoComplete="new-password" required minLength={8} maxLength={200} /></label>
    {tokenRequired && <label>Setup code (from the server's .env)<PasswordInput name="token" autoComplete="off" required /></label>}
    {err && <p className="warn" role="alert">{err}</p>}
    <p><button className="p" disabled={busy} style={{ width: "100%" }}>{busy ? "Creating account…" : "Create admin account"}</button></p>
  </form>;
}

export function Login() {
  const [setup, setSetup] = useState(null), [create, setCreate] = useState(false);
  const [email, setEmail] = useState(""), [asked, setAsked] = useState(false);
  useEffect(() => { setupStatus().then((s) => { setSetup(s); setCreate(!!s.needed); }); }, []);
  if (!setup) return <Card title="Welcome"><p className="m pulse">Loading…</p></Card>;
  const title = create ? "Create admin account" : asked ? "Enter your password" : "Welcome";
  return <Card title={title} sub={create || asked ? "" : "Enter your email to sign in."}>
    {create ? <CreateAdminForm key="c" tokenRequired={setup.tokenRequired} /> : <SignInForm key="s" {...{ email, setEmail, asked, setAsked }} />}
    {setup.needed && <p className="m">
      {create ? "Already set up? " : "No admin account yet? "}
      <button type="button" onClick={() => setCreate(!create)}>{create ? "Sign in" : "Create account"}</button>
    </p>}
  </Card>;
}
