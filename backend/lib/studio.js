// The studio's business data (same shape as the browser's old "ls3" + "ls-decks"), now kept on the server.
//
// Writes:
//  - The admin app saves the whole document (PUT) with the revision it started from.
//  - Team members make small changes (tick their task, add a site diary note). Each one is recorded as an op.
//  - If the admin saves on top of an older revision and only team ops happened since, those ops are replayed
//    onto the admin's document, so nobody's change is lost. Anything else is a conflict (409).
import crypto from "node:crypto";
import { jsonFile } from "./jsonFile.js";
import { STAGES, r2, calc, totals, paid, pct, overall, jobSplit, splitNames, splitOf } from "./quoteMath.js";

const store = jsonFile("studio.json", () => ({ rev: 0, data: null, ops: [] }));
const KEEP_OPS = 500;

export const getState = () => store.get();
export const newId = (p) => p + crypto.randomBytes(6).toString("base64url");

function fail(message, status = 400, code = "bad_request") { const e = new Error(message); e.status = status; e.code = code; return e; }

/** Applies one team op to a studio document. Shared logic with frontend/src/store/sync.js. */
export function applyOp(data, op) {
  const j = data?.jobs?.find((x) => x && x.id === op.job);
  if (!j) return;
  if (op.kind === "task") {
    const t = j.todo?.[op.k];
    if (t && t.t === op.t) t.done = !!op.done;
  } else if (op.kind === "log") {
    j.log ||= [];
    if (!j.log.some((l) => l.id === op.entry.id)) j.log.unshift({ ...op.entry });
  }
}

function validDoc(d) {
  return d && typeof d === "object" && !Array.isArray(d) &&
    ["jobs", "bills", "vendors", "team", "decks"].every((k) => Array.isArray(d[k])) &&
    d.lib && typeof d.lib === "object" &&
    (d.clients == null || (Array.isArray(d.clients) && d.clients.length <= 2000)) &&
    d.jobs.every((j) => j && typeof j === "object" && typeof j.id === "string" && j.id.length <= 40);
}

/** Why a studio document is refused, or "" when it is fine. */
function docProblem(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return "no data";
  const notList = ["jobs", "bills", "vendors", "team", "decks"].filter((k) => !Array.isArray(d[k]));
  if (notList.length) return notList.join(", ") + " missing";
  const bad = d.jobs.findIndex((j) => !(j && typeof j === "object" && typeof j.id === "string" && j.id.length <= 40));
  if (bad >= 0) return `project ${bad + 1} has no id`;
  if (!validDoc(d)) return "the data is not in the expected shape";
  return "";
}

export function replaceDoc(baseRev, data) {
  const why = docProblem(data);
  if (why) throw fail("Studio data refused: " + why);
  if (new Set(data.jobs.map((j) => j.id)).size !== data.jobs.length) throw fail("Two projects share an id");
  const s = store.get();
  let merged = [];
  if (baseRev !== s.rev) {
    const missed = s.ops.filter((o) => o.rev > baseRev);
    const complete = baseRev < s.rev && missed.length === s.rev - baseRev;
    if (!complete || missed.some((o) => o.kind === "replace")) throw fail("The studio data was changed on another device. Reload to get the latest.", 409, "conflict");
    missed.forEach((o) => applyOp(data, o));
    merged = missed;
  }
  const rev = s.rev + 1;
  store.set({ rev, data, ops: [...s.ops, { rev, kind: "replace" }].slice(-KEEP_OPS) });
  return { rev, merged };
}

function pushOp(op) {
  const s = store.get(), rev = s.rev + 1;
  applyOp(s.data, op);
  store.set({ rev, data: s.data, ops: [...s.ops, { ...op, rev }].slice(-KEEP_OPS) });
  return rev;
}

export function changesSince(since) {
  const s = store.get(), missed = s.ops.filter((o) => o.rev > since);
  const reload = since > s.rev || missed.length !== s.rev - since || missed.some((o) => o.kind === "replace");
  return { rev: s.rev, reload, ops: reload ? [] : missed };
}

/* ---------- team: only projects they are on, only what they need ---------- */
const memberOf = (u) => u.member || u.name;
export const teamCanSee = (u, j) => (j.crew || []).includes(u.id) || (j.todo || []).some((t) => t.who === memberOf(u));
const short = (s) => String(s || "").replace("Sample: ", "");

