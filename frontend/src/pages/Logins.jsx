// People > Logins (admin): who can sign in. Team logins (employees and subcontractors), and client logins linked to their projects.
import { useState } from "react";
import { db, commit } from "../store/db.js";
import { toast } from "../lib/fx.js";
import { titleOf, short } from "../lib/core.js";
import { useLogins, saveLogin, removeLogin, suggestPassword } from "../lib/logins.js";
import { saveNow } from "../store/sync.js";
import { openSharing } from "./Sharing.jsx";
import { openSheet, closeSheet } from "../components/Sheet.jsx";
import { H2 } from "../components/ui.jsx";
import { useAuth } from "../lib/auth.js";

const jobLabel = (id) => { const j = db.jobs.find((x) => x.id === id); return j ? `${short(j.name)} · ${titleOf(j)}` : "Removed project"; };

/** Checkbox list of projects (for client logins). */
function JobPicker({ value, onChange }) {
  return <div>{db.jobs.map((j) => <label key={j.id} className="line check">
    <input type="checkbox" checked={value.includes(j.id)} onChange={(e) => onChange(e.target.checked ? [...value, j.id] : value.filter((x) => x !== j.id))} />
    <span>{short(j.name)}<small> · {titleOf(j)}</small></span>
  </label>)}</div>;
}

/** A form in the bottom sheet. onSave may return a function: it then runs instead of closing the sheet. */
function Sheet({ title, children, onSave }) {
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr("");
    try { const next = await onSave(Object.fromEntries(new FormData(e.target))); if (typeof next === "function") next(); else closeSheet(); }
    catch (x) { setErr(x.message); setBusy(false); }
  }
  return <>
    <h2 style={{ marginTop: 0 }}>{title}</h2>
    <form onSubmit={submit}>
      {children}
      {err && <p className="warn" role="alert">{err}</p>}
      <p className="row"><button type="button" onClick={closeSheet}>Cancel</button><button className="p" disabled={busy}>Save</button></p>
    </form>
  </>;
}

/** The suggestion is made once per form (never on a re-render) and only fills the box when `prefill` is set or it is asked for. */
function PasswordField({ label = "Password (share it privately; they can change it)", prefill = true }) {
  const [pw, setPw] = useState(() => (prefill ? suggestPassword() : ""));
  return <>
    <label>{label}<input name="password" type="text" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} data-novoice="" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="At least 8 characters" /></label>
    <p style={{ margin: "6px 0 0" }}><button type="button" onClick={() => setPw(suggestPassword())}>Suggest a password</button></p>
  </>;
}

/** After saving: the exact password that was saved, ready to send. Only a hash is stored, so it cannot be shown again later. */
function showSaved(u, password, reset) {
  const link = location.origin + "/login";
  const text = `Hello ${u.name}, here is your LSPACE Studio login.\n\nSign in: ${link}\nEmail: ${u.email}\nPassword: ${password}`;
  openSheet(function SavedPassword() {
    const [msg, setMsg] = useState("");
    const copy = (t, done) => { const no = () => setMsg("Copying is blocked here. Press and hold the text to copy it."); try { navigator.clipboard.writeText(t).then(() => setMsg(done), no); } catch (e) { no(); } };
    return <>
      <h2 style={{ marginTop: 0 }}>Password saved for {u.name}</h2>
      <div className="saved-login">
        <small>Sign in at</small><span>{link}</span>
        <small>Email</small><span>{u.email}</span>
        <small>Password</small><b>{password}</b>
      </div>
      <p className="warn">Send it now. For safety this password is not shown again after you close this.</p>
      {reset && <p className="m">When they sign in, they are asked to choose their own password. Once they do, this one stops working.</p>}
      <p className="m">To try this login yourself, open the link in an Incognito (private) window. In this browser it would sign you out of the studio.</p>
      {msg && <p className="m" role="status">{msg}</p>}
      <p className="row"><button type="button" onClick={closeSheet}>Done</button><span className="acct"><button type="button" onClick={() => copy(password, "Password copied")}>Copy password</button><button type="button" className="p" onClick={() => copy(text, "Message copied. Paste it in WhatsApp or email.")}>Copy message</button></span></p>
    </>;
  }, "Password saved");
}

