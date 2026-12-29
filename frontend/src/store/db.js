// Shared app data, same shape as the original ("ls3" + "ls-decks").
// It now lives on the server (admin only, see store/sync.js). The first time the admin signs in,
// data saved by the old app in this browser's localStorage is read once and uploaded.
import { useSyncExternalStore } from "react";
import { ITEMS, quotesOf, today, info, live, todo, FEE_PCT, HSN, paid, payments } from "../lib/core.js";
import { payPlan, schView } from "../lib/schedule.js";
import { seedLib } from "../lib/catalog.js";
import { upgradeDoc } from "../lib/upgrade.js";

/** Office record: monthly pay and costs (rec), one-off costs, the history of deletions and changes, and the last closed month. */
function newOffice() { return { rec: [], costs: [], hist: [], lock: "" }; }
export const db = { jobs: [], bills: [], lib: {}, vendors: [], team: [], decks: [], clients: [], office: newOffice() };

/** Screen state that the original kept in module variables (filters, open panels, scan queue...). */
export const ui = {
  seg: { money: "collect", people: "clients", proj: "All" },
  qf: "All", lf: "Open", lt: "All", find: "", billFind: "",
  mode: "Edit", open: "", laid: [0, 5, 10],
  queue: [], sday: null, copyFrom: "", copyStart: "",
  shown: 0, shareClient: "",
  ot: "Today", oper: 30, ow: "Finished", oday: "", tper: "All time", twho: "", tfrom: "", tto: "", tf: "All", // Overview and Team
  bz: { per: "1", m: "", span: "Months" }, // Business period
};

let version = 0;
const subs = new Set();

let saver = null;
/** sync.js registers how to save (to the server). */
export const setSaver = (f) => { saver = f; };

export const newJobId = () => "j" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const newRefId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Money typed on a work schedule before it was joined to Payments (s.rec, s.paid) becomes real payments, when
 *  the project has none. Where money is already recorded there, that record is right and the typed copy goes. */
function joinMoney(j) {
  if (j.stage < 4 || !j.sch) return; // still being quoted: kept as typed until money is entered again
  const s = j.sch;
  if ((s.rec || s.paid) && !payments(j).length && !(paid(j) > 0)) {
    const l = payPlan(schView(j, s)).rec.map((amount, ph) => ({ no: "", date: "", amount, mode: "", towards: "Phase " + (ph + 1), ref: "", note: "", ph })).filter((p) => p.amount > 0);
    if (l.length) { j.pay = l; j.got = paid(j); if (j.inv) j.inv.received = j.got; }
  }
  for (const x of [s, ...(j.schAlts || [])]) { delete x.rec; delete x.paid; }
}

/** Gives every project a stable id (used for client and team access) and its task list once it is live.
 *  Presentations, team members and vendors get one too: their PDF documents are filed under it, so they stay
 *  attached when the list is reordered or a name changes. */
function normalise() {
  const seen = new Set();
  db.jobs.forEach((j) => {
    // A copied project (e.g. restored twice) must not keep the same id: the server refuses two projects with one id.
    info(j); if (!j.id || seen.has(j.id)) j.id = newJobId(); seen.add(j.id); if (live(j)) todo(j);
    // Quotations made before the Site Management & Handling Fee existed: drafts get the standard fee, approved ones keep their agreed total.
    quotesOf(j).forEach(({ q }) => { if (!Array.isArray(q.history)) q.history = []; if (q.fee == null) q.fee = j.stage >= 4 ? 0 : FEE_PCT; });
    [j.inv, ...(j.invs || [])].forEach((v) => { if (v && v.fee == null) v.fee = 0; });
    joinMoney(j);
    // Every item carries the standard HSN/SAC code unless one was typed (shown only when "Show HSN/SAC" is ticked).
    [...quotesOf(j).map((x) => x.q), j.inv, ...(j.invs || [])].forEach((d) => d && (d.sections || []).forEach((sec) => (sec.items || []).forEach((x) => { if (!x.hsn) x.hsn = HSN; })));
  });
  db.decks.forEach((d) => { if (d && !d.id) d.id = newRefId("dk"); });
  db.team.forEach((p) => { if (p && !p.id) p.id = newRefId("tm"); });
  db.vendors.forEach((v) => { if (v && !v.id) v.id = newRefId("vn"); });
  db.clients.forEach((c) => { if (c && !c.id) c.id = newRefId("cl"); });
  // Projects are tied to their client by id, so they stay together when either is renamed.
  const key = (s) => String(s || "").replace("Sample: ", "").trim().toLowerCase(), byName = new Map(db.clients.filter(Boolean).map((c) => [key(c.name), c.id]));
  db.jobs.forEach((j) => { if (!j.clientId && byName.has(key(j.name))) j.clientId = byName.get(key(j.name)); });
}