export function teamView(u) {
  const data = store.get().data;
  const me = memberOf(u);
  const jobs = (data?.jobs || []).filter((j) => teamCanSee(u, j)).map((j) => ({
    id: j.id,
    title: j.q?.title || j.title || j.place || "Project",
    place: j.place || "",
    client: short(j.name),
    stage: j.stage, stageName: STAGES[j.stage] || "",
    progress: pct(j),
    tasks: (j.todo || []).map((t, k) => ({ k, t: t.t, who: short(t.who), due: t.due || "", done: !!t.done, mine: t.who === me })),
    diary: (j.log || []).filter((l) => l.site).map((l) => ({ id: l.id, t: l.t, d: l.d, by: l.by || "" })),
    schedule: j.sch ? { start: j.sch.start, end: j.sch.end, progress: overall(j.sch), works: (j.sch.tasks || []).map((t) => ({ name: t.name, from: t.from, to: t.to, done: t.done })) } : null,
  }));
  return { rev: store.get().rev, member: short(me), jobs };
}

function teamJob(u, jobId) {
  const j = store.get().data?.jobs?.find((x) => x.id === jobId);
  if (!j || !teamCanSee(u, j)) throw fail("Not found", 404, "not_found"); // same answer whether it exists or not
  return j;
}

export function teamSetTask(u, jobId, k, done) {
  const j = teamJob(u, jobId), t = j.todo?.[k];
  if (!t) throw fail("Not found", 404, "not_found");
  if (t.who !== memberOf(u)) throw fail("You can only update tasks assigned to you", 403, "forbidden");
  return pushOp({ kind: "task", job: j.id, k, t: t.t, done: !!done });
}

export function teamAddDiary(u, jobId, text) {
  const j = teamJob(u, jobId);
  const t = String(text || "").trim();
  if (!t || t.length > 1000) throw fail("Write a short update (up to 1000 characters)");
  const entry = { id: newId("l_"), t, d: new Date().toLocaleDateString("en-CA"), site: true, client: false, by: short(memberOf(u)) };
  return pushOp({ kind: "log", job: j.id, entry });
}

/* ---------- client: only projects shared with them, only the categories turned on ----------
 * Each block is added only when its visibility switch is on for this client and project.
 * Anything not switched on is never sent, so hiding is decided here and not in the browser. */
const DOC_FIELDS = ["no", "opt", "date", "expiry", "state", "client", "addr", "gstin", "subject", "discType", "disc", "fee", "notes", "terms", "bank", "split", "noTax", "hideGstin", "showHsn"];
function cleanDoc(q) {
  const out = {};
  for (const k of DOC_FIELDS) if (q[k] != null) out[k] = q[k];
  out.sections = (q.sections || []).map((s) => ({ name: s.name, items: (s.items || []).map(({ title, desc, unit, qty, rate, gst, hsn }) => ({ title, desc: desc || "", unit, qty, rate, gst, hsn: hsn || "" })) }));
  return out;
}
const fileInfo = (s) => ({ id: s.id, title: s.title, mime: s.mime || "application/pdf", size: s.size, createdAt: s.createdAt });

/** What the browser needs to draw the same schedule chart as the studio (frontend/src/lib/schedule.js, drawSch).
 *  Amounts are included only when the client may see payments. */
function chartOf(j, money) {
  const s = j.sch, pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] != null).map((k) => [k, o[k]]));
  const opt = s.opt || (["High", "Mid", "Low"].includes(j.q?.opt) ? j.q.opt : "");
  const out = { name: j.name, place: j.place || "", schLabel: opt, noMoney: !money, sch: { ...pick(s, ["start", "end", "ph", "p2", "p3", "mode", "own"]), tasks: (s.tasks || []).map((t) => pick(t, ["name", "from", "to", "done", "ic"])) } };
  if (!money) return out;
  // Same rule as schQuote() in the studio: the invoice, or the quotation of the schedule's option.
  const doc = j.inv || (opt && [j.q, ...(j.alts || [])].find((q) => q && q.opt === opt)) || (opt && j.q?.opt ? null : j.q) || null;
  out.sch.value = s.value != null ? s.value : doc ? calc(doc).t : 0;
  out.sch.pay = Array.isArray(s.pay) ? s.pay : splitOf(doc);
  return { ...out, stage: j.stage, got: r2(paid(j)), pay: (Array.isArray(j.pay) ? j.pay : []).map((p) => pick(p, ["amount", "towards", "ph"])) };
}

