// Minutes of meeting. The studio's routes are admin only (routes/meetings.js); clientComment is the client's (routes/client.js).
import { listMeetings, findMeeting, addMeeting, editMeeting, shareMeeting, removeMeeting, markRead, addComment, removeComment, findSharedMeeting, clientMeetings } from "../lib/meetings.js";
import { openToClients } from "../lib/clientAccess.js";

const wrap = (f) => async (req, res, next) => { try { await f(req, res); } catch (e) { next(e); } };
const notFound = (res) => res.status(404).json({ error: "This meeting was removed", code: "not_found" });
const one = (f) => wrap(async (req, res) => { const m = findMeeting(req.params.id); return m ? f(req, res, m) : notFound(res); });
const reply = (res, jobId, more, status = 200) => res.status(status).set("Cache-Control", "no-store").json({ meetings: listMeetings(jobId), ...more });

/** Shares or hides it, and says which clients can see it. */
async function setShown(m, on) { shareMeeting(m.id, on); return on ? (await openToClients(m.jobId, "meetings")).map((c) => c.name) : []; }

export const list = wrap(async (req, res) => reply(res, String(req.query.job || "")));
export const add = wrap(async (req, res) => { const m = addMeeting(req.user, req.body); reply(res, m.jobId, { id: m.id, clients: await setShown(m, req.body.show === true) }, 201); });
export const edit = one(async (req, res, m) => { editMeeting(m.id, req.body); reply(res, m.jobId, { id: m.id, clients: await setShown(m, req.body.show === true) }); });
export const remove = one(async (req, res, m) => { removeMeeting(m.id); reply(res, m.jobId); });
export const read = one(async (req, res, m) => { markRead(m.id); reply(res, m.jobId); });
export const comment = one(async (req, res, m) => { addComment(req.user, m, req.body); markRead(m.id); reply(res, m.jobId, {}, 201); });
export const uncomment = one(async (req, res, m) => { removeComment(m.id, req.params.cid); reply(res, m.jobId); });

/* A client may post 20 comments in 10 minutes. */
const recent = new Map();
function tooMany(uid) {
  const now = Date.now(), l = (recent.get(uid) || []).filter((t) => now - t < 600e3);
  if (l.length >= 20) return true;
  l.push(now); recent.set(uid, l);
  return false;
}
/** POST /api/client/meetings/:id/comments { text, to } */
export const clientComment = wrap(async (req, res) => {
  const m = findSharedMeeting(req.user, req.params.id);
  if (!m) return notFound(res);
  if (tooMany(req.user.id)) return res.status(429).json({ error: "Please wait a few minutes before you comment again", code: "slow_down" });
  addComment(req.user, m, req.body);
  res.status(201).json({ meetings: clientMeetings(m.jobId, req.user.id) });
});