/** A phone number as WhatsApp wants it (91 added to 10-digit ones), or "" so WhatsApp asks who to send it to. */
const waNumber = (p) => { const d = String(p || "").replace(/\D/g, "").replace(/^0+/, ""), n = d.length === 10 ? "91" + d : d; return n.length >= 11 && n.length <= 15 ? n : ""; };
/** A client signs in with their email alone: the link and email, ready to send. */
export function showAccess(u, phone) {
  phone ||= db.clients.find((c) => String(c.login || c.email || "").trim().toLowerCase() === u.email)?.phone;
  const link = location.origin + "/login", text = `Hello ${u.name}, you can follow your LSPACE project online.\n\nOpen: ${link}\nEmail: ${u.email}\n\nNo password is needed.`;
  openSheet(function ClientAccess() {
    const [msg, setMsg] = useState("");
    const copy = () => { const no = () => setMsg("Copying is blocked here. Press and hold the text to copy it."); try { navigator.clipboard.writeText(text).then(() => setMsg("Message copied. Paste it in WhatsApp or email."), no); } catch (e) { no(); } };
    return <>
      <h2 style={{ marginTop: 0 }}>{u.name} can sign in now</h2>
      <div className="saved-login"><small>Sign in at</small><span>{link}</span><small>Email</small><b>{u.email}</b></div>
      <p className="m">Only the email is needed, no password. Anyone who knows this email can open their page, so keep it between you and the client.</p>
      <p className="m">To try it yourself, open the link in an Incognito (private) window. In this browser it would sign you out of the studio.</p>
      {msg && <p className="m" role="status">{msg}</p>}
      <p className="row"><button type="button" onClick={closeSheet}>Done</button><span className="acct"><button type="button" onClick={copy}>Copy message</button><a className="btn p" target="_blank" rel="noopener" href={`https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`}>Open WhatsApp</a></span></p>
    </>;
  }, "Client login");
}
/** Switching a client's login off (or on) here also sets it on their profile, so it is not made again from there. */
async function profileAccess(u, on) {
  const l = db.clients.filter((c) => String(c.login || c.email || "").trim().toLowerCase() === u.email && !!c.noLogin === on);
  if (!l.length) return;
  l.forEach((c) => { if (on) delete c.noLogin; else c.noLogin = true; });
  commit(); await saveNow();
}

/** Removing a login: its email also leaves the clients' extra people, or it could sign in again from there. */
async function forgetPerson(u) {
  const l = db.clients.filter((c) => (c.people || []).some((p) => String(p.email || "").trim().toLowerCase() === u.email));
  if (!l.length) return;
  l.forEach((c) => { c.people = c.people.filter((p) => String(p.email || "").trim().toLowerCase() !== u.email); });
  commit(); await saveNow();
}

function newTeam() {
  openSheet(function TeamLogin() {
    return <Sheet title="New team login" onSave={(d) => saveLogin(null, { role: "team", ...d }).then((u) => () => showSaved(u, d.password))}>
      <label>Team member (their tasks are matched by this name)<select name="member" onChange={(e) => { if (e.target.value) e.target.form.name.value = short(e.target.value); }}>{db.team.map((p) => <option key={p.n} value={p.n}>{short(p.n)}{p.r ? " · " + p.r : ""}</option>)}<option value="">Not on the team list</option></select></label>
      <label>Name<input name="name" required defaultValue={short(db.team[0]?.n || "")} /></label>
      <label>Email<input name="email" type="email" required autoComplete="off" /></label>
      <PasswordField />
    </Sheet>;
  }, "New team login");
}

function newClient(preJob) {
  openSheet(function ClientLogin() {
    const [jobs, setJobs] = useState(preJob ? [preJob] : []);
    const first = db.jobs.find((j) => j.id === jobs[0]);
    return <Sheet title="New client login" onSave={(d) => { if (!jobs.length) throw new Error("Pick at least one project"); return saveNow().then(() => saveLogin(null, { role: "client", ...d, jobIds: jobs })).then((u) => () => showAccess(u)); }}>
      <label>Name<input name="name" required defaultValue={first ? short(first.name) : ""} key={first?.id} /></label>
      <label>Email (all they need to sign in)<input name="email" type="email" required autoComplete="off" /></label>
      <h3>Projects to share</h3><p className="m">They see everything you share on these. Hide parts in Team › Sharing.</p>
      <JobPicker value={jobs} onChange={setJobs} />
    </Sheet>;
  }, "New client login");
}

