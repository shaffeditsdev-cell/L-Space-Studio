// Daily work: photos and videos that everyone at LSPACE uploads from site, kept by client and date.
//
// The list is one JSON document (daily.json); the files go in the private "daily" bucket.
// A file arrives in pieces, so a phone on a weak signal carries on where it stopped and a long video is never
// held in memory: begin -> pieces, each added to a file on disk -> finish, which stores it and lists it.
// A client sees only the ones an admin shared (d.shared, the time it was shared), with their "photos" switch on.
// Admins see everything. Team logins see what they uploaded and everything on the projects they are on.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { jsonFile, DATA_DIR } from "./jsonFile.js";
import { blobPut, blobGet, blobPutFile, blobStream, blobPurge } from "./storage.js";
import { getState, newId, teamCanSee } from "./studio.js";

const store = jsonFile("daily.json", () => ({ items: [] }));
const PARTS = path.join(DATA_DIR, "daily-parts");
const MB = 1024 * 1024;
export const MAX_PHOTO = 25 * MB, MAX_VIDEO = 300 * MB, MAX_PIECE = 5 * MB, MAX_THUMB = MB;
const MAX_OPEN = 5, MAX_WAITING = 3000 * MB, KEEP = 6 * 60 * 60e3; // open uploads per person, all unfinished uploads together, how long one may wait

const fail = (message, status = 400, code = "bad_request") => Object.assign(new Error(message), { status, code });
const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
const short = (s) => String(s || "").replace("Sample: ", "");
const key = (s) => short(s).trim().toLowerCase();

/** What the file really is, from its first bytes. "" when it is not a photo or video we keep. */
export function typeOf(b) {
  const at = (n, s) => b.subarray(n, n + s.length).toString("latin1") === s;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return "video/webm";
  if (at(4, "ftyp")) {
    const brand = b.subarray(8, 12).toString("latin1");
    if (/^(hei|hev|mif|msf|avi)/.test(brand)) return ""; // a still picture in a video container
    return brand === "qt  " ? "video/quicktime" : brand.startsWith("3g") ? "video/3gpp" : "video/mp4";
  }
  return ["moov", "mdat", "wide"].some((s) => at(4, s)) ? "video/quicktime" : "";
}
const EXT = { "image/jpeg": "jpg", "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm", "video/3gpp": "3gp" };
const fileName = (d) => d.id + "." + EXT[d.mime];
const thumbName = (d) => d.id + "-t.jpg";

/* ---------- clients and projects ---------- */
/** Only what the page needs to name a project: never money, phone numbers or addresses. */
function labelOf(j) {
  const data = getState().data, c = (data?.clients || []).find((x) => x.id === j.clientId) || (data?.clients || []).find((x) => key(x.name) === key(j.name));
  return { cid: c?.id || "n:" + key(j.name), client: short(c?.name || j.name) || "Client", project: short(j.title || j.q?.title || j.place || j.name) || "Project" };
}
const jobById = (id) => (getState().data?.jobs || []).find((j) => j.id === id);
const isProject = (j) => !j.lost && !j.closed && (j.stage >= 4 || !!(j.proj || j.clientId || j.q)); // as in frontend/src/lib/core.js, still running
export const openJobs = () => (getState().data?.jobs || []).filter(isProject).map((j) => { const l = labelOf(j); return { id: j.id, ...l }; })
  .sort((a, b) => a.client.localeCompare(b.client, "en", { sensitivity: "base" }) || a.project.localeCompare(b.project));

/* ---------- who sees what ---------- */
export const maySee = (u, d) => { if (u.role === "admin" || d.uid === u.id) return true; const j = u.role === "team" && jobById(d.jobId); return !!j && teamCanSee(u, j); };
export const mayDelete = (u, d) => u.role === "admin" || d.uid === u.id;
/** The record, or null when it is not there or not theirs to see (the two are never told apart). */
export const findDaily = (u, id) => { const d = store.get().items.find((x) => x.id === id); return d && maySee(u, d) ? d : null; };

