// The studio's business data (same shape as the browser's old "ls3" + "ls-decks"), now kept on the server.
//
// Writes:
//  - The admin app saves the whole document (PUT) with the revision it started from.
//  - Team members make small changes (tick their task, add a site diary note). Each one is recorded as an op.
//  - If the admin saves on top of an older revision and only team ops happened since, those ops are replayed
//    onto the admin's document, so nobody's change is lost. Anything else is a conflict (409).
import crypto from "node:crypto";
import { jsonFile } from "./jsonFile.js";
import { STAGES, pct, overall } from "./quoteMath.js";
import { upgradeDoc } from "./upgrade.js";

const store = jsonFile("studio.json", () => ({ rev: 0, data: null, ops: [] }));
const KEEP_OPS = 500;

/** The saved state. Projects written by an older version are brought to the present shape first (lib/upgrade.js). */
export const getState = () => { const s = store.get(); if (s.data) upgradeDoc(s.data); return s; };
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
    (d.office == null || (typeof d.office === "object" && ["rec", "costs", "hist"].every((k) => d.office[k] == null || (Array.isArray(d.office[k]) && d.office[k].length <= 5000)))) &&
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
  upgradeDoc(data);
  const s = store.get();
  if (data.office == null && s.data?.office) data.office = s.data.office; // saved from an older open copy of the app: keep the office record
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
  const s = getState(), rev = s.rev + 1;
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
export const teamCanSee = (u, j) => (j.crew || []).includes(u.id) || (j.todo || []).some((t) => t.who === memberOf(u)) || (j.sch?.tasks || []).some((t) => t.who === memberOf(u));
const short = (s) => String(s || "").replace("Sample: ", "");

export function teamView(u) {
  const data = getState().data;
  const me = memberOf(u);
  const jobs = (data?.jobs || []).filter((j) => teamCanSee(u, j)).map((j) => ({
    id: j.id,
    title: j.title || j.q?.title || j.place || "Project",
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
  const j = getState().data?.jobs?.find((x) => x.id === jobId);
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

/* ---------- client: what they see is built in lib/clientView.js from the fixed copies in lib/copies.js ---------- */
/** The client profile the admin made for this login (Clients), matched by the login's email only.
 *  Internal notes never leave the server. */
const PROFILE_FIELDS = ["name", "logo", "contact", "phone", "email", "address", "city", "gstin", "website", "instagram"];
export function clientProfile(u) {
  const mail = String(u.email || "").trim().toLowerCase();
  const list = store.get().data?.clients || [];
  const c = list.find((x) => x && String(x.login || "").trim().toLowerCase() === mail) || list.find((x) => x && !x.login && String(x.email || "").trim().toLowerCase() === mail)
    || list.find((x) => x && Array.isArray(x.people) && x.people.some((p) => p && String(p.email || "").trim().toLowerCase() === mail));
  if (!c) return null;
  const out = {};
  for (const k of PROFILE_FIELDS) if (typeof c[k] === "string" && c[k]) out[k] = k === "logo" && !/^data:image\/(png|jpeg|webp);base64,/.test(c[k]) ? undefined : c[k];
  return out;
}

/** May this client open this shared file? Project shared with them and "Designs and files" on. */
export const clientMayOpen = (u, s) => !!s && (u.jobIds || []).includes(s.jobId) && u.share?.[s.jobId]?.designs === true;

export const jobExists = (id) => !!getState().data?.jobs?.some((j) => j.id === id);
