// People › Sharing (admin): choose one client, then decide exactly what appears on their dashboard.
// Each project can be shared or not, and each category within it switched on or off. Saved straight to the
// server, which builds the client's dashboard from these settings, so changes show on their devices within seconds.
import { useEffect, useState } from "react";
import { db, ui, useStore, commit } from "../store/db.js";
import { saveNow } from "../store/sync.js";
import { request } from "../lib/auth.js";
import { toast } from "../lib/fx.js";
import { titleOf, short, dmy, quotesOf, STAGES } from "../lib/core.js";
import { useLogins, saveLogin } from "../lib/logins.js";
import { H2 } from "../components/ui.jsx";
import { newClient } from "./Logins.jsx";

export const CATS = [
  ["progress", "Project progress", "Stage and % complete"],
  ["designs", "Designs and files", "Presentations, drawings, photos"],
  ["quotation", "Quotation", "With PDF download"],
  ["invoice", "Invoice", "With PDF download"],
  ["payments", "Payment information", "Schedule, balance, bank details"],
  ["updates", "Updates and announcements", "Site diary entries marked for the client"],
  ["tasks", "Tasks", "Read-only checklist"],
  ["schedule", "Work schedule", "Trades and dates"],
];
const ALL_ON = Object.fromEntries(CATS.map(([k]) => [k, true])), ALL_OFF = Object.fromEntries(CATS.map(([k]) => [k, false]));

/** Opens People › Sharing with this client selected. */
export function openSharing(clientId) { ui.seg.people = "sharing"; ui.shareClient = clientId; commit(); }

async function save(u, jobIds, share, msg) {
  try { await saveNow(); await saveLogin(u.id, { jobIds, share }); if (msg) toast(msg); }
  catch (e) { toast(e.message); }
}

function ProjectShare({ u, j }) {
  const shared = u.jobIds.includes(j.id), on = u.share[j.id] || ALL_OFF;
  const setProject = (v) => save(u, v ? [...u.jobIds, j.id] : u.jobIds.filter((x) => x !== j.id), {}, v ? "Project shared. Tap a category to hide it." : "Project unshared. It is gone from their dashboard.");
  // Turning Quotation on with every quotation hidden would show the client nothing: show the main one.
  const setCats = (next, msg) => { if (next.quotation && !on.quotation && j.q && !quotesOf(j).some((q) => q.shown !== false)) { j.q.shown = true; commit(); } return save(u, u.jobIds, { [j.id]: next }, msg); };
  return <div className="card">
    <div className="row" style={{ flexWrap: "nowrap" }}>
      <span style={{ flex: 1 }}><b>{titleOf(j)}</b><small style={{ display: "block" }}>{short(j.name)} · {j.place} · {STAGES[j.stage]}</small></span>
      <button className={shared ? "p" : ""} aria-pressed={shared} onClick={() => setProject(!shared)}>{shared ? "Shared ✓" : "Share project"}</button>
    </div>
    {shared && <>
      <div className="pill-list" style={{ margin: "12px 0 6px" }}>
        {CATS.map(([k, label, hint]) => <button key={k} className={on[k] ? "on" : ""} aria-pressed={!!on[k]} title={hint} onClick={() => setCats({ ...on, [k]: !on[k] })}>{on[k] ? "✓ " : ""}{label}</button>)}
      </div>
      <p className="row" style={{ margin: 0 }}><small>Tap a category to show or hide it.</small>
        <span className="acct"><button onClick={() => setCats(ALL_ON, "Everything shared")}>Share all</button><button onClick={() => setCats(ALL_OFF, "All categories hidden")}>Hide all</button></span></p>
      {on.designs && <ProjectFiles j={j} />}
      {on.quotation && !j.q && <p className="warn">There is no quotation for this project yet.</p>}
      {on.quotation && j.q && <div style={{ marginTop: 8 }}><small>Quotations the client sees</small>
        {quotesOf(j).map((q, k) => <div key={q.id || k} className="line"><span>{q.no}<small> · {q.opt || "no option chosen"}</small></span><button className={q.shown !== false ? "p" : ""} aria-pressed={q.shown !== false} onClick={() => { q.shown = q.shown === false; commit(); }}>{q.shown !== false ? "Shown ✓" : "Hidden"}</button></div>)}</div>}
      {on.invoice && !j.inv && <p className="warn">There is no invoice for this project yet. Convert the quotation to show one.</p>}
      {on.updates && !(j.log || []).some((l) => l.client) && <p className="warn">No diary entry is marked "Client sees" yet. Use the site diary on the project page, or post an announcement below.</p>}
    </>}
  </div>;
}

