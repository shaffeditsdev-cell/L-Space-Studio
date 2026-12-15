// People › Clients (admin): one profile per client — name, logo and contact details. A profile is linked to
// projects by the client name, and to a client login by email: that login then sees the profile under Profile.
import { useState } from "react";
import { db, useStore, commit } from "../store/db.js";
import { toast } from "../lib/fx.js";
import { rs, short, sum, dueIn } from "../lib/core.js";
import { openP } from "../store/actions.jsx";
import { useLogins } from "../lib/logins.js";
import { openSheet, closeSheet } from "../components/Sheet.jsx";

const FIELDS = [
  ["contact", "Contact person"], ["phone", "Phone", "tel"], ["email", "Email", "email"], ["address", "Address"], ["city", "City"],
  ["gstin", "GSTIN"], ["website", "Website", "url"], ["instagram", "Instagram"],
];
const key = (s) => short(s).trim().toLowerCase();
const projectsOf = (name) => db.jobs.map((j, i) => ({ j, i })).filter((x) => key(x.j.name) === key(name));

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

export default function Clients() {
  const { jobs, clients } = useStore();
  const logins = (useLogins().users || []).filter((u) => u.role === "client").map((u) => u.email);
  const loginOf = (c) => { const m = (c.login || c.email || "").toLowerCase(); return m && logins.includes(m) ? m : ""; };
  const known = new Set(clients.map((c) => key(c.name)));
  const loose = [...new Set(jobs.map((j) => short(j.name)).filter((n) => n && !known.has(key(n))))];
  const sorted = [...clients].sort((a, b) => a.name.localeCompare(b.name));
  return <>
    <div className="card">
      {!sorted.length && <p className="m">No client profiles yet. Add one with <b>+ Add</b>.</p>}
      {sorted.map((c) => {
        const l = projectsOf(c.name), d = sum(l, (x) => dueIn(x.j)), lg = loginOf(c);
        return <div key={c.id} className="line">
          <span className="row" style={{ flexWrap: "nowrap" }}><Logo c={c} />
            <span><b>{c.name}</b><small style={{ display: "block" }}>{[c.contact, c.phone, c.city].filter(Boolean).join(" · ") || "No contact details yet"}</small>
              <small style={{ display: "block" }}>{l.length} project{l.length == 1 ? "" : "s"}{d ? " · owes " + rs(d) : ""} · {lg ? "client login: " + lg : "no client login"}</small></span></span>
          <span className="row" style={{ flexWrap: "nowrap" }}>{l[0] && <button onClick={() => openP(l[0].i)}>Project</button>}<button className="p" onClick={() => openClient(c.id)}>Profile</button></span>
        </div>;
      })}
    </div>
    {loose.length > 0 && <>
      <h3 style={{ margin: "18px 0 6px" }}>From projects, no profile yet</h3>
      <div className="card">{loose.map((n) => {
        const l = projectsOf(n);
        return <div key={n} className="line"><span className="row" style={{ flexWrap: "nowrap" }}><Logo c={{ name: n }} /><span>{n}<small style={{ display: "block" }}>{l.length} project{l.length == 1 ? "" : "s"}{l[0]?.j.phone ? " · " + l[0].j.phone : ""}</small></span></span>
          <span className="row" style={{ flexWrap: "nowrap" }}>{l[0] && <button onClick={() => openP(l[0].i)}>Project</button>}<button onClick={() => openClient(null, { name: n, phone: l[0]?.j.phone || "" })}>Create profile</button></span></div>;
      })}</div>
    </>}
  </>;
}
