// What the client sees: fixed copies. The client never reads the studio's live records.
// Pressing Share stores a copy that holds only the fields listed here. Later edits stay with the studio until
// "Share update" makes a new copy, and "Stop sharing" deletes it. A copy also stays when the original is
// cancelled or deleted, until the owner stops sharing it.
// Never copied: costs, profit, bills, leads, team names, who does a work, payment notes and references.
import { jsonFile } from "./jsonFile.js";
import { getState } from "./studio.js";
import { allUsers } from "./users.js";
import { r2, calc, paid, creditOf, planRows, overall, tierWork, tierNo, hasWork, okDoc, tierTerms, TIERS } from "./quoteMath.js";

const store = jsonFile("copies.json", () => ({ made: false, jobs: {} }));
export const KINDS = ["quotation", "invoice", "schedule"];
/** "quotation:<id>" is one of the project's further quotations (job.more), each shared on its own. */
const MORE = /^quotation:[\w-]{1,40}$/;
export const isKind = (k) => typeof k === "string" && (KINDS.includes(k) || MORE.test(k));
const extra = (j, k) => (Array.isArray(j.more) ? j.more : []).find((q) => q && "quotation:" + q.id === k) || null;

const day = () => new Date().toLocaleDateString("en-CA");
const live = (id) => getState().data?.jobs?.find((j) => j && j.id === id) || null;
const jobTitle = (j) => j.title || j.q?.title || j.place || "Your project";
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] != null).map((k) => [k, o[k]]));
const DOC = ["no", "rev", "date", "expiry", "state", "client", "site", "addr", "phone", "email", "gstin", "subject", "discType", "disc", "fee", "notes", "terms", "noTax", "hideGstin", "showHsn"];
const work = (sections) => (sections || []).map((s) => ({ name: s.name, items: (s.items || []).map((x) => ({ title: x.title, desc: x.desc || "", unit: x.unit, qty: x.qty, rate: x.rate, gst: x.gst, hsn: x.hsn || "" })) }));

/** The fields the client may have, taken from the live project. null: there is nothing to share yet. */
export const makeCopy = {
  quotation(j, q = j.q, ok = j.stage >= 4) {
    if (!q) return null;
    const cur = q.tier || "High", opts = TIERS.filter((t) => t === cur || hasWork(q, t));
    return { ...pick(q, [...DOC, "split", "opt"]), title: q.title || jobTitle(j), status: ok ? "Approved" : "Sent", tier: cur, okTier: q.okTier || (ok ? okDoc(q).tier || cur : ""), opts: Object.fromEntries(opts.map((t) => [t, { no: tierNo(q, t), sections: work(tierWork(q, t)), ...(tierTerms(q, t) !== q.terms && { terms: tierTerms(q, t) }) }])) };
  },
  invoice(j) {
    const v = j.inv; if (!v) return null;
    return {
      ...pick(v, [...DOC, "bank"]), title: v.title || jobTitle(j), sections: work(v.sections), less: creditOf(j), next: v.next || v.expiry || "", received: r2(paid(j)),
      pays: (Array.isArray(j.pay) ? j.pay : []).filter((p) => +p.amount).map((p) => ({ date: p.date || "", amt: r2((+p.amount || 0) + (+p.tds || 0)), mode: p.refund ? "Refund to you" : +p.tds ? (p.mode || "Payment") + ", with TDS" : p.mode || "" })),
      plan: planRows(j).map(({ name, share, amt, got }) => ({ name, share, amt, got })),
    };
  },
  schedule(j) {
    const s = j.sch; if (!s) return null;
    return { ...pick(s, ["opt", "start", "end", "ph", "p2", "p3", "mode", "own"]), tasks: (s.tasks || []).map((t) => pick(t, ["name", "from", "to", "done", "ic"])) };
  },
};

const build = (j, kind) => { if (KINDS.includes(kind)) return makeCopy[kind](j); const q = extra(j, kind); return q ? makeCopy.quotation(j, q, q.st === "Approved") : null; };