/** The document sent to the server. Unsaved local image URLs are dropped, as before. */
export function snapshot() {
  normalise();
  return JSON.parse(JSON.stringify({ jobs: db.jobs, bills: db.bills, lib: db.lib, vendors: db.vendors, team: db.team, decks: db.decks, clients: db.clients, office: db.office }, (k, v) => (k == "img" && String(v).startsWith("blob:") ? "" : v)));
}

export function persist() {
  normalise();
  if (saver) saver();
}

/** Replaces all data in place with a document from the server. */
export function loadDoc(d) {
  upgradeDoc(d);
  Object.assign(db, { jobs: d.jobs, bills: d.bills, lib: d.lib, vendors: d.vendors, team: d.team, decks: d.decks || [], clients: d.clients || [], office: { ...newOffice(), ...(d.office || {}) } });
  seedLib();
}

/** Save and redraw every screen (the original's render()). */
export function commit() {
  persist();
  version++;
  subs.forEach((f) => f());
}
/** Redraw without changing anything (used after async work such as image loading). */
export function refresh() { version++; subs.forEach((f) => f()); }

const subscribe = (cb) => { subs.add(cb); return () => subs.delete(cb); };
export function useStore() { useSyncExternalStore(subscribe, () => version); return db; }

/** True for the demo records the old prototype created ("Sample: ..." names, its placeholder bill). */
const isSample = (name) => /^Sample: /.test(String(name || ""));

/** Removes the old prototype's demo records from a document, keeping everything else (and bill/deck links to kept projects). */
export function dropSamples(d) {
  const map = {}, jobs = [];
  (d.jobs || []).forEach((j, i) => { if (!isSample(j.name)) { map[i] = jobs.length; jobs.push(j); } });
  const relink = (x) => (x.job == null || x.job < 0 ? x : x.job in map ? { ...x, job: map[x.job] } : null);
  const bills = (d.bills || []).filter((b) => !isSample(b.v) && !(b.v == "Plywood supplier" && b.a == 42000 && !b.due)).map(relink).filter(Boolean);
  const decks = (d.decks || []).map(relink).filter(Boolean);
  return { ...d, jobs, bills, decks, vendors: (d.vendors || []).filter((v) => !isSample(v.n)), team: (d.team || []).filter((p) => !isSample(p.n)) };
}

/** Starts the store from server data. With none yet (first run), brings in this browser's old data (without demo records) or starts empty. */
export function initStore(server) {
  if (server) { loadDoc(server); normalise(); return; }
  let old = null;
  try { old = JSON.parse(localStorage.getItem("ls3")); } catch (e) {}
  let decks = [];
  try { decks = JSON.parse(localStorage.getItem("ls-decks")) || []; } catch (e) {}
  const d = dropSamples({ jobs: old?.jobs || [], bills: old?.bills || [], vendors: old?.vendors || [], team: old?.team || [], decks });
  Object.assign(db, { jobs: d.jobs, bills: d.bills, lib: old?.lib || { ...ITEMS }, vendors: d.vendors, team: d.team, decks: d.decks });
  seedLib();
  persist();
}
