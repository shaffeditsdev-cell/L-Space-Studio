// Clients (admin): one profile per client — name, logo and contact details. A project belongs to a profile by clientId
// (older ones by the client's name). The profile's email is all the client needs to sign in; c.people holds more people
// who may sign in for the same client, each with their own email.
import { useState } from "react";
import { useParams, Navigate } from "react-router-dom";
import { db, useStore, commit, newRefId } from "../store/db.js";
import { saveNow } from "../store/sync.js";
import { request } from "../lib/auth.js";
import { key, clientOf, projectsOf, mailOf } from "../lib/clients.js";
import { toast } from "../lib/fx.js";
import { rs, short, sum, dueIn, totals, creditOf, titleOf, info, status, isProject } from "../lib/core.js";
import { go } from "../lib/nav.js";
import { count, longDay } from "../lib/biz.js";
import { newProject, addProject } from "../store/actions.jsx";
import { H2 } from "../components/ui.jsx";
import { ProjectCard } from "./Projects.jsx";
import { openSharing } from "./Sharing.jsx";
import { newClient, showAccess } from "./Logins.jsx";
import { useLogins, loadLogins, removeLogin } from "../lib/logins.js";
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
export async function logoData(file) {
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
    if (mailOf(rec) && db.clients.some((x) => (x.id !== id && mailOf(x) === mailOf(rec)) || (x.people || []).some((p) => p.email === mailOf(rec)))) { setErr("Another client already uses this email. Each client needs their own."); return; }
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
    if (!old || !confirm(`Delete the profile for ${old.name}? Their projects stay. Their login stays too: remove it in Team › Logins.`)) return;
    db.clients = db.clients.filter((c) => c.id !== id); commit(); closeSheet(); toast("Profile deleted");
  }
  const v = old || seed || {}, separate = !!(v.login && v.login !== String(v.email || "").toLowerCase());
  const others = db.jobs.filter((j) => !old || clientOf(j) !== old), [proj, setProj] = useState("");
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
      <label className="line check"><input type="checkbox" name="access" defaultChecked={!v.noLogin} /><span>Client can sign in with this email<small> At {location.host}/login, no password. They see their own projects.</small></span></label>
      <label>Project<select name="project" value={proj} onChange={(e) => setProj(e.target.value)}>
        <option value="">{old ? "No change" : seed && byName(seed.name).length ? "Their current projects" : "No project yet"}</option>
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

/** Projects and leads of a profile, or of a name that has no profile yet. */
const jobsOf = (c) => (c.loose ? db.jobs.map((j, i) => ({ j, i })).filter((x) => !clientOf(x.j) && key(x.j.name) === key(c.name)) : projectsOf(c));
/** Every client: saved profiles, and names found on projects that have no profile yet. */
function everyone() {
  const loose = [...new Map(db.jobs.filter((j) => isProject(j) && !clientOf(j) && short(j.name)).map((j) => [key(j.name), j])).values()];
  return [...db.clients, ...loose.map((j) => ({ name: short(j.name), phone: j.phone || "", loose: true }))].sort((a, b) => a.name.localeCompare(b.name));
}
const urlOf = (c) => "/clients/" + encodeURIComponent(c.id || c.name);
const edit = (c) => openClient(c.loose ? null : c.id, c);

