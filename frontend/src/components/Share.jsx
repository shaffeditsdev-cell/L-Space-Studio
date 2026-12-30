// Sharing a quotation, invoice or schedule with the client. The server keeps a fixed copy (backend/lib/copies.js):
// edits here stay hidden until "Share update".
import { useEffect, useState } from "react";
import { go } from "../lib/nav.js";
import { toast } from "../lib/fx.js";
import { request } from "../lib/auth.js";
import { saveNow, onSaved } from "../store/sync.js";
import { ready } from "../store/actions.jsx";
import { short, titleOf, tierDoc, calc, totals, rs, paid, dmy, invView, tierName } from "../lib/core.js";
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

/** t: the price option of a quotation. Only that one goes to the client. */
export async function share(j, kind, t) {
  const run = async () => {
    try {
      if (kind == "quotation" && j.stage < 3) j.stage = 3; // sharing a draft sends it
      const x = kind.includes(":") && quoOf(j, kind); if (x && x.st == "Draft") x.st = "Sent";
      await saveNow();
      const r = await request("POST", url, { job: j.id, kind, opt: t });
      toast(r.clients.length ? (t ? `${tierName(t)} shared. The client sees this version now` : "Shared. The client sees this version now") : "Ready, but this project has no client login yet");
    } catch (e) { toast(e.message); }
    reload();
  };
  const q = kind.startsWith("quotation") && quoOf(j, kind);
  if (q) ready(q, "Share", run, [t]);
  else run();
}
async function stop(j, kind, t) {
  try { await request("DELETE", `${url}?job=${encodeURIComponent(j.id)}&kind=${encodeURIComponent(kind)}${t ? "&opt=" + t : ""}`); toast(`The client can no longer see ${tierName(t) || "this"}`); } catch (e) { toast(e.message); }
  reload();
}
const SAY = {
  off: (n) => `${n} cannot see this.`,
  shared: (n, s) => `Shared on ${dmy(s.on)}. ${n} sees this version.`,
  changed: (n) => `You changed this after sharing. ${n} still sees the earlier version.`,
  gone: (n) => `Deleted or cancelled on your side. ${n} still sees the shared copy.`,
};
const TAG = { off: ["Not shared", ""], shared: ["Shared", "Approved"], changed: ["Changed", "Sent"], gone: ["Removed", "Sent"] };
const Btns = ({ j, kind, s, t }) => <span className="row k-btns">
  {(s.state == "off" || s.state == "changed") && <button className="p" onClick={() => share(j, kind, t)}>{s.state == "changed" ? `Share ${t ? tierName(t) + " " : ""}update` : `Share ${t ? tierName(t) + " " : ""}with client`}</button>}
  {s.state != "off" && <button onClick={() => stop(j, kind, t)}>Stop sharing{t ? " " + tierName(t) : ""}</button>}
</span>;
/** Every option of every quotation on the project, with its own share state: [{ kind, t, s }]. */
const optRows = (states) => Object.entries(states || {}).filter(([k]) => k.startsWith("quotation")).flatMap(([kind, x]) => Object.entries(x.opts || {}).map(([t, s]) => ({ kind, t, s })));

/** The "Client portal" box on a quotation, invoice or schedule. t: the price option open now. Everything else the client can see from this project's quotations is listed too. */
export function ShareBox({ j, kind, t }) {
  const c = useCopies(j.id), all = c?.states?.[kind], s = t ? all?.opts?.[t] : all;
  const also = t ? optRows(c?.states).filter((r) => r.s.on && !(r.kind == kind && r.t == t)) : [];
  if ((!s || s.state == "none") && !also.length) return null;
  return <div className={"card k-share " + (s?.state || "off")}><b>Client portal{t ? ", " + tierName(t) : ""}</b>
    {s && s.state != "none" && <><p className="m">{t && s.state == "off" ? `${short(j.name)} cannot see ${tierName(t)}. Only ${tierName(t)} is sent when you share it.` : SAY[s.state](short(j.name), s)}{!c.clients.length && s.state != "off" ? " This project has no client login yet." : ""}</p><Btns j={j} kind={kind} s={s} t={t} /></>}
    {also.length > 0 && <div className="k-also"><p className="m">{short(j.name)} also sees:</p>{also.map((r) => <div key={r.kind + r.t} className="row"><span><b>{tierName(r.t)}</b><small style={{ display: "block" }}>{[r.s.no, r.s.title].filter(Boolean).join(" · ")}</small></span><button onClick={() => stop(j, r.kind, r.t)}>Stop sharing {tierName(r.t)}</button></div>)}</div>}
  </div>;
}

