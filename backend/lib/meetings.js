// Minutes of meeting: written by the studio inside a project, and shown to that project's client when an admin says so.
// Both sides can comment and reply. Kept in its own document (meetings.json), never in the studio data: a client's
// comment must not clash with what an admin is saving there.
//
// A client sees a meeting only when it is shared (m.shared, the time it was), the project is linked to their login and
// their "meetings" switch is on. m.ver goes up when the studio changes or adds something, so the client's page can tag it.
import { jsonFile } from "./jsonFile.js";
import { getState, newId } from "./studio.js";

const store = jsonFile("meetings.json", () => ({ items: [] }));
const MAX_TEXT = 20000, MAX_COMMENT = 2000, MAX_COMMENTS = 500;

const fail = (message, status = 400, code = "bad_request") => Object.assign(new Error(message), { status, code });
const line = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
const text = (v, max) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, max);
export const okDay = (v) => typeof v === "string" && /^20\d\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
export const okTime = (v) => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const jobById = (id) => (getState().data?.jobs || []).find((j) => j.id === id);
const byDate = (a, b) => b.date.localeCompare(a.date) || (b.time || "").localeCompare(a.time || "") || b.at.localeCompare(a.at);

export const findMeeting = (id) => store.get().items.find((m) => m.id === id) || null;
/** Replaces one meeting with what f makes of it. */
const change = (id, f) => { let out; store.set({ items: store.get().items.map((m) => (m.id === id ? (out = f(m)) : m)) }); return out; };

function fields(b) {
  const f = { title: line(b?.title, 120), date: b?.date, time: b?.time || "", who: line(b?.who, 300), text: text(b?.text, MAX_TEXT) };
  if (!f.title) throw fail("Give the meeting a name");
  if (!okDay(f.date)) throw fail("Choose the date of the meeting");
  if (f.time && !okTime(f.time)) throw fail("Enter the time again");
  if (!f.text) throw fail("Write the minutes first");
  return f;
}

/* ---------- studio ---------- */
const newFrom = (m) => m.comments.filter((c) => c.client && c.at > (m.read || "")).length;
export const listMeetings = (jobId) => store.get().items.filter((m) => m.jobId === jobId).sort(byDate).map(({ read, ...m }) => ({ ...m, fresh: newFrom({ read, ...m }) }));
/** Meetings with client comments nobody at the studio has opened yet. */
export const waiting = () => store.get().items.map((m) => ({ id: m.id, jobId: m.jobId, title: m.title, n: newFrom(m) })).filter((m) => m.n && jobById(m.jobId));

export function addMeeting(u, b) {
  if (typeof b?.job !== "string" || !jobById(b.job)) throw fail("This project is not saved yet. Try again.", 404, "not_found");
  const m = { id: newId("mm_"), jobId: b.job, ...fields(b), by: u.name, at: new Date().toISOString(), shared: "", ver: 1, comments: [] };
  store.set({ items: [...store.get().items, m] });
  return m;
}
export const editMeeting = (id, b) => { const f = fields(b); return change(id, (m) => ({ ...m, ...f, ver: m.ver + (["title", "date", "time", "who", "text"].some((k) => m[k] !== f[k]) ? 1 : 0) })); };
export const shareMeeting = (id, on) => change(id, (m) => ({ ...m, shared: on ? m.shared || new Date().toISOString() : "" }));
export const removeMeeting = (id) => store.set({ items: store.get().items.filter((m) => m.id !== id) });
export const markRead = (id) => { const m = findMeeting(id); if (m && newFrom(m)) change(id, (x) => ({ ...x, read: new Date().toISOString() })); };
export const removeComment = (id, cid) => change(id, (m) => ({ ...m, comments: m.comments.filter((c) => c.id !== cid && c.to !== cid) }));

/* ---------- comments, from either side ---------- */
export function addComment(u, m, b) {
  const t = text(b?.text, MAX_COMMENT + 1), client = u.role === "client", to = b?.to ? m.comments.find((c) => c.id === b.to) : null;
  if (!t) throw fail("Write a comment first");
  if (t.length > MAX_COMMENT) throw fail(`A comment can be up to ${MAX_COMMENT} letters`);
  if (b?.to && !to) throw fail("That comment was removed", 404, "not_found");
  if (m.comments.length >= MAX_COMMENTS) throw fail("This meeting has too many comments");
  const c = { id: newId("mc_"), uid: u.id, by: u.name, client, at: new Date().toISOString(), text: t, ...(to ? { to: to.to || to.id } : {}) }; // replies are one level deep
  change(m.id, (x) => ({ ...x, comments: [...x.comments, c], ver: x.ver + (client ? 0 : 1) }));
  return c;
}

/* ---------- client ---------- */
/** What the client is told about each shared meeting of a project. Studio people show as LSPACE. */
export const clientMeetings = (jobId, uid) => store.get().items.filter((m) => m.shared && m.jobId === jobId).sort(byDate)
  .map((m) => ({ id: m.id, title: m.title, date: m.date, time: m.time, who: m.who, text: m.text, on: m.shared.slice(0, 10), ver: m.ver,
    comments: m.comments.map((c) => ({ id: c.id, to: c.to, at: c.at, text: c.text, client: c.client, by: c.client ? c.by : "LSPACE", mine: c.uid === uid })) }));
/** The meeting, or null when it was not shared with this client. */
export const findSharedMeeting = (u, id) => { const m = findMeeting(id); return m && m.shared && (u.jobIds || []).includes(m.jobId) && u.share?.[m.jobId]?.meetings === true && jobById(m.jobId) ? m : null; };