const say = (e) => toast(e.message);
/** Lets one more person (family, a partner, their accountant) sign in for this client. */
function addPerson(c) {
  openSheet(function AddPerson() {
    const [err, setErr] = useState(""), [busy, setBusy] = useState(false), users = useLogins().users || [];
    async function save(e) {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target)), p = { name: f.name.trim(), email: f.email.trim().toLowerCase(), phone: f.phone.trim() };
      if (!p.name) { setErr("Enter their name"); return; }
      if (users.some((u) => u.email === p.email) || db.clients.some((x) => mailOf(x) === p.email || (x.people || []).some((y) => y.email === p.email))) { setErr("That email already has a login. Give each person their own email."); return; }
      document.activeElement?.blur(); setBusy(true); setErr(""); // blur: puts the Speak button away
      c.people = [...(c.people || []), p]; commit();
      try { await invite(c, p); }
      catch (x) { c.people = c.people.filter((y) => y !== p); commit(); setErr(x.message); setBusy(false); }
    }
    return <>
      <h2 style={{ marginTop: 0 }}>Add person</h2>
      <p className="m">They will see the same shared items as {c.name}. Give each person their own email.</p>
      <form onSubmit={save}>
        <label>Name<input name="name" required maxLength={80} autoFocus /></label>
        <label>Email<input name="email" type="email" required maxLength={120} autoComplete="off" autoCapitalize="none" /></label>
        <label>Phone (optional)<input name="phone" type="tel" maxLength={30} /></label>
        {err && <p className="warn" role="alert">{err}</p>}
        <p className="row"><button type="button" onClick={closeSheet}>Cancel</button><button className="p" disabled={busy}>Add and invite</button></p>
      </form>
    </>;
  }, "Add person");
}
/** Makes sure the person can sign in, then shows the message to send them. p: one of c.people, or none for the client. */
async function invite(c, p) {
  await saveNow();
  const { user } = await request("POST", "/api/admin/client-login", p ? { client: c.id, person: p.email } : { client: c.id, was: mailOf(c) });
  await loadLogins();
  if (user) showAccess(user, p ? p.phone : c.phone);
}
async function dropPerson(c, p, u) {
  if (!confirm(`Remove ${p.name}? They are signed out and can no longer sign in. ${c.name} is not affected.`)) return;
  c.people = c.people.filter((x) => x !== p); commit();
  await saveNow(); // first: an email still on the profile could sign in again
  if (u) await removeLogin(u.id);
  toast(`${p.name} can no longer sign in`);
}

function SignIn({ c, users, others }) {
  const row = (k, name, email, u, p) => <div key={k} className="line"><span>{name}<small style={{ display: "block" }}>{email || "No email yet"}</small><small style={{ display: "block" }}>{!email ? "Add an email so they can sign in" : c.noLogin || u?.active === false ? "Can not sign in" : u?.lastLogin ? "Last signed in " + longDay(u.lastLogin) : "Can sign in, not signed in yet"}</small></span>
    <span className="acct">{email && !c.noLogin && <button onClick={() => invite(c, p).catch(say)}>{u?.active === false ? "Invite again" : "Invite"}</button>}{u && <button onClick={() => { openSharing(u.id); go("/people"); }}>Sharing</button>}{p ? <button onClick={() => dropPerson(c, p, u).catch(say)}>Remove</button> : !email && <button onClick={() => edit(c)}>Add email</button>}</span></div>;
  const find = (m) => users.find((u) => u.role === "client" && u.email === m), main = String(c.login || c.email || "").trim().toLowerCase();
  return <>
    {row("main", c.contact || c.name, main, find(main))}
    {(c.people || []).map((p) => row(p.email, p.name, p.email, find(p.email), p))}
    {others.map((u) => <div key={u.id} className="line"><span>{u.name}<small style={{ display: "block" }}>{u.email} · {count(u.jobIds.length, "project")} shared{u.active ? "" : " · disabled"}</small></span><button onClick={() => { openSharing(u.id); go("/people"); }}>Sharing</button></div>)}
    {c.noLogin && <p className="m">Sign-in is switched off for this client. Switch it on in Edit client.</p>}
  </>;
}

export default function Clients() {
  useStore();
  const list = everyone();
  return <>
    <div className="row"><H2 style={{ margin: 0 }}>Clients</H2><button className="p" onClick={() => openClient(null)}>+ Add client</button></div>
    <p className="m">{count(list.length, "client")}</p>
    <div className="cards">{list.map((c) => { const l = jobsOf(c).filter((x) => isProject(x.j)), d = sum(l, (x) => dueIn(x.j)); return <button key={urlOf(c)} className="card job" onClick={() => go(urlOf(c))}>
      <span className="row" style={{ flexWrap: "nowrap" }}><Logo c={c} size={46} /><span style={{ flex: 1 }}><b>{c.name}</b><small style={{ display: "block" }}>{c.phone || "Phone not set"}</small><small style={{ display: "block" }}>{l.map((x) => titleOf(x.j)).join(", ") || "No projects yet"}</small></span>{d > 0 && <span style={{ textAlign: "right" }}><b>{rs(d)}</b><small style={{ display: "block" }}>to collect</small></span>}</span>
    </button>; })}</div>
    {!list.length && <div className="card"><p className="m">No clients yet. Add one, or win a lead.</p></div>}
  </>;
}