/** The key an invoice is shared under (the same as in backend/lib/copies.js). */
export const invKind = (v) => (v?.id ? "invoice:" + v.id : "invoice");
const billOf = (j, kind) => [j.inv, ...(j.invs || [])].filter(Boolean).filter((v) => invKind(v) == kind).map((v) => invView(j, v === j.inv ? "" : v.id))[0];
/** One row for each invoice, shared or not, then the schedule. */
const rowsOf = (states) => { const l = Object.keys(states || {}).filter((k) => k.split(":")[0] == "invoice" && states[k].state != "none"); return [...(l.length ? l : ["invoice"]).map((k) => [k, l.length > 1 ? "Invoice " + (states[k].no || "") : "Invoice", (j) => { const V = billOf(j, k); return V && `${V.inv.title ? V.inv.title + ", " : ""}${V.inv.no}, ${rs(totals(V).t)}, ${rs(paid(V))} paid`; }]), ...KINDS]; };
const KINDS = [["schedule", "Schedule", (j) => j.sch && overall(j.sch) + "% completed"]];
function ClientSheet({ j }) {
  const c = useCopies(j.id);
  const unshare = async (f) => { try { await request("DELETE", "/api/admin/shares/" + encodeURIComponent(f.id)); toast("No longer shared"); } catch (e) { toast(e.message); } reload(); };
  return <>
    <div className="row"><h2 style={{ margin: 0 }}>Client view</h2><button onClick={closeSheet}>Close</button></div>
    <p className="m">What {short(j.name)} sees for {titleOf(j)}. Your edits, payments and new items stay with you until you share them. Costs, profit, bills, leads and team are never shared.</p>
    <p className="row k-btns"><button className="p" onClick={() => { closeSheet(); go("/view-as-client/" + j.id); }}>View as client</button><button onClick={() => { closeSheet(); if (c?.clients[0]) { openSharing(c.clients[0].id); go("/people"); } else newClient(j.id); }}>{c?.clients.length ? "Client sign-in and switches" : "+ Client login"}</button></p>
    {!c?.states ? <p className="m pulse">Loading…</p> : <>
      {!c.clients.length && <p className="warn">No client login can open this project yet. Add one, then share.</p>}
      {!optRows(c.states).length && <div className="k-shrow"><b>Quotation</b><small style={{ display: "block" }}>Nothing here yet.</small></div>}
      {[...optRows(c.states).map(({ kind, t, s }) => [kind, `${tierName(t)} quotation, ${quoOf(j, kind)?.title || s.title || titleOf(j)}`, () => { const d = tierDoc(quoOf(j, kind), t); return `${d.no}, ${rs(calc(d).t)}`; }, s, t]), ...rowsOf(c.states).map(([k, t, sub]) => [k, t, sub, c.states[k]])].map(([k, t, sub, s, o]) => { return <div key={k + (o || "")} className="k-shrow"><div className="row"><span><b>{t}</b><small style={{ display: "block" }}>{s.state == "none" ? "Nothing here yet." : s.state == "gone" ? SAY.gone("The client") : sub(j)}</small></span>{s.state != "none" && <span className={"tag " + TAG[s.state][1]}>{TAG[s.state][0]}</span>}</div>{s.state != "none" && <Btns j={j} kind={k} s={s} t={o} />}</div>; })}
      {c.minutes?.length > 0 && <><h3>Minutes of meeting</h3>{c.minutes.map((m) => <div key={m.id} className="k-shrow row"><span><b>{m.title}</b><small style={{ display: "block" }}>Shared {dmy(m.on)}</small></span></div>)}<p className="m">Stop sharing one from the project's Minutes tab.</p></>}
      <h3>Designs and files</h3>
      {c.files.length ? c.files.map((f) => <div key={f.id} className="k-shrow row"><span><b>{f.title}</b><small style={{ display: "block" }}>Shared {dmy(f.createdAt.slice(0, 10))}</small></span><button onClick={() => unshare(f)}>Stop sharing</button></div>) : <p className="m">None shared. Share a design from its presentation page.</p>}
    </>}
  </>;
}
export const openClientView = (j) => openSheet(() => <ClientSheet j={j} />, "Client view");

/** The strip on a project page: how much is shared, with "View as client". */
export function ClientCard({ j }) {
  const c = useCopies(j.id), l = c ? [...optRows(c.states).map((r) => r.s), ...rowsOf(c.states).map(([k]) => c.states?.[k] || {})] : [], on = l.filter((s) => s.on).length + (c?.files.length || 0) + (c?.minutes?.length || 0), old = l.filter((s) => s.state == "changed").length;
  return <div className="k-client"><button className="k-ccard" onClick={() => openClientView(j)}><span><b>Client view</b><small>{!c ? "Loading…" : on ? `${on} item${on == 1 ? "" : "s"} shared${old ? `, ${old} changed since` : ", all up to date"}` : "Nothing shared yet"}</small></span><span>Review →</span></button>
    <button className="k-eye" onClick={() => go("/view-as-client/" + j.id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" /><circle cx="12" cy="12" r="3" /></svg>View as client</button></div>;
}
