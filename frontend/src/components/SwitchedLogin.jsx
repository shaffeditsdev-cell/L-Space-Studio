// Shown over the studio when another sign-in in this browser (usually a client login opened in a second tab)
// replaced the staff one. The page underneath is kept as it was, so signing in again here loses nothing typed.
import { useEffect, useRef, useState } from "react";
import { useAuth, signInAgain, currentUser } from "../lib/auth.js";
import PasswordInput from "./PasswordInput.jsx";

const kind = (u) => (u.role === "client" ? "client" : u.role === "team" ? "team member" : "admin");

function SignInAgain({ now }) {
  const box = useRef(null);
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { const d = box.current; d.showModal(); d.querySelector("[name=password]").focus(); return () => d.close(); }, []);
  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true); setErr("");
    try { await signInAgain(String(f.get("email")), String(f.get("password"))); }
    catch (x) { setErr(x.message); setBusy(false); }
  }
  return <dialog ref={box} className="switched" aria-labelledby="switched-t" onCancel={(e) => e.preventDefault()}>
    <h2 id="switched-t" style={{ marginTop: 0 }}>Sign in again to carry on</h2>
    <p>This browser is now signed in as <b>{now.name || now.email}</b> ({kind(now)}), so the studio cannot save. This happens when another login is opened in the same browser.</p>
    <p className="m">What you typed is still here. Sign in with your studio login, then press Save again if a form was open.</p>
    <form onSubmit={submit}>
      <label>Email<input name="email" type="email" autoComplete="username" required maxLength={200} defaultValue={currentUser()?.email || ""} data-novoice="" /></label>
      <label>Password<PasswordInput name="password" autoComplete="current-password" required maxLength={200} data-novoice="" /></label>
      {err && <p className="warn" role="alert">{err}</p>}
      <p><button className="p" disabled={busy} style={{ width: "100%" }}>{busy ? "Signing in…" : "Sign in"}</button></p>
    </form>
    <p className="m">To try a client's login yourself, use an Incognito (private) window.</p>
  </dialog>;
}

export default function SwitchedLogin() {
  const { switched } = useAuth();
  return switched ? <SignInAgain now={switched} /> : null;
}