export function ClientDetail() {
  useStore();
  const { id } = useParams(), c = everyone().find((x) => (x.id || x.name) === id), { users } = useLogins();
  if (!c) return <Navigate to="/clients" replace />;
  const all = jobsOf(c), won = all.filter((x) => isProject(x.j)), rest = all.filter((x) => !isProject(x.j)), mail = mailOf(c);
  const logins = (users || []).filter((u) => u.role === "client" && (u.email === mail || all.some((x) => u.jobIds.includes(x.j.id))));
  const facts = [["Phone", c.phone], ["Email", c.email], ["Address", [c.address, c.city].filter(Boolean).join(", ")], ["Contact person", c.contact], ["GSTIN", c.gstin], ["Total value", rs(sum(won, (x) => totals(x.j).t - creditOf(x.j)))], ["To collect", rs(sum(won, (x) => dueIn(x.j)))]].filter((x) => x[1]);
  return <>
    <button onClick={() => go("/clients")}>← All clients</button>
    <div className="row" style={{ justifyContent: "flex-start", gap: 14, margin: "14px 0" }}><Logo c={c} size={64} /><div><h2 style={{ margin: 0 }}>{c.name}</h2><small>{count(won.length, "project")}</small></div></div>
    <div className="card"><div className="k-facts">{facts.map(([l, v]) => <div key={l}><small>{l}</small><b>{v}</b></div>)}</div>{c.notes && <p className="m">{c.notes}</p>}
      <p className="row k-btns">{c.phone && <a className="btn" href={"tel:" + c.phone}>Call</a>}<button onClick={() => edit(c)}>{c.loose ? "Add contact details" : "Edit client"}</button></p></div>
    <div className="row"><H2 style={{ margin: 0 }}>Projects</H2><button className="p" onClick={() => newProject(c.name)}>+ Add project</button></div>
    <div className="cards" style={{ marginTop: 10 }}>{won.map(({ j, i }) => <ProjectCard key={i} j={j} i={i} />)}</div>
    {!won.length && <p className="m">No projects yet.</p>}
    {rest.length > 0 && <><H2 text="Leads">Leads</H2><div className="card">{rest.map(({ j, i }) => <div key={i} className="line"><span>{info(j).space || j.place}<small> · {status(j)}</small></span><button onClick={() => go("/leads/" + i)}>Open</button></div>)}</div></>}
    <div className="row"><H2 text="Logins">Client sign-in</H2>{!c.loose && !c.noLogin && <button onClick={() => addPerson(c)}>+ Add person</button>}</div>
    <p className="m">They sign in with their email. No password to remember or share.</p>
    <div className="card">{!users ? <p className="m">Loading…</p> : !c.loose ? <SignIn c={c} users={users} others={logins.filter((u) => u.email !== String(c.login || c.email || "").trim().toLowerCase() && !(c.people || []).some((p) => p.email === u.email))} />
      : logins.length ? logins.map((u) => <div key={u.id} className="line"><span>{u.name}<small style={{ display: "block" }}>{u.email} · {count(u.jobIds.length, "project")} shared{u.active ? "" : " · disabled"}</small></span><button onClick={() => { openSharing(u.id); go("/people"); }}>Sharing</button></div>)
      : <p className="row" style={{ margin: 0 }}><span className="m">Add contact details with an email so they can sign in.</span><button onClick={() => newClient(won[0]?.j.id)}>+ Client login</button></p>}</div>
  </>;
}
