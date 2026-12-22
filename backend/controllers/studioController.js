// Admin: the full studio document. Team: their own slice and two small actions.
import { getState, replaceDoc, changesSince, teamView, teamSetTask, teamAddDiary } from "../lib/studio.js";

const int = (v) => (Number.isInteger(+v) && +v >= 0 ? +v : null);

/* ---------- admin ---------- */
export function getDoc(req, res) {
  const s = getState();
  res.set("Cache-Control", "no-store").json({ rev: s.rev, data: s.data });
}

export function putDoc(req, res, next) {
  try {
    const baseRev = int(req.body?.baseRev);
    if (baseRev == null) return res.status(400).json({ error: "baseRev is required", code: "bad_request" });
    res.json(replaceDoc(baseRev, req.body.data));
  } catch (e) {
    if (e.code === "conflict") return res.status(409).json({ error: e.message, code: "conflict", rev: getState().rev });
    if (e.status === 400) console.warn(`[studio] save refused (${req.user?.email}): ${e.message}`);
    next(e);
  }
}

export function changes(req, res) {
  const since = int(req.query.since);
  if (since == null) return res.status(400).json({ error: "since is required", code: "bad_request" });
  res.set("Cache-Control", "no-store").json(changesSince(since));
}

/* ---------- team ---------- */
export function teamOverview(req, res) {
  res.set("Cache-Control", "no-store").json(teamView(req.user));
}

export function teamTask(req, res, next) {
  try {
    const k = int(req.params.k);
    if (k == null || typeof req.body?.done !== "boolean") return res.status(400).json({ error: "done must be true or false", code: "bad_request" });
    teamSetTask(req.user, req.params.jobId, k, req.body.done);
    res.json({ ok: true });
  } catch (e) { next(e); }
}

export function teamDiary(req, res, next) {
  try {
    teamAddDiary(req.user, req.params.jobId, req.body?.text);
    res.status(201).json({ ok: true });
  } catch (e) { next(e); }
}
