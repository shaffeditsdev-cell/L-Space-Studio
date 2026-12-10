// The studio's business data (same shape as the browser's old "ls3" + "ls-decks"), now kept on the server.
//
// Writes:
//  - The admin app saves the whole document (PUT) with the revision it started from.
//  - Team members make small changes (tick their task, add a site diary note). Each one is recorded as an op.
//  - If the admin saves on top of an older revision and only team ops happened since, those ops are replayed
//    onto the admin's document, so nobody's change is lost. Anything else is a conflict (409).
import crypto from "node:crypto";
import { jsonFile } from "./jsonFile.js";
import { STAGES, SPLIT, r2, calc, totals, paid, pct, overall } from "./quoteMath.js";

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
    d.jobs.every((j) => j && typeof j === "object" && typeof j.id === "string" && j.id.length <= 40);
}

export function replaceDoc(baseRev, data) {
  if (!validDoc(data)) throw fail("Studio data is not in the expected shape");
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
    title: j.q?.title || j.place || "Project",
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

/* ---------- client: only their own projects, only client-facing fields ---------- */
const DOC_FIELDS = ["no", "rev", "date", "expiry", "state", "client", "addr", "gstin", "subject", "discType", "disc", "notes", "terms", "bank"];
function invoiceDoc(inv) {
  const out = {};
  for (const k of DOC_FIELDS) if (inv[k] != null) out[k] = inv[k];
  out.sections = (inv.sections || []).map((s) => ({ name: s.name, items: (s.items || []).map(({ title, desc, unit, qty, rate, gst, hsn }) => ({ title, desc: desc || "", unit, qty, rate, gst, hsn: hsn || "" })) }));
  return out;
}

export function clientView(u, shares) {
  const ids = new Set(u.jobIds || []);
  const jobs = (store.get().data?.jobs || []).filter((j) => ids.has(j.id)).map((j) => {
    const T = totals(j), approved = j.stage >= 4, got = approved ? r2(paid(j)) : 0;
    return {
      id: j.id,
      title: j.q?.title || j.place || "Your project",
      place: j.place || "",
      stage: j.stage, stageName: STAGES[j.stage] || "",
      progress: j.sch ? overall(j.sch) : pct(j),
      total: approved ? T.t : null,
      received: got,
      balance: approved ? Math.max(0, r2(T.t - got)) : null,
      payments: approved ? ["Advance", "Running", "Final"].map((name, k) => ({ name, pct: SPLIT[k], amount: r2((T.t * SPLIT[k]) / 100), status: j.stage >= 5 + k ? "received" : j.stage == 4 + k ? "due" : "later" })) : [],
      invoice: j.inv ? { doc: invoiceDoc(j.inv), totals: calc(j.inv), received: got } : null,
      updates: (j.log || []).filter((l) => l.client).map((l) => ({ id: l.id, t: l.t, d: l.d })),
      schedule: j.sch ? { start: j.sch.start, end: j.sch.end, works: (j.sch.tasks || []).map((t) => ({ name: t.name, from: t.from, to: t.to, done: t.done })) } : null,
      designs: shares.filter((s) => s.jobId === j.id).map((s) => ({ id: s.id, title: s.title, size: s.size, createdAt: s.createdAt })),
    };
  });
  return { name: u.name, jobs };
}

export const jobExists = (id) => !!store.get().data?.jobs?.some((j) => j.id === id);