/** First run after this was added: whatever clients could already see becomes their first copy, so nothing disappears. */
function all() {
  const s = store.get();
  if (s.made || !getState().data) return s;
  const on = {}, hidden = (q) => !q || q.shown === false;
  for (const u of allUsers()) if (u.role === "client") for (const id of u.jobIds || []) { const w = u.share?.[id] || {}, o = (on[id] ||= {}); if (w.quotation) o.quotation = 1; if (w.invoice || w.payments) o.invoice = 1; if (w.schedule || w.progress) o.schedule = 1; }
  store.set({ made: true, jobs: s.jobs || {} });
  for (const id in on) {
    const j = live(id); if (!j) continue;
    // Quotations the studio had marked as not shown stay hidden; every other one was on the client's page.
    const kinds = Object.keys(on[id]).filter((k) => k !== "quotation" || !hidden(j.q));
    if (on[id].quotation) kinds.push(...(Array.isArray(j.more) ? j.more : []).filter((q) => !hidden(q) && (q.shown === true || q.st !== "Draft")).map((q) => "quotation:" + q.id));
    for (const kind of kinds) if (isKind(kind) && !store.get().jobs[id]?.[kind]) shareCopy(id, kind);
  }
  return store.get();
}

export function shareCopy(jobId, kind) {
  const j = live(jobId), data = j && isKind(kind) ? build(j, kind) : null;
  if (!data) return null;
  const s = store.get(), rec = s.jobs[jobId] || {}, ver = { ...(rec.ver || {}) };
  ver[kind] = (ver[kind] || 0) + 1;
  const copy = JSON.parse(JSON.stringify({ on: day(), ver: ver[kind], data }));
  store.set({ ...s, jobs: { ...s.jobs, [jobId]: { ...rec, title: jobTitle(j), place: j.place || "", ver, [kind]: copy } } });
  return copy;
}
export function stopCopy(jobId, kind) {
  const s = all(), rec = s.jobs[jobId];
  if (!isKind(kind) || !rec?.[kind]) return false;
  const next = { ...rec }; delete next[kind];
  store.set({ ...s, jobs: { ...s.jobs, [jobId]: next } });
  return true;
}
/** Makes the first copies now. Called before a client is linked to a project, so a new link never shares anything by itself. */
export const firstCopies = () => { all(); };
export const copiesOf = (jobId) => all().jobs[jobId] || {};

const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(JSON.parse(JSON.stringify(b))));
/** For the owner: is each item not shared (off), shared, changed since, or removed on the studio's side? */
export function copyStates(jobId) {
  const j = live(jobId), rec = copiesOf(jobId), out = {};
  const more = (Array.isArray(j?.more) ? j.more : []).map((q) => "quotation:" + q.id);
  for (const k of new Set([...KINDS, ...more, ...Object.keys(rec).filter((x) => MORE.test(x))])) {
    const now = j && build(j, k), c = rec[k];
    out[k] = c ? { state: !now ? "gone" : same(c.data, now) ? "shared" : "changed", on: c.on, ver: c.ver, title: c.data.title || "", no: c.data.no || "" } : { state: now ? "off" : "none" };
  }
  return out;
}

/* ---------- what is sent to the client, with every total worked out here ---------- */
export const quotationView = (c) => ({ on: c.on, ver: c.ver, ...c.data, opts: Object.fromEntries(Object.entries(c.data.opts).map(([t, o]) => [t, { ...o, total: calc({ ...c.data, sections: o.sections }).t }])) });
/** full: with items and PDF. Otherwise only the payment figures (the "Payment information" switch without "Invoice"). */
export function invoiceView(c, full) {
  const d = c.data, total = calc(d).t, due = r2(total - (d.less || 0)), got = r2(d.received), left = r2(Math.max(0, due - got));
  const money = { total, less: d.less || 0, due, paid: got, left, status: left <= 0.5 ? "Paid" : got > 0 ? "Part paid" : "To pay", next: d.next, pays: d.pays, plan: d.plan, bank: d.bank || "" };
  return { on: c.on, ver: c.ver, no: d.no, title: d.title, date: d.date, ...money, doc: full ? pick(d, [...DOC, "bank", "title", "sections"]) : null };
}
export const scheduleView = (c, inv) => ({ on: c.on, ver: c.ver, ...c.data, progress: overall(c.data), ...(inv ? { value: inv.due, pay: inv.plan.map((p) => p.share), rec: inv.plan.map((p) => p.got) } : {}) });
