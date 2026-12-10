// Shared app data, same shape as the original ("ls3" + "ls-decks").
// It now lives on the server (admin only, see store/sync.js). The first time the admin signs in,
// data saved by the old app in this browser's localStorage is read once and uploaded.
import { useSyncExternalStore } from "react";
import { ITEMS, VILLA, newQuote, today, info, live, todo } from "../lib/core.js";
import { seedLib } from "../lib/catalog.js";

export const db = { jobs: [], bills: [], lib: {}, vendors: [], team: [], decks: [] };

/** Screen state that the original kept in module variables (filters, open panels, scan queue...). */
export const ui = {
  seg: { money: "collect", people: "clients", proj: "All" },
  qf: "All", lf: "Open", lt: "All", find: "", billFind: "",
  mode: "Edit", open: "", laid: [0, 5, 10],
  queue: [], sday: null, copyFrom: "", copyStart: "", deckPages: null,
  shown: 0, shareClient: "",
};

let version = 0;
const subs = new Set();

let saver = null;
/** sync.js registers how to save (to the server). */
export const setSaver = (f) => { saver = f; };

const newJobId = () => "j" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Gives every project a stable id (used for client and team access) and its task list once it is live. */
function normalise() {
  db.jobs.forEach((j) => { info(j); if (!j.id) j.id = newJobId(); if (live(j)) todo(j); });
}

/** The document sent to the server. Unsaved local image URLs are dropped, as before. */
export function snapshot() {
  normalise();
  return JSON.parse(JSON.stringify({ jobs: db.jobs, bills: db.bills, lib: db.lib, vendors: db.vendors, team: db.team, decks: db.decks }, (k, v) => (k == "img" && String(v).startsWith("blob:") ? "" : v)));
}

export function persist() {
  normalise();
  if (saver) saver();
}

/** Replaces all data in place with a document from the server. */
export function loadDoc(d) {
  Object.assign(db, { jobs: d.jobs, bills: d.bills, lib: d.lib, vendors: d.vendors, team: d.team, decks: d.decks || [] });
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

/** Starts the store from server data. With none yet (first run), migrates this browser's old data or seeds samples. */
export function initStore(server) {
  if (server) { loadDoc(server); normalise(); return; }
  let jobs = [
    { name: "Sample: Priya", place: "Anna Nagar 2BHK", stage: 2, lines: [], pack: "Basic", disc: 0, task: [] },
    { name: "Sample: Arun", place: "OMR villa", stage: 5, lines: [], pack: "", disc: 0, task: [1, 0, 0, 0] },
    { name: "Sample: Meena", place: "Velachery office", stage: 0, lines: [], pack: "Basic", disc: 0, task: [] },
  ];
  let bills = [{ job: 1, v: "Plywood supplier", a: 42000 }], lib = { ...ITEMS }, vendors, team;
  try { const s = JSON.parse(localStorage.getItem("ls3")); if (s) { jobs = s.jobs; bills = s.bills; lib = s.lib; vendors = s.vendors; team = s.team; } } catch (e) {}
  Object.assign(db, { jobs, bills, lib });

  if (!db.jobs[0].q) db.jobs[0].q = { ...newQuote(0, true), title: "Studio setup" };

  // seedVilla
  const j = db.jobs[1];
  if (j && j.name == "Sample: Arun" && !(j.q && j.q.sections.reduce((n, s) => n + s.items.length, 0) > 1)) {
    j.q = { ...newQuote(1), title: "OMR villa interiors", subject: "Proposed estimated quote for complete interior works at the OMR villa", sections: VILLA.map(([name, l]) => ({ name, items: l.map(([title, unit, qty, rate, desc]) => ({ title, unit, qty, rate, desc, gst: 18, hsn: "", meas: "" })) })) };
  }

  db.vendors = vendors || [{ n: "Sample: Sri Ply Traders", k: "Material vendor", p: "" }, { n: "Sample: Kumar Electricals", k: "Subcontractor", p: "" }, { n: "Sample: Ravi Painting Works", k: "Subcontractor", p: "" }];
  db.team = team || [{ n: "Sample: Divya", r: "Designer" }, { n: "Sample: Suresh", r: "Site supervisor" }, { n: "Sample: Imran", r: "Purchase" }, { n: "Sample: Lakshmi", r: "Accounts" }];
  if (db.bills.length == 1 && db.bills[0].v == "Plywood supplier") {
    const v = db.vendors;
    db.bills = [
      { job: 1, v: v[0].n, a: 142000, due: today(-2), paid: false, what: "Plywood and laminate" },
      { job: 1, v: v[1].n, a: 38000, due: today(4), paid: false, what: "Wiring, first stage" },
      { job: 1, v: v[2].n, a: 25000, due: today(-6), paid: true, what: "Painting advance" },
    ];
  }

  if (!db.jobs.some((j) => j.lead)) {
    [["Sample: Priya", "Residential", "Anna Nagar 2BHK", "Instagram", "3 to 4 lakh", 0], ["Sample: Arun", "Residential", "OMR villa", "Referral", "12 to 15 lakh", ""], ["Sample: Meena", "Commercial", "Velachery office", "Google", "6 lakh", -1]]
      .forEach(([n, type, space, source, budget, d]) => { const j = db.jobs.find((x) => x.name == n); if (j) j.lead = { type, space, source, budget, next: d === "" ? "" : today(d), need: "" }; });
    [["Sample: Farhan", "Commercial", "T Nagar boutique", "Meta ads", "8 lakh", 1, 0, "Shop front and display units"], ["Sample: Nithya", "Residential", "Porur 3BHK", "Website", "7 lakh", 0, 3, "Modular kitchen and wardrobes"]]
      .forEach(([name, type, space, source, budget, stage, d, need]) => db.jobs.push({ name, place: space, stage, lines: [], disc: 0, task: [], lead: { type, space, source, budget, next: today(d), need } }));
  }

  try { db.decks = JSON.parse(localStorage.getItem("ls-decks")) || []; } catch (e) { db.decks = []; }
  seedLib();
  persist();
}
