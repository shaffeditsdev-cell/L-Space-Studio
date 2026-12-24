// People › Clients (admin): one profile per client — name, logo and contact details. Adding one starts its project
// (Projects, Designs, Schedule, Billing, Money) and lets the client sign in at /client with the profile's email.
import { useState } from "react";
import { db, useStore, commit, newRefId } from "../store/db.js";
import { saveNow } from "../store/sync.js";
import { request } from "../lib/auth.js";
import { key, clientOf, projectsOf, mailOf } from "../lib/clients.js";
import { toast } from "../lib/fx.js";
import { rs, short, sum, dueIn, titleOf } from "../lib/core.js";
import { openP, addProject } from "../store/actions.jsx";
import { useLogins, loadLogins } from "../lib/logins.js";
import { openSharing } from "./Sharing.jsx";
import { showAccess } from "./Logins.jsx";
import { openSheet, closeSheet } from "../components/Sheet.jsx";

const FIELDS = [
  ["contact", "Contact person"], ["phone", "Phone", "tel"], ["email", "Email", "email"], ["address", "Address"], ["city", "City"],
  ["gstin", "GSTIN"], ["website", "Website", "url"], ["instagram", "Instagram"],
];
const byName = (name) => db.jobs.filter((j) => !j.clientId && key(j.name) === key(name));

/** After a profile is saved: its email can sign in to the client portal, and the one it had before no longer can. */
async function syncLogin(c, was, tell) {
  const now = mailOf(c);
  if (!now && !was) return;
  try {
    await saveNow();
    const { user } = await request("POST", "/api/admin/client-login", { client: c.id, was });
    await loadLogins();
    if (user && tell) showAccess(user);
  } catch (e) { toast("Client saved, but the login was not: " + e.message); }
}

/** A picked image -> square-ish 256 px PNG/JPEG data URL (small enough to keep inside the studio data). */
async function logoData(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 256 / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, c.width, c.height);
  const png = c.toDataURL("image/png");
  return png.length < 120000 ? png : c.toDataURL("image/jpeg", 0.85); // photos as JPEG, flat logos keep transparency
}

export const Logo = ({ c, size = 40 }) => c?.logo
  ? <img className="cl-logo" src={c.logo} alt="" width={size} height={size} style={{ width: size, height: size }} />
  : <span className="av" style={{ width: size, height: size }}>{short(c?.name || "?")[0] || "?"}</span>;

function ClientSheet({ id, seed }) {
  const old = id ? db.clients.find((c) => c.id === id) : null;
  const users = useLogins().users || [];
  const [logo, setLogo] = useState(old?.logo || ""), [err, setErr] = useState("");
  async function pick(e) {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    try { setLogo(await logoData(f)); } catch { setErr("That file is not an image the browser can read. Use PNG or JPG."); }
  }
  function save(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const name = String(f.name || "").trim();
    if (!name) { setErr("Add the client's name"); return; }
    if (db.clients.some((c) => c.id !== id && key(c.name) === key(name))) { setErr("There is already a client with this name"); return; }
    const rec = { name, logo, notes: String(f.notes || "").trim(), login: String(f.login || "").trim().toLowerCase() };
    if (f.access) rec.noLogin = undefined; else rec.noLogin = true;
    for (const [k] of FIELDS) rec[k] = String(f[k] || "").trim();
    rec.gstin = rec.gstin.toUpperCase();
    const staff = users.find((u) => u.role !== "client" && u.email === mailOf(rec));
    if (staff) { setErr("That email belongs to a studio login. Use another email for the client."); return; }
    if (mailOf(rec) && db.clients.some((x) => x.id !== id && mailOf(x) === mailOf(rec))) { setErr("Another client already uses this email. Each client needs their own."); return; }
    const was = old ? mailOf(old) : "";
    if (old) projectsOf(old).forEach(({ j }) => { j.clientId = old.id; }); // the projects stay with the client when the name changes
    const c = old || { id: newRefId("cl"), created: new Date().toISOString().slice(0, 10) };
    Object.assign(c, rec);
    if (!old) db.clients.push(c);
    const mine = byName(name); mine.forEach((j) => { j.clientId = c.id; });
    let started = null;
    if (f.project && f.project !== "new") { const j = db.jobs.find((x) => x.id === f.project); if (j) j.clientId = c.id; }
    else if (f.project === "new") { // a project this client already has (same name, or none given) is used, not made twice
      const title = String(f.title || "").trim();
      if (old || !(mine.length && (!title || mine.some((j) => key(titleOf(j)) === key(title))))) started = addProject(c, title);
    }
    commit(); closeSheet(); toast(started ? (old ? "Project started" : "Client added and project started") : old ? "Client updated" : "Client added");
    syncLogin(c, was, mailOf(c) && mailOf(c) !== was);
  }
  function remove() {
    if (!old || !confirm(`Delete the profile for ${old.name}? Their projects stay. Their login stays too: remove it in People › Logins.`)) return;
    db.clients = db.clients.filter((c) => c.id !== id); commit(); closeSheet(); toast("Profile deleted");
  }
  const v = old || seed || {}, separate = !!(v.login && v.login !== String(v.email || "").toLowerCase());
  const others = db.jobs.filter((j) => !old || clientOf(j) !== old), [proj, setProj] = useState(old || (seed && byName(seed.name).length) ? "" : "new");
  return <>
    <h2 style={{ marginTop: 0 }}>{old ? "Edit client" : "New client"}</h2>
    <form onSubmit={save} className="clform">
      <div className="row cl-logo-pick">
        <Logo c={{ name: v.name, logo }} size={72} />
        <span className="row"><label className="btn">{logo ? "Change logo" : "Add logo"}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={pick} style={{ display: "none" }} /></label>
          {logo && <button type="button" onClick={() => setLogo("")}>Remove logo</button>}</span>
      </div>
      <label>Client name *<input name="name" defaultValue={v.name || ""} required maxLength={120} autoFocus={!old} /></label>
      <div className="grid">{FIELDS.map(([k, l, t]) => <label key={k}>{l}<input name={k} type={t || "text"} defaultValue={v[k] || ""} maxLength={k === "address" ? 300 : 120} /></label>)}</div>
      {separate && <label>Sign-in email, if not the one above<input name="login" type="email" defaultValue={v.login} maxLength={120} /></label>}
      <label className="line check"><input type="checkbox" name="access" defaultChecked={!v.noLogin} /><span>Client can sign in with this email<small> At {location.host}/client, no password. They see their own projects.</small></span></label>
      <label>Project<select name="project" value={proj} onChange={(e) => setProj(e.target.value)}>
        {(old || seed) && <option value="">{old ? "No change" : "Their current projects"}</option>}
        <option value="new">{old ? "+ Start another project" : "+ Start a new project"}</option>
        {others.map((j) => <option key={j.id} value={j.id}>Link: {titleOf(j)} · {short(j.name)}</option>)}
      </select></label>
      {proj === "new" && <label>Project name<input name="title" maxLength={120} placeholder="e.g. Dental clinic, Anna Nagar" /></label>}
      <label>Notes (only the studio sees these)<textarea name="notes" rows={3} defaultValue={v.notes || ""} maxLength={2000} /></label>
      {err && <p className="warn" role="alert">{err}</p>}
      <p className="row">{old ? <button type="button" onClick={remove}>Delete</button> : <span />}<span className="row"><button type="button" onClick={closeSheet}>Cancel</button><button className="p">Save</button></span></p>
    </form>
  </>;
}
export const openClient = (id, seed) => openSheet(() => <ClientSheet id={id} seed={seed} />, id ? "Edit client" : "New client");