function editProjects(u) {
  openSheet(function ClientProjects() {
    const [jobs, setJobs] = useState(u.jobIds);
    return <Sheet title={`Projects for ${u.name}`} onSave={() => saveNow().then(() => saveLogin(u.id, { jobIds: jobs })).then(() => toast("Saved"))}>
      <p className="m">They will only see the projects ticked here.</p>
      <JobPicker value={jobs} onChange={setJobs} />
    </Sheet>;
  }, "Projects");
}

function resetPassword(u) {
  openSheet(function Reset() {
    return <Sheet title={`New password for ${u.name}`} onSave={(d) => saveLogin(u.id, { password: d.password }).then((x) => () => showSaved(x, d.password, true))}>
      <p className="m">Their current password cannot be shown, and it stays the same unless you press Save. Saving a new one signs them out everywhere.</p>
      <PasswordField label="New password" prefill={false} />
    </Sheet>;
  }, "Reset password");
}

async function act(f, msg) { try { await f(); if (msg) toast(msg); } catch (e) { toast(e.message); } }

function Row({ u, sub, extra }) {
  return <div className="line">
    <span className="row" style={{ flexWrap: "nowrap" }}><span className="av">{u.name[0] || "?"}</span>
      <span>{u.name} {u.selfSignup && <span className="tag Sent">Signed up</span>} {!u.active && <span className="tag Off">Disabled</span>}<small style={{ display: "block" }}>{u.email}{sub ? " · " + sub : ""}</small></span></span>
    <span className="acct">
      {extra}
      {u.role === "client" ? <button onClick={() => showAccess(u)} disabled={!u.active}>Login link</button> : <button onClick={() => resetPassword(u)}>Password</button>}
      <button onClick={() => act(async () => { if (u.role === "client") await profileAccess(u, !u.active); await saveLogin(u.id, { active: !u.active }); }, u.active ? "Disabled and signed out" : "Enabled")}>{u.active ? "Disable" : "Enable"}</button>
      <button onClick={() => confirm(`Remove the login for ${u.name}? They will be signed out.`) && act(async () => { if (u.role === "client") { await profileAccess(u, false); await forgetPerson(u); } await removeLogin(u.id); }, "Login removed")}>Remove</button>
    </span>
  </div>;
}

export default function Logins() {
  const { users, maxTeam, err } = useLogins(), me = useAuth().user;
  if (err && !users) return <div className="card"><p>{err}</p></div>;
  if (!users) return <p className="m pulse">Loading…</p>;
  const team = users.filter((u) => u.role === "team"), clients = users.filter((u) => u.role === "client").sort((a, b) => (a.jobIds.length ? 1 : 0) - (b.jobIds.length ? 1 : 0)), admins = users.filter((u) => u.role === "admin");
  return <>
    <p className="m">Everyone signs in at <b>{location.host}/login</b>. Staff use their email and password, clients only their email. Add a client with an email in Clients and they can sign in.</p>
    <div className="row"><H2 style={{ margin: "16px 0 0" }} text="Team">Team logins <small>{team.length}</small></H2>{team.length < maxTeam && <button className="p" onClick={newTeam}>+ Team login</button>}</div>
    <div className="card">
      {admins.map((admin) => <div key={admin.id} className="line"><span className="row" style={{ flexWrap: "nowrap" }}><span className="av">{admin.name[0]}</span><span>{admin.name} <span className="tag Sent">Admin</span>{admin.mustChange && <span className="tag Off">Must choose own password</span>}<small style={{ display: "block" }}>{admin.email}</small></span></span>
        <span className="acct">{admin.id === me?.id ? <small>You: use Password at the bottom of the menu</small> : <button onClick={() => resetPassword(admin)}>Reset password</button>}</span></div>)}
      {team.map((u) => <Row key={u.id} u={u} sub={"tasks for " + short(u.member)} />)}
      {!team.length && <p className="m">No team logins yet. Give each employee and subcontractor their own, so they can upload daily work.</p>}
    </div>
    <div className="row"><H2 style={{ margin: "16px 0 0" }} text="Clients">Client logins</H2><button className="p" onClick={() => newClient()}>+ Client login</button></div>
    <div className="card">
      {clients.map((u) => <Row key={u.id} u={u} sub={u.jobIds.map(jobLabel).join(", ") || "nothing shared yet"} extra={<button className={u.jobIds.length ? "" : "p"} onClick={() => openSharing(u.id)}>{u.jobIds.length ? "Sharing" : "Share a project"}</button>} />)}
      {!clients.length && <p className="m">No client logins yet.</p>}
    </div>
  </>;
}

export { newClient };