/** Files attached to a project for its clients (presentations from Designs, or any PDF / image). */
function ProjectFiles({ j }) {
  const [list, setList] = useState(null), [busy, setBusy] = useState(false);
  const load = () => request("GET", "/api/admin/shares?job=" + encodeURIComponent(j.id)).then((r) => setList(r.shares), () => setList([]));
  useEffect(() => { load(); }, [j.id]);
  async function upload(files) {
    setBusy(true);
    try {
      await saveNow();
      // Shares already turn "Designs and files" on for this project's clients.
      for (const f of files) await request("POST", `/api/admin/shares?job=${encodeURIComponent(j.id)}&title=${encodeURIComponent(f.name.replace(/\.[^.]+$/, ""))}`, undefined, { raw: f });
      toast("Shared"); load();
    } catch (e) { toast(e.message); }
    setBusy(false);
  }
  const remove = async (s) => { try { await request("DELETE", "/api/admin/shares/" + encodeURIComponent(s.id)); toast("No longer shared"); load(); } catch (e) { toast(e.message); } };
  return <div style={{ marginTop: 10 }}>
    <small>Files on this project (seen by every client it is shared with who has Designs on)</small>
    {(list || []).map((s) => <div key={s.id} className="line"><span>{s.title}<small> · {(s.mime || "application/pdf").split("/")[1]} · {dmy(s.createdAt.slice(0, 10))}</small></span><button onClick={() => remove(s)}>Remove</button></div>)}
    {list && !list.length && <p className="m">No files yet. Use "Share with client" on a design presentation, or add files here.</p>}
    <label className="drop" style={{ marginTop: 8 }}><b>+</b><strong>{busy ? "Uploading…" : "Add PDF or images"}</strong><small>PDF, JPG, PNG or WebP</small>
      <input type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => { upload([...e.target.files]); e.target.value = ""; }} /></label>
  </div>;
}

function Announcements({ u }) {
  const [list, setList] = useState(null);
  const load = () => request("GET", "/api/admin/announcements?client=" + encodeURIComponent(u.id)).then((r) => setList(r.announcements), () => setList([]));
  useEffect(() => { load(); }, [u.id]);
  async function post(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try { await request("POST", "/api/admin/announcements", { clientId: u.id, jobId: f.job || null, title: f.title, text: f.text }); e.target.reset(); toast("Announcement posted"); load(); }
    catch (x) { toast(x.message); }
  }
  const remove = async (a) => { try { await request("DELETE", "/api/admin/announcements/" + encodeURIComponent(a.id)); toast("Announcement removed"); load(); } catch (x) { toast(x.message); } };
  return <>
    <H2>Announcements to {u.name}</H2>
    <form className="card" onSubmit={post}>
      <label>About<select name="job"><option value="">General (always shown)</option>{u.jobIds.map((id) => { const j = db.jobs.find((x) => x.id === id); return j && <option key={id} value={id}>{titleOf(j)} (needs Updates on)</option>; })}</select></label>
      <label>Title<input name="title" maxLength={120} placeholder="Site visit on Saturday" required={false} /></label>
      <label>Message<textarea name="text" rows={3} maxLength={2000} required placeholder="Our team will be on site from 10 am to finalise the laminate samples." /></label>
      <button className="p">Post announcement</button>
      {(list || []).map((a) => <div key={a.id} className="line"><span>{a.title && <b>{a.title} </b>}{a.text}<small style={{ display: "block" }}>{dmy(a.createdAt.slice(0, 10))}{a.jobId ? " · " + (db.jobs.find((j) => j.id === a.jobId)?.q?.title || "project") : " · general"}</small></span><button type="button" onClick={() => remove(a)}>Remove</button></div>)}
    </form>
  </>;
}

export default function Sharing() {
  useStore();
  const { users } = useLogins();
  if (!users) return <p className="m pulse">Loading…</p>;
  const clients = users.filter((u) => u.role === "client");
  if (!clients.length) return <div className="card"><p className="m">No client logins yet. Add a client with an email in People › Clients, or add a login here.</p><button className="p" onClick={() => newClient()}>+ Client login</button></div>;
  const u = clients.find((x) => x.id === ui.shareClient) || clients[0];
  const shared = db.jobs.filter((j) => u.jobIds.includes(j.id)), rest = db.jobs.filter((j) => !u.jobIds.includes(j.id));
  return <>
    <p className="m">Pick a client, then choose what appears on their dashboard. A new project of a client is shared with them by itself. Unsharing removes it from their dashboard straight away.</p>
    <div className="card">
      <label>Client<select value={u.id} onChange={(e) => { ui.shareClient = e.target.value; commit(); }}>{clients.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.email}{c.jobIds.length ? ` · ${c.jobIds.length} shared` : ""}{c.active ? "" : " · disabled"}</option>)}</select></label>
      <small>{u.jobIds.length ? `${u.jobIds.length} project${u.jobIds.length > 1 ? "s" : ""} shared` : "Nothing shared yet: their dashboard is empty."}</small>
    </div>
    <H2 text="Projects">Shared with {u.name}</H2>
    {shared.length ? shared.map((j) => <ProjectShare key={j.id} u={u} j={j} />) : <div className="card"><p className="m" style={{ margin: 0 }}>No projects shared yet.</p></div>}
    <details className="card"><summary>Share another project ({rest.length})</summary>
      {rest.map((j) => <ProjectShare key={j.id} u={u} j={j} />)}
    </details>
    <Announcements u={u} />
  </>;
}