export function listDaily(u) {
  const items = store.get().items.filter((d) => maySee(u, d)).map((d) => {
    const j = jobById(d.jobId), l = j ? labelOf(j) : { cid: d.cid, client: d.client, project: d.project }; // a removed project keeps the name it had
    return { id: d.id, kind: d.kind, date: d.date, note: d.note, by: d.by, size: d.size, secs: d.secs, thumb: d.thumb, at: d.at, mine: d.uid === u.id, del: mayDelete(u, d), shared: d.shared || "", job: j ? j.id : "", ...l };
  });
  return { jobs: openJobs(), items, ...(u.role === "admin" ? { share: true, used: store.get().items.reduce((a, d) => a + d.size, 0) } : {}) };
}

/* ---------- shared with the client ---------- */
/** on: the project's clients may see it. Sharing again keeps the first date. */
export function setShared(d, on) {
  if (on && !jobById(d.jobId)) throw fail("This project was removed, so there is no client to share it with.");
  store.set({ items: store.get().items.map((x) => { if (x.id !== d.id) return x; const { shared, ...rest } = x; return on ? { ...rest, shared: shared || new Date().toISOString() } : rest; }) });
}
/** What the client is told about each shared photo and video of a project, newest first. Never who uploaded it. */
export const clientDaily = (jobId) => store.get().items.filter((d) => d.shared && d.jobId === jobId).sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at))
  .map((d) => ({ id: d.id, kind: d.kind, date: d.date, note: d.note, secs: d.secs, thumb: d.thumb, on: d.shared }));
/** The record, or null when it was not shared with this client. */
export const findShared = (u, id) => store.get().items.find((d) => d.id === id && d.shared && (u.jobIds || []).includes(d.jobId) && u.share?.[d.jobId]?.photos === true && !!jobById(d.jobId)) || null;

/* ---------- uploading ---------- */
const open = new Map(); // id -> { uid, at, size, ... }
const partOf = (id) => path.join(PARTS, id + ".part");
const drop = (id) => { open.delete(id); return fs.promises.rm(partOf(id), { force: true }).catch(() => {}); };
let ready = false;
function prepare() {
  if (!ready) { fs.mkdirSync(PARTS, { recursive: true }); for (const f of fs.readdirSync(PARTS)) if (f.endsWith(".part")) fs.rmSync(path.join(PARTS, f), { force: true }); ready = true; } // pieces from before a restart can never be finished
  for (const [id, p] of open) if (Date.now() - p.t > KEEP && !p.busy) drop(id);
}

const okDay = (v) => /^20\d\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v && Date.parse(v) <= Date.now() + 36 * 60 * 60e3;

export function beginUpload(u, { job, date, kind, size, note, secs }) {
  prepare();
  const j = typeof job === "string" && jobById(job);
  if (!j || !isProject(j)) throw fail("That project is not open any more. Refresh and pick it again.");
  if (typeof date !== "string" || !okDay(date)) throw fail("Choose the day of the work. It cannot be in the future.");
  if (kind !== "photo" && kind !== "video") throw fail("Send a photo or a video");
  if (!Number.isInteger(size) || size < 16) throw fail("That file is empty");
  const max = kind === "photo" ? MAX_PHOTO : MAX_VIDEO;
  if (size > max) throw fail(`${kind === "photo" ? "Photos" : "Videos"} can be up to ${max / MB} MB`, 413, "too_large");
  const all = [...open.values()].filter((p) => !p.done);
  if (all.filter((p) => p.uid === u.id).length >= MAX_OPEN) { const old = [...open].filter(([, p]) => p.uid === u.id && !p.done && !p.busy).sort((a, b) => a[1].t - b[1].t)[0]; if (old) drop(old[0]); }
  if (all.reduce((a, p) => a + p.size, 0) + size > MAX_WAITING) throw fail("Many uploads are running right now. Try again in a few minutes.", 503, "busy");
  const id = newId("up_");
  open.set(id, { uid: u.id, jobId: j.id, date, kind, size, note: clean(note, 300), secs: Math.min(36000, Math.max(0, Math.round(+secs || 0))), at: 0, t: Date.now(), busy: false });
  return { id, at: 0 };
}

function mine(u, id) {
  const p = open.get(id);
  if (!p || p.uid !== u.id) throw fail("This upload stopped. Start it again.", 404, "gone");
  return p;
}