/** docsFor(jobId): PDF documents the admin has shown to this client on that project, already filtered by its switches (lib/documents.js). */
export function clientView(u, shares, announcements, docsFor = () => []) {
  const ids = new Set(u.jobIds || []);
  const jobs = (store.get().data?.jobs || []).filter((j) => ids.has(j.id)).map((j) => {
    const on = (u.share && u.share[j.id]) || {};
    const out = { id: j.id, title: j.q?.title || j.title || j.place || "Your project", place: j.place || "", visible: Object.keys(on).filter((k) => on[k]) };
    if (on.progress) Object.assign(out, { stage: j.stage, stageName: STAGES[j.stage] || "", progress: j.sch ? overall(j.sch) : pct(j) });
    if (on.schedule && j.sch) out.schedule = { start: j.sch.start, end: j.sch.end, works: (j.sch.tasks || []).map((t) => ({ name: t.name, from: t.from, to: t.to, done: t.done })), chart: chartOf(j, !!on.payments && j.stage >= 4) };
    if (on.tasks) out.tasks = (j.todo || []).map((t) => ({ t: t.t, due: t.due || "", done: !!t.done }));
    // Every quotation of the project the studio shows (not only the main one), each with its High / Mid / Low option.
    // Bank details only travel with invoices/payments.
    if (on.quotation) out.quotations = [j.q, ...(j.alts || [])].filter((q) => q && q.shown !== false).map((q, k) => ({ id: q.id || "q" + k, title: q.title || "", doc: { ...cleanDoc(q), bank: undefined }, totals: calc(q) }));
    if (on.invoice && j.inv) out.invoice = { doc: cleanDoc(j.inv), totals: calc(j.inv), received: r2(paid(j)) };
    if (on.payments && j.stage >= 4) {
      const T = totals(j), got = r2(paid(j)), SPLIT = jobSplit(j);
      out.payments = {
        total: T.t, received: got, balance: Math.max(0, r2(T.t - got)), bank: j.inv?.bank || "", invoiceNo: j.inv?.no || "",
        history: (Array.isArray(j.pay) ? j.pay : []).filter((p) => +p.amount).map((p) => ({ no: p.no || "", date: p.date || "", amount: +p.amount, mode: p.mode || "", towards: p.towards || "" })),
        milestones: (() => { let cum = 0, due = false; return splitNames(SPLIT.length).map((name, k) => { cum += SPLIT[k]; const done = j.stage >= 7 || got >= (T.t * cum) / 100 - 0.5, status = done ? "received" : due ? "later" : ((due = true), "due"); const amount = r2((T.t * SPLIT[k]) / 100); return { name, pct: SPLIT[k], amount, status, ...(status === "due" ? { got: Math.max(0, r2(got - (T.t * (cum - SPLIT[k])) / 100)) } : {}) }; }); })(),
      };
    }
    if (on.updates) out.updates = (j.log || []).filter((l) => l.client).map((l) => ({ id: l.id, t: l.t, d: l.d }));
    const docs = docsFor(j.id);
    if (on.designs || docs.length) out.files = [...(on.designs ? shares.filter((s) => s.jobId === j.id).map(fileInfo) : []), ...docs];
    return out;
  });
  const updatesOn = new Set(jobs.filter((j) => j.updates).map((j) => j.id));
  const news = announcements
    .filter((a) => !a.jobId || updatesOn.has(a.jobId)) // a project's announcements follow its "Updates" switch
    .map((a) => ({ id: a.id, jobId: a.jobId, title: a.title, text: a.text, createdAt: a.createdAt }));
  return { name: u.name, email: u.email, profile: clientProfile(u), jobs, announcements: news };
}

/** The client profile the admin made for this login (People › Clients), matched by the login's email only.
 *  Internal notes never leave the server. */
const PROFILE_FIELDS = ["name", "logo", "contact", "phone", "email", "address", "city", "gstin", "website", "instagram"];
export function clientProfile(u) {
  const mail = String(u.email || "").trim().toLowerCase();
  const list = store.get().data?.clients || [];
  const c = list.find((x) => x && String(x.login || "").trim().toLowerCase() === mail) || list.find((x) => x && !x.login && String(x.email || "").trim().toLowerCase() === mail);
  if (!c) return null;
  const out = {};
  for (const k of PROFILE_FIELDS) if (typeof c[k] === "string" && c[k]) out[k] = k === "logo" && !/^data:image\/(png|jpeg|webp);base64,/.test(c[k]) ? undefined : c[k];
  return out;
}

/** May this client open this shared file? Project shared with them and "Designs and files" on. */
export const clientMayOpen = (u, s) => !!s && (u.jobIds || []).includes(s.jobId) && u.share?.[s.jobId]?.designs === true;

export const jobExists = (id) => !!store.get().data?.jobs?.some((j) => j.id === id);
