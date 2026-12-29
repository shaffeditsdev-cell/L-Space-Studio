// What the client sees: fixed copies. The client never reads the studio's live records.
// Pressing Share stores a copy that holds only the fields listed here. Later edits stay with the studio until
// "Share update" makes a new copy, and "Stop sharing" deletes it. A copy also stays when the original is
// cancelled or deleted, until the owner stops sharing it.
// Never copied: costs, profit, bills, leads, team names, who does a work, payment notes and references.
import { jsonFile } from "./jsonFile.js";
import { getState } from "./studio.js";
import { allUsers } from "./users.js";
import { r2, calc, paid, creditOf, planRows, overall, hasWork, okDoc, tierDoc, invView, TIERS } from "./quoteMath.js";

const store = jsonFile("copies.json", () => ({ made: false, jobs: {} }));
export const KINDS = ["quotation", "invoice", "schedule"];
/** "quotation:<id>" is one of the project's further quotations (job.more), "invoice:<id>" one of its further invoices
 *  (job.invs), each shared on its own. An invoice keeps its id, and so its copy, when it becomes the project's first one. */
const MORE = /^(quotation|invoice):[\w-]{1,40}$/;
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
  /** One price option (High, Mid or Low) of a quotation. The other options are never part of it. */
  quotation(j, q, ok, t) {
    if (!q || !TIERS.includes(t) || !hasWork(q, t)) return null;
    const d = tierDoc(q, t), won = q.okTier || okDoc(q).tier || "High";
    return { ...pick(d, [...DOC, "split", "opt"]), title: q.title || jobTitle(j), status: ok && t === won ? "Approved" : "Sent", tier: t, sections: work(d.sections) };
  },
  /** One invoice with its own payments. j: the project seen through that invoice. */
  invoice(j) {
    const v = j?.inv; if (!v) return null;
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

const isQuo = (kind) => kind.split(":")[0] === "quotation";
const isInv = (kind) => kind.split(":")[0] === "invoice";
/** The key an invoice is shared under: "invoice", or "invoice:<id>" when it has an id. */
export const invKind = (v) => (v?.id ? "invoice:" + v.id : "invoice");
const invAt = (j, kind) => { const v = [j.inv, ...(Array.isArray(j.invs) ? j.invs : [])].find((x) => x && invKind(x) === kind); return v ? invView(j, v === j.inv ? "" : v.id) : null; };
const quoOf = (j, kind) => (kind === "quotation" ? j.q : extra(j, kind)) || null;
const build = (j, kind, t) => (isQuo(kind) ? makeCopy.quotation(j, quoOf(j, kind), kind === "quotation" ? j.stage >= 4 : quoOf(j, kind)?.st === "Approved", t) : isInv(kind) ? makeCopy.invoice(invAt(j, kind)) : makeCopy[kind](j));

/* A shared quotation holds one complete piece per shared option in data.opts, each with its own date and version.
 * Older copies kept the common fields once, outside opts: pieces() reads both. */
function pieces(c) {
  if (!c) return {};
  const { opts = {}, okTier, ...d } = c.data, out = {};
  for (const t of TIERS) if (opts[t]) { const { on = c.on, ver = c.ver, total, ...o } = opts[t]; out[t] = { on, ver, data: { ...d, status: d.status === "Approved" && (okTier || t) === t ? "Approved" : "Sent", ...o, tier: t } }; }
  return out;
}
/** Everything outside opts comes from an option that is shared, so nothing of the others gets out. */
function joinPieces(ps) {
  const l = TIERS.filter((t) => ps[t]); if (!l.length) return null;
  const won = l.find((t) => ps[t].data.status === "Approved"), { sections, ...top } = ps[won || l[0]].data;
  return { on: l.map((t) => ps[t].on).sort().pop(), ver: Math.max(...l.map((t) => ps[t].ver)), data: { ...top, okTier: won || "", opts: Object.fromEntries(l.map((t) => [t, { ...ps[t].data, on: ps[t].on, ver: ps[t].ver }])) } };
}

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

/** t: the price option of a quotation. Only that one is shared; options shared before stay as they were. */
export function shareCopy(jobId, kind, t) {
  const j = live(jobId); if (!j || !isKind(kind)) return null;
  if (kind === "invoice" && j.inv) kind = invKind(j.inv);
  if (isQuo(kind) && !t) t = quoOf(j, kind)?.tier || "High";
  const data = build(j, kind, t);
  if (!data) return null;
  const s = store.get(), rec = s.jobs[jobId] || {}, ver = { ...(rec.ver || {}) };
  ver[kind] = (ver[kind] || 0) + 1;
  const one = { on: day(), ver: ver[kind], data }, copy = JSON.parse(JSON.stringify(isQuo(kind) ? joinPieces({ ...pieces(rec[kind]), [t]: one }) : one));
  store.set({ ...s, jobs: { ...s.jobs, [jobId]: { ...rec, title: jobTitle(j), place: j.place || "", ver, [kind]: copy } } });
  return copy;
}
export function stopCopy(jobId, kind, t) {
  const s = all(), rec = s.jobs[jobId];
  if (!isKind(kind) || !rec?.[kind]) return false;
  const next = { ...rec }, ps = isQuo(kind) && t ? pieces(rec[kind]) : {}; delete ps[t]; // the options left keep the copy they had
  const left = joinPieces(ps); if (left) next[kind] = left; else delete next[kind];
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
  const more = (Array.isArray(j?.more) ? j.more : []).map((q) => "quotation:" + q.id).concat([j?.inv, ...(Array.isArray(j?.invs) ? j.invs : [])].filter((v) => v?.id).map(invKind));
  for (const k of new Set([...KINDS, ...more, ...Object.keys(rec).filter((x) => MORE.test(x))])) {
    const c = rec[k], stateOf = (now, x) => (x ? { state: !now ? "gone" : same(x.data, now) ? "shared" : "changed", on: x.on, ver: x.ver, title: x.data.title || "", no: x.data.no || "" } : { state: now ? "off" : "none" });
    if (!isQuo(k)) { out[k] = stateOf(j && build(j, k), c); continue; }
    const ps = pieces(c), opts = Object.fromEntries(TIERS.map((t) => [t, stateOf(j && build(j, k, t), ps[t])]).filter(([, s]) => s.state !== "none")), l = Object.values(opts);
    out[k] = { ...(["changed", "gone", "shared", "off"].map((n) => l.find((s) => s.state === n)).find(Boolean) || { state: "none" }), opts };
  }
  return out;
}

/* ---------- what is sent to the client, with every total worked out here ---------- */
export function quotationView(c) {
  const { on, ver, data } = joinPieces(pieces(c));
  return { on, ver, ...data, opts: Object.fromEntries(Object.entries(data.opts).map(([t, o]) => [t, { ...o, total: calc(o).t }])) };
}
/** full: with items and PDF. Otherwise only the payment figures (the "Payment information" switch without "Invoice"). */
export function invoiceView(c, full) {
  const d = c.data, total = calc(d).t, due = r2(total - (d.less || 0)), got = r2(d.received), left = r2(Math.max(0, due - got));
  const money = { total, less: d.less || 0, due, paid: got, left, status: left <= 0.5 ? "Paid" : got > 0 ? "Part paid" : "To pay", next: d.next, pays: d.pays, plan: d.plan, bank: d.bank || "" };
  return { on: c.on, ver: c.ver, no: d.no, title: d.title, date: d.date, ...money, doc: full ? pick(d, [...DOC, "bank", "title", "sections"]) : null };
}
export const scheduleView = (c, inv) => ({ on: c.on, ver: c.ver, ...c.data, progress: overall(c.data), ...(inv ? { value: inv.due, pay: inv.plan.map((p) => p.share), rec: inv.plan.map((p) => p.got) } : {}) });