/** Adds one piece. `at` is where it belongs: a piece that already arrived is not added twice, the reply says where to go on. */
export async function addPiece(u, id, at, bytes) {
  const p = mine(u, id);
  if (p.busy) throw fail("The last piece is still being saved", 503, "busy");
  if (p.done || at !== p.at) return { at: p.done ? p.size : p.at };
  if (!Buffer.isBuffer(bytes) || !bytes.length || p.at + bytes.length > p.size) throw fail("That piece does not fit the file");
  if (p.at === 0) {
    const mime = typeOf(bytes);
    if (!mime || mime.startsWith("image/") !== (p.kind === "photo")) { drop(id); throw fail(p.kind === "photo" ? "That file is not a photo" : "That video type is not supported. Use MP4, MOV or WebM.", 415, "bad_type"); }
    p.mime = mime;
  }
  p.busy = true; p.t = Date.now();
  try {
    const f = await fs.promises.open(partOf(id), p.at ? "r+" : "w", 0o600);
    try { let done = 0; while (done < bytes.length) done += (await f.write(bytes, done, bytes.length - done, p.at + done)).bytesWritten; } finally { await f.close(); }
    p.at += bytes.length;
  } finally { p.busy = false; }
  return { at: p.at };
}

export async function finishUpload(u, id, thumb) {
  const p = mine(u, id);
  if (p.done) return p.done; // the first answer got lost on the way
  if (p.busy) throw fail("Still saving", 503, "busy");
  if (p.at !== p.size) throw fail("Part of the file is missing", 409, "incomplete");
  const j = jobById(p.jobId);
  if (!j) { drop(id); throw fail("That project was removed"); }
  p.busy = true;
  try {
    const d = { id: newId("dw_"), jobId: j.id, ...labelOf(j), date: p.date, kind: p.kind, mime: p.mime, size: p.size, note: p.note, secs: p.secs, uid: u.id, by: u.name, thumb: false, at: new Date().toISOString() };
    if (Buffer.isBuffer(thumb) && thumb.length && thumb.length <= MAX_THUMB && typeOf(thumb) === "image/jpeg") { await blobPut("daily", thumbName(d), thumb, "image/jpeg"); d.thumb = true; }
    await blobPutFile("daily", fileName(d), partOf(id), p.mime, p.size); // store the file first, then list it
    store.set({ items: [...store.get().items, d] });
    p.done = { id: d.id }; p.t = Date.now();
    fs.promises.rm(partOf(id), { force: true }).catch(() => {});
    return p.done;
  } finally { p.busy = false; }
}
export async function cancelUpload(u, id) { const p = mine(u, id); if (!p.busy && !p.done) await drop(id); }

/* ---------- files ---------- */
export const readThumb = (d) => (d.thumb ? blobGet("daily", thumbName(d)) : null);
export const streamDaily = (d, range) => blobStream("daily", fileName(d), range);
export const downloadName = (d) => `${d.client} ${d.date} ${d.kind} ${crypto.createHash("sha1").update(d.id).digest("hex").slice(0, 4)}.${EXT[d.mime]}`.replace(/[^\w .()-]/g, "").trim();

/** Deletes the files first, then the record, so one that fails stays on the page and can be tried again. true: its space is free. */
export async function removeDaily(d) {
  const freed = await blobPurge("daily", fileName(d));
  if (d.thumb) await blobPurge("daily", thumbName(d));
  store.set({ items: store.get().items.filter((x) => x.id !== d.id) });
  return freed;
}

export const CLEAR_MONTHS = [1, 3, 6, 12];
/** Deletes everything uploaded more than this many months (of 30 days) ago. The day of upload counts, not the date of the work. */
export async function clearOld(months) {
  if (!CLEAR_MONTHS.includes(months)) throw fail("Choose how old the files must be");
  const cut = new Date(Date.now() - months * 30 * 864e5).toISOString(), old = store.get().items.filter((d) => d.at < cut);
  let n = 0, freed = true, failed = 0;
  const next = async () => { for (let d; (d = old.pop());) { try { freed = (await removeDaily(d)) && freed; n++; } catch (e) { failed++; console.error("Could not delete", d.id, e.message); } } };
  await Promise.all([next(), next(), next(), next()]);
  return { n, freed, failed };
}
