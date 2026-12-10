// Admin only: logins for team members and clients, and design PDFs shared with clients.
import { allUsers, createUser, updateUser, deleteUser, publicUser, MAX_TEAM } from "../lib/users.js";
import { destroyUserSessions } from "../lib/sessions.js";
import { jobExists } from "../lib/studio.js";
import { allShares, addShare, removeShare } from "../lib/shares.js";

export function listUsers(req, res) {
  res.json({ users: allUsers().map(publicUser), maxTeam: MAX_TEAM });
}

export async function addUser(req, res, next) {
  try {
    const { role, email, name, password, member, jobIds } = req.body || {};
    if (role !== "team" && role !== "client") return res.status(400).json({ error: "Create team or client logins here", code: "bad_request" });
    if (role === "client" && !(jobIds || []).every(jobExists)) return res.status(400).json({ error: "Pick a project that exists", code: "bad_request" });
    const u = await createUser({ role, email, name, password, member, jobIds });
    res.status(201).json({ user: publicUser(u) });
  } catch (e) { next(e); }
}

export async function editUser(req, res, next) {
  try {
    const { name, active, password, member, jobIds } = req.body || {};
    if (jobIds != null && !(Array.isArray(jobIds) && jobIds.every(jobExists))) return res.status(400).json({ error: "Pick projects that exist", code: "bad_request" });
    const u = await updateUser(req.params.id, { name, active, password, member, jobIds });
    if (active === false || password != null) destroyUserSessions(u.id);
    res.json({ user: publicUser(u) });
  } catch (e) { next(e); }
}

export function removeUser(req, res, next) {
  try {
    deleteUser(req.params.id);
    destroyUserSessions(req.params.id);
    res.json({ ok: true });
  } catch (e) { next(e); }
}

export function listShares(req, res) {
  const job = req.query.job;
  res.json({ shares: allShares().filter((s) => !job || s.jobId === job) });
}

export async function share(req, res, next) {
  try {
    const { job, title } = req.query;
    if (typeof job !== "string" || !jobExists(job)) return res.status(400).json({ error: "Pick a project that exists", code: "bad_request" });
    const body = req.body;
    if (!Buffer.isBuffer(body) || body.subarray(0, 5).toString("latin1") !== "%PDF-") return res.status(400).json({ error: "Send a PDF file", code: "bad_request" });
    res.status(201).json({ share: await addShare(job, title, body) });
  } catch (e) { next(e); }
}

export async function unshare(req, res, next) {
  try {
    if (!(await removeShare(req.params.id))) return res.status(404).json({ error: "Not found", code: "not_found" });
    res.json({ ok: true });
  } catch (e) { next(e); }
}
