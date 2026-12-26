// Clients (admin): one profile per client — name, logo and contact details. A profile is linked to
// projects by the client name, and to a client login by email: that login then sees the profile under Profile.
import { useState } from "react";
import { useParams, Navigate } from "react-router-dom";
import { db, useStore, commit } from "../store/db.js";
import { toast } from "../lib/fx.js";
import { rs, short, sum, dueIn, totals, creditOf, titleOf, info, status } from "../lib/core.js";
import { go } from "../lib/nav.js";
import { count } from "../lib/biz.js";
import { newProject } from "../store/actions.jsx";
import { H2 } from "../components/ui.jsx";
import { ProjectCard } from "./Projects.jsx";
import { openSharing } from "./Sharing.jsx";
import { newClient } from "./Logins.jsx";
import { useLogins } from "../lib/logins.js";
import { openSheet, closeSheet } from "../components/Sheet.jsx";

const FIELDS = [
  ["contact", "Contact person"], ["phone", "Phone", "tel"], ["email", "Email", "email"], ["address", "Address"], ["city", "City"],
  ["gstin", "GSTIN"], ["website", "Website", "url"], ["instagram", "Instagram"],
];
const key = (s) => short(s).trim().toLowerCase();
const projectsOf = (name) => db.jobs.map((j, i) => ({ j, i })).filter((x) => key(x.j.name) === key(name));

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
  const [logo, setLogo] = useState(old?.logo || ""), [err, setErr] = useState("");
  const clientLogins = (useLogins().users || []).filter((u) => u.role === "client");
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
    for (const [k] of FIELDS) rec[k] = String(f[k] || "").trim();
    rec.gstin = rec.gstin.toUpperCase();
    if (old) Object.assign(old, rec); else db.clients.push({ id: "", ...rec, created: new Date().toISOString().slice(0, 10) });
    commit(); closeSheet(); toast(old ? "Client updated" : "Client added");
  }
  function remove() {
    if (!old || !confirm(`Delete the profile for ${old.name}? Projects and logins stay.`)) return;
    db.clients = db.clients.filter((c) => c.id !== id); commit(); closeSheet(); toast("Profile deleted");
  }
  const v = old || seed || {};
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
      <label>Client login (for their Profile page)
        <select name="login" defaultValue={v.login || ""}>
          <option value="">Same as the email above</option>
          {clientLogins.map((u) => <option key={u.id} value={u.email}>{u.name} · {u.email}</option>)}
        </select></label>
      <label>Notes (only the studio sees these)<textarea name="notes" rows={3} defaultValue={v.notes || ""} maxLength={2000} /></label>
      {err && <p className="warn" role="alert">{err}</p>}
      <p className="row">{old ? <button type="button" onClick={remove}>Delete</button> : <span />}<span className="row"><button type="button" onClick={closeSheet}>Cancel</button><button className="p">Save</button></span></p>
    </form>
  </>;
}
export const openClient = (id, seed) => openSheet(() => <ClientSheet id={id} seed={seed} />, id ? "Edit client" : "New client");

/** Every client: saved profiles first, then names found on won projects that have no profile yet. */
function everyone() {
  const known = new Set(db.clients.map((c) => key(c.name)));
  const loose = [...new Set(db.jobs.filter((j) => j.stage >= 4).map((j) => short(j.name)).filter((n) => n && !known.has(key(n))))];
  return [...db.clients, ...loose.map((name) => ({ name, phone: projectsOf(name)[0]?.j.phone || "", loose: true }))].sort((a, b) => a.name.localeCompare(b.name));
}
const urlOf = (c) => "/clients/" + encodeURIComponent(c.id || c.name);
const edit = (c) => openClient(c.loose ? null : c.id, c);

export default function Clients() {
  useStore();
  const list = everyone();
  return <>
    <div className="row"><H2 style={{ margin: 0 }}>Clients</H2><button className="p" onClick={() => openClient(null)}>+ Add client</button></div>
    <p className="m">{count(list.length, "client")}</p>
    <div className="cards">{list.map((c) => { const l = projectsOf(c.name).filter((x) => x.j.stage >= 4), d = sum(l, (x) => dueIn(x.j)); return <button key={urlOf(c)} className="card job" onClick={() => go(urlOf(c))}>
      <span className="row" style={{ flexWrap: "nowrap" }}><Logo c={c} size={46} /><span style={{ flex: 1 }}><b>{c.name}</b><small style={{ display: "block" }}>{c.phone || "Phone not set"}</small><small style={{ display: "block" }}>{l.map((x) => titleOf(x.j)).join(", ") || "No projects yet"}</small></span>{d > 0 && <span style={{ textAlign: "right" }}><b>{rs(d)}</b><small style={{ display: "block" }}>to collect</small></span>}</span>
    </button>; })}</div>
    {!list.length && <div className="card"><p className="m">No clients yet. Add one, or win a lead.</p></div>}
  </>;
}

export function ClientDetail() {
  useStore();
  const { id } = useParams(), c = everyone().find((x) => (x.id || x.name) === id), { users } = useLogins();
  if (!c) return <Navigate to="/clients" replace />;
  const all = projectsOf(c.name), won = all.filter((x) => x.j.stage >= 4), rest = all.filter((x) => x.j.stage < 4), mail = (c.login || c.email || "").toLowerCase();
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
    <H2 text="Logins">Client sign-in</H2>
    <div className="card">{!users ? <p className="m">Loading…</p> : logins.length ? logins.map((u) => <div key={u.id} className="line"><span>{u.name}<small style={{ display: "block" }}>{u.email} · {count(u.jobIds.length, "project")} shared{u.active ? "" : " · disabled"}</small></span><button onClick={() => { openSharing(u.id); go("/people"); }}>Sharing</button></div>)
      : <p className="row" style={{ margin: 0 }}><span className="m">No sign-in for this client yet.</span><button onClick={() => newClient(won[0]?.j.id)}>+ Client login</button></p>}</div>
  </>;
}
