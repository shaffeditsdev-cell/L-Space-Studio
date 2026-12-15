// People > Logins (admin): who can sign in. Up to three team logins, and client logins linked to their projects.
import { useState } from "react";
import { db } from "../store/db.js";
import { toast } from "../lib/fx.js";
import { short } from "../lib/core.js";
import { useLogins, saveLogin, removeLogin, suggestPassword } from "../lib/logins.js";
import { saveNow } from "../store/sync.js";
import { openSharing } from "./Sharing.jsx";
import { openSheet, closeSheet } from "../components/Sheet.jsx";
import { H2 } from "../components/ui.jsx";
import { useAuth } from "../lib/auth.js";

const jobLabel = (id) => { const j = db.jobs.find((x) => x.id === id); return j ? `${short(j.name)} · ${j.q?.title || j.place}` : "Removed project"; };

/** Checkbox list of projects (for client logins). */
function JobPicker({ value, onChange }) {
  return <div>{db.jobs.map((j) => <label key={j.id} className="line check">
    <input type="checkbox" checked={value.includes(j.id)} onChange={(e) => onChange(e.target.checked ? [...value, j.id] : value.filter((x) => x !== j.id))} />
    <span>{short(j.name)}<small> · {j.q?.title || j.place}</small></span>
  </label>)}</div>;
}

function Sheet({ title, children, onSave }) {
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr("");
    try { await onSave(Object.fromEntries(new FormData(e.target))); closeSheet(); }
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

const PasswordField = ({ label = "Password (share it privately; they can change it)" }) =>
  <label>{label}<input name="password" type="text" autoComplete="off" required minLength={8} defaultValue={suggestPassword()} spellCheck={false} /></label>;

function newTeam() {
  openSheet(function TeamLogin() {
    return <Sheet title="New team login" onSave={(d) => saveLogin(null, { role: "team", ...d }).then(() => toast("Team login created"))}>
      <label>Team member (their tasks are matched by this name)<select name="member" required onChange={(e) => { e.target.form.name.value = short(e.target.value); }}>{db.team.map((p) => <option key={p.n} value={p.n}>{short(p.n)} · {p.r}</option>)}</select></label>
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
    return <Sheet title="New client login" onSave={(d) => { if (!jobs.length) throw new Error("Pick at least one project"); return saveNow().then(() => saveLogin(null, { role: "client", ...d, jobIds: jobs })).then(() => toast("Client login created")); }}>
      <label>Name<input name="name" required defaultValue={first ? short(first.name) : ""} key={first?.id} /></label>
      <label>Email<input name="email" type="email" required autoComplete="off" /></label>
      <PasswordField />
      <h3>Projects to share</h3><p className="m">Each starts with everything hidden. Choose what they see in People › Sharing.</p>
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
    return <Sheet title={`New password for ${u.name}`} onSave={(d) => saveLogin(u.id, { password: d.password }).then(() => toast("Password changed. They are signed out everywhere."))}>
      <PasswordField label="New password (share it privately)" />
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
      <button onClick={() => resetPassword(u)}>Password</button>
      <button onClick={() => act(() => saveLogin(u.id, { active: !u.active }), u.active ? "Disabled and signed out" : "Enabled")}>{u.active ? "Disable" : "Enable"}</button>
      <button onClick={() => confirm(`Remove the login for ${u.name}? They will be signed out.`) && act(() => removeLogin(u.id), "Login removed")}>Remove</button>
    </span>
  </div>;
}

export default function Logins() {
  const { users, maxTeam, err } = useLogins(), me = useAuth().user;
  if (err && !users) return <div className="card"><p>{err}</p></div>;
  if (!users) return <p className="m pulse">Loading…</p>;
  const team = users.filter((u) => u.role === "team"), clients = users.filter((u) => u.role === "client").sort((a, b) => (a.jobIds.length ? 1 : 0) - (b.jobIds.length ? 1 : 0)), admins = users.filter((u) => u.role === "admin");
  return <>
    <p className="m">Staff sign in at the studio sign-in page. Clients sign in or create their own account at <b>/client</b>. They only see what you share with them under People › Sharing.</p>
    <div className="row"><H2 style={{ margin: "16px 0 0" }} text="Team">Team logins <small>{team.length} of {maxTeam}</small></H2>{team.length < maxTeam && <button className="p" onClick={newTeam}>+ Team login</button>}</div>
    <div className="card">
      {admins.map((admin) => <div key={admin.id} className="line"><span className="row" style={{ flexWrap: "nowrap" }}><span className="av">{admin.name[0]}</span><span>{admin.name} <span className="tag Sent">Admin</span>{admin.mustChange && <span className="tag Off">Must choose own password</span>}<small style={{ display: "block" }}>{admin.email}</small></span></span>
        <span className="acct">{admin.id === me?.id ? <small>You: use Password at the bottom of the menu</small> : <button onClick={() => resetPassword(admin)}>Reset password</button>}</span></div>)}
      {team.map((u) => <Row key={u.id} u={u} sub={"tasks for " + short(u.member)} />)}
      {!team.length && <p className="m">No team logins yet.</p>}
    </div>
    <div className="row"><H2 style={{ margin: "16px 0 0" }} text="Clients">Client logins</H2><button className="p" onClick={() => newClient()}>+ Client login</button></div>
    <div className="card">
      {clients.map((u) => <Row key={u.id} u={u} sub={u.jobIds.map(jobLabel).join(", ") || "nothing shared yet"} extra={<button className={u.jobIds.length ? "" : "p"} onClick={() => openSharing(u.id)}>{u.jobIds.length ? "Sharing" : "Share a project"}</button>} />)}
      {!clients.length && <p className="m">No client logins yet.</p>}
    </div>
  </>;
}

export { newClient };