export default function Clients() {
  const { jobs, clients } = useStore();
  const logins = (useLogins().users || []).filter((u) => u.role === "client");
  const loginOf = (c) => logins.find((u) => u.email === mailOf(c));
  /** A login that has projects but nothing switched on opens an empty page. */
  const blind = (u) => u && u.jobIds.length > 0 && !u.jobIds.some((id) => Object.values(u.share[id] || {}).some(Boolean));
  const loose = [...new Set(jobs.filter((j) => !clientOf(j)).map((j) => short(j.name)).filter(Boolean))];
  const sorted = [...clients].sort((a, b) => a.name.localeCompare(b.name));
  return <>
    <div className="card">
      {!sorted.length && <p className="m">No client profiles yet. Add one with <b>+ Add</b>.</p>}
      {sorted.map((c) => {
        const l = projectsOf(c), u = loginOf(c), d = sum(l, (x) => dueIn(x.j));
        return <div key={c.id} className="line">
          <span className="row" style={{ flexWrap: "nowrap" }}><Logo c={c} />
            <span><b>{c.name}</b><small style={{ display: "block" }}>{[c.contact, c.phone, c.city].filter(Boolean).join(" · ") || "No contact details yet"}</small>
              <small style={{ display: "block" }}>{l.length} project{l.length == 1 ? "" : "s"}{d ? " · owes " + rs(d) : ""} · {u && !u.active ? "sign-in switched off" : mailOf(c) ? "signs in with " + mailOf(c) : c.noLogin ? "sign-in switched off" : "add an email so they can sign in"}</small>
              {blind(u) && <button className="linkish" onClick={() => openSharing(u.id)}>Nothing is shown to this client yet. Choose what they see</button>}</span></span>
          <span className="row" style={{ flexWrap: "nowrap" }}>{l[0] ? <button onClick={() => openP(l[0].i)}>Project</button> : <button onClick={() => { addProject(c); commit(); toast("Project started"); }}>+ Project</button>}<button className="p" onClick={() => openClient(c.id)}>Profile</button></span>
        </div>;
      })}
    </div>
    {loose.length > 0 && <>
      <h3 style={{ margin: "18px 0 6px" }}>From projects, no profile yet</h3>
      <div className="card">{loose.map((n) => {
        const l = db.jobs.map((j, i) => ({ j, i })).filter((x) => !clientOf(x.j) && key(x.j.name) === key(n));
        return <div key={n} className="line"><span className="row" style={{ flexWrap: "nowrap" }}><Logo c={{ name: n }} /><span>{n}<small style={{ display: "block" }}>{l.length} project{l.length == 1 ? "" : "s"}{l[0]?.j.phone ? " · " + l[0].j.phone : ""}</small></span></span>
          <span className="row" style={{ flexWrap: "nowrap" }}>{l[0] && <button onClick={() => openP(l[0].i)}>Project</button>}<button onClick={() => openClient(null, { name: n, phone: l[0]?.j.phone || "" })}>Create profile</button></span></div>;
      })}</div>
    </>}
  </>;
}
