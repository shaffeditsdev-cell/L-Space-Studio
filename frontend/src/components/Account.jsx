// Signed-in user's name, "Change password" and "Sign out", shown in the header of every area.
import { useEffect, useState } from "react";
import { useAuth, signOut, request } from "../lib/auth.js";
import { toast } from "../lib/fx.js";
import { openSheet, closeSheet } from "./Sheet.jsx";

const ROLE = { admin: "Admin", team: "Team", client: "Client" };

function PasswordSheet() {
  const { user } = useAuth(), has = user?.hasPassword !== false; // Google-only accounts set a first password
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (f.next !== f.again) { setErr("The new passwords do not match"); return; }
    setBusy(true); setErr("");
    try { await request("POST", "/api/auth/password", { current: f.current, next: f.next }); if (user) user.mustChange = false; closeSheet(); toast("Password changed"); }
    catch (x) { setErr(x.message); setBusy(false); }
  }
  return <>
    <h2 style={{ marginTop: 0 }}>{has ? (user?.mustChange ? "Choose your own password" : "Change password") : "Set a password"}</h2>
    {user?.mustChange && <p className="m">Your password was set by an admin. Pick one only you know. Use the one you just signed in with as the current password.</p>}
    {!has && <p className="m">You sign in with Google. Add a password if you also want to sign in with your email.</p>}
    <form onSubmit={submit}>
      {has && <label>Current password<input name="current" type="password" autoComplete="current-password" required /></label>}
      <label>New password (at least 8 characters)<input name="next" type="password" autoComplete="new-password" minLength={8} required /></label>
      <label>Repeat new password<input name="again" type="password" autoComplete="new-password" minLength={8} required /></label>
      {err && <p className="warn" role="alert">{err}</p>}
      <p className="m">Other devices signed in to this account will be signed out.</p>
      <p className="row"><button type="button" onClick={closeSheet}>{user?.mustChange ? "Later" : "Cancel"}</button><button className="p" disabled={busy}>Save</button></p>
    </form>
  </>;
}

/** Once per page load: if an admin set this person's password, ask them to choose their own. */
let asked = false;
function useAskForOwnPassword(user) {
  useEffect(() => { if (user?.mustChange && !asked) { asked = true; openSheet(PasswordSheet, "Choose your own password"); } }, [user?.mustChange]);
}

export const openPassword = () => openSheet(PasswordSheet, "Change password");

/** Sidebar version: avatar, name, role, password and sign out. */
export function AccountCard() {
  const { user } = useAuth();
  useAskForOwnPassword(user);
  if (!user) return null;
  return <div className="ov-me">
    <span className="ov-av" aria-hidden="true">{(user.name || "?").trim().charAt(0).toUpperCase()}</span>
    <span className="ov-me-t"><b>{user.name}</b><small>{ROLE[user.role]}</small></span>
    <span className="ov-me-b">
      <button onClick={() => openSheet(PasswordSheet, "Change password")}>Password</button>
      <button onClick={signOut}>Sign out</button>
    </span>
  </div>;
}

export function Account() {
  const { user } = useAuth();
  useAskForOwnPassword(user);
  if (!user) return null;
  return <div className="who">
    <span><small><b>{user.name}</b></small><small>{ROLE[user.role]}</small></span>
    <button onClick={() => openSheet(PasswordSheet, "Change password")} aria-label="Change password">Password</button>
    <button onClick={signOut}>Sign out</button>
  </div>;
}
