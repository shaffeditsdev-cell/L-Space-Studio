// Sharing a quotation, invoice or schedule with the client. The server keeps a fixed copy (backend/lib/copies.js):
// edits here stay hidden until "Share update".
import { useEffect, useState } from "react";
import { go } from "../lib/nav.js";
import { toast } from "../lib/fx.js";
import { request } from "../lib/auth.js";
import { saveNow, onSaved } from "../store/sync.js";
import { ready } from "../store/actions.jsx";
import { TIERS, hasWork, short, titleOf, okDoc, calc, totals, rs, paid, dmy } from "../lib/core.js";
import { overall } from "../lib/schedule.js";
import { openSheet, closeSheet } from "./Sheet.jsx";
import { openSharing } from "../pages/Sharing.jsx";
import { newClient } from "../pages/Logins.jsx";

const url = "/api/admin/copies", subs = new Set();
/** What is shared on this project: { states, clients, files }, read again after every save. */
export function useCopies(jobId) {
  const [c, setC] = useState(null);
  useEffect(() => {
    let on = true;
    const load = () => { if (jobId) request("GET", url + "?job=" + encodeURIComponent(jobId)).then((r) => on && setC(r), () => {}); };
    const off = onSaved(load); subs.add(load);
    saveNow().then(load); // a project made a moment ago must reach the server first
    return () => { on = false; off(); subs.delete(load); };
  }, [jobId]);
  return c;
}
export const reload = () => subs.forEach((f) => f());

/** The quotation behind a kind: "quotation" is the main one, "quotation:<id>" one of the others. */
const quoOf = (j, kind) => (kind == "quotation" ? j.q : (j.more || []).find((q) => "quotation:" + q.id == kind));

export async function share(j, kind) {
  const run = async () => {
    try {
      if (kind == "quotation" && j.stage < 3) j.stage = 3; // sharing a draft sends it
      const x = kind.includes(":") && quoOf(j, kind); if (x && x.st == "Draft") x.st = "Sent";
      await saveNow();
      const r = await request("POST", url, { job: j.id, kind });
      toast(r.clients.length ? "Shared. The client sees this version now" : "Ready, but this project has no client login yet");
    } catch (e) { toast(e.message); }
    reload();
  };
  const q = kind.startsWith("quotation") && quoOf(j, kind);
  if (q) ready(q, "Share", run, TIERS.filter((t) => hasWork(q, t)));
  else run();
}
async function stop(j, kind) {
  try { await request("DELETE", `${url}?job=${encodeURIComponent(j.id)}&kind=${kind}`); toast("The client can no longer see this"); } catch (e) { toast(e.message); }
  reload();
}
const SAY = {
  off: (n) => `${n} cannot see this.`,
  shared: (n, s) => `Shared on ${dmy(s.on)}. ${n} sees this version.`,
  changed: (n) => `You changed this after sharing. ${n} still sees the earlier version.`,
  gone: (n) => `Deleted or cancelled on your side. ${n} still sees the shared copy.`,
};
const TAG = { off: ["Not shared", ""], shared: ["Shared", "Approved"], changed: ["Changed", "Sent"], gone: ["Removed", "Sent"] };
const Btns = ({ j, kind, s }) => <span className="row k-btns">
  {(s.state == "off" || s.state == "changed") && <button className="p" onClick={() => share(j, kind)}>{s.state == "changed" ? "Share update" : "Share with client"}</button>}
  {s.state != "off" && <button onClick={() => stop(j, kind)}>Stop sharing</button>}
</span>;

/** The "Client portal" box on a quotation, invoice or schedule. */
export function ShareBox({ j, kind }) {
  const c = useCopies(j.id), s = c?.states?.[kind];
  if (!s || s.state == "none") return null;
  return <div className={"card k-share " + s.state}><b>Client portal</b><p className="m">{SAY[s.state](short(j.name), s)}{!c.clients.length && s.state != "off" ? " This project has no client login yet." : ""}</p><Btns j={j} kind={kind} s={s} /></div>;
}

const KINDS = [["quotation", "Quotation", (j) => j.q && `${j.q.no}, ${rs(calc(j.q).t)}`], ["invoice", "Invoice", (j) => j.inv && `${j.inv.no}, ${rs(totals(j).t)}, ${rs(paid(j))} paid`], ["schedule", "Schedule", (j) => j.sch && overall(j.sch) + "% completed"]];
function ClientSheet({ j }) {
  const c = useCopies(j.id);
  const unshare = async (f) => { try { await request("DELETE", "/api/admin/shares/" + encodeURIComponent(f.id)); toast("No longer shared"); } catch (e) { toast(e.message); } reload(); };
  return <>
    <div className="row"><h2 style={{ margin: 0 }}>Client view</h2><button onClick={closeSheet}>Close</button></div>
    <p className="m">What {short(j.name)} sees for {titleOf(j)}. Your edits, payments and new items stay with you until you share them. Costs, profit, bills, leads and team are never shared.</p>
    <p className="row k-btns"><button className="p" onClick={() => { closeSheet(); go("/view-as-client/" + j.id); }}>View as client</button><button onClick={() => { closeSheet(); if (c?.clients[0]) { openSharing(c.clients[0].id); go("/people"); } else newClient(j.id); }}>{c?.clients.length ? "Client sign-in and switches" : "+ Client login"}</button></p>
    {!c?.states ? <p className="m pulse">Loading…</p> : <>
      {!c.clients.length && <p className="warn">No client login can open this project yet. Add one, then share.</p>}
      {[...KINDS, ...Object.keys(c.states).filter((k) => k.includes(":")).map((k) => [k, "Quotation, " + (quoOf(j, k)?.title || c.states[k].title || c.states[k].no || "no name"), () => { const q = quoOf(j, k); return q && `${q.no}, ${rs(calc(okDoc(q)).t)}`; }])].map(([k, t, sub]) => { const s = c.states[k]; return <div key={k} className="k-shrow"><div className="row"><span><b>{t}</b><small style={{ display: "block" }}>{s.state == "none" ? "Nothing here yet." : s.state == "gone" ? SAY.gone("The client") : sub(j)}</small></span>{s.state != "none" && <span className={"tag " + TAG[s.state][1]}>{TAG[s.state][0]}</span>}</div>{s.state != "none" && <Btns j={j} kind={k} s={s} />}</div>; })}
      <h3>Designs and files</h3>
      {c.files.length ? c.files.map((f) => <div key={f.id} className="k-shrow row"><span><b>{f.title}</b><small style={{ display: "block" }}>Shared {dmy(f.createdAt.slice(0, 10))}</small></span><button onClick={() => unshare(f)}>Stop sharing</button></div>) : <p className="m">None shared. Share a design from its presentation page.</p>}
    </>}
  </>;
}
export const openClientView = (j) => openSheet(() => <ClientSheet j={j} />, "Client view");

/** The strip on a project page: how much is shared, with "View as client". */
export function ClientCard({ j }) {
  const c = useCopies(j.id), l = c ? Object.values(c.states || {}) : [], on = l.filter((s) => s.on).length + (c?.files.length || 0), old = l.filter((s) => s.state == "changed").length;
  return <div className="k-client"><button className="k-ccard" onClick={() => openClientView(j)}><span><b>Client view</b><small>{!c ? "Loading…" : on ? `${on} item${on == 1 ? "" : "s"} shared${old ? `, ${old} changed since` : ", all up to date"}` : "Nothing shared yet"}</small></span><span>Review →</span></button>
    <button className="k-eye" onClick={() => go("/view-as-client/" + j.id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" /><circle cx="12" cy="12" r="3" /></svg>View as client</button></div>;
}
