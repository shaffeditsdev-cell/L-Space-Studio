// Admin only: logins for team members and clients, and design PDFs shared with clients.
import { allUsers, createUser, updateUser, deleteUser, publicUser, findById, MAX_TEAM } from "../lib/users.js";
import { destroyUserSessions } from "../lib/sessions.js";
import { jobExists, getState } from "../lib/studio.js";
import { isKind, copyStates, copiesOf, shareCopy, stopCopy } from "../lib/copies.js";
import { SHARE_KEYS } from "../lib/users.js";
import { viewFor, sendFile } from "./clientController.js";
import { allShares, addShare, removeShare, sniff } from "../lib/shares.js";
import { openToClients } from "../lib/clientAccess.js";
import { forClient, addAnnouncement, removeAnnouncement, removeForClient } from "../lib/announcements.js";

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
    const { name, active, password, member, jobIds, share } = req.body || {};
    if (share != null && (typeof share !== "object" || Array.isArray(share))) return res.status(400).json({ error: "share must be an object", code: "bad_request" });
    if (jobIds != null && !(Array.isArray(jobIds) && jobIds.every(jobExists))) return res.status(400).json({ error: "Pick projects that exist", code: "bad_request" });
    const before = findById(req.params.id)?.share || {};
    const u = await updateUser(req.params.id, { name, active, password, member, jobIds, share, ...(password != null && req.params.id !== req.user.id ? { mustChange: true } : {}) });
    // Switching a quotation, invoice or schedule on shares it as it is now, when no copy was shared yet.
    if (u.role === "client") for (const id in u.share || {}) for (const [sw, kind] of [["quotation", "quotation"], ["invoice", "invoice"], ["payments", "invoice"], ["schedule", "schedule"], ["progress", "schedule"]])
      if (u.share[id][sw] && !before[id]?.[sw] && !copiesOf(id)[kind]) shareCopy(id, kind);
    if (active === false || password != null) destroyUserSessions(u.id);
    res.json({ user: publicUser(u) });
  } catch (e) { next(e); }
}

export function removeUser(req, res, next) {
  try {
    deleteUser(req.params.id);
    destroyUserSessions(req.params.id);
    removeForClient(req.params.id);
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
    const mime = req.get("content-type")?.split(";")[0];
    if (!sniff(mime, req.body)) return res.status(400).json({ error: "Send a PDF, JPEG, PNG or WebP file", code: "bad_request" });
    const s = await addShare(job, title, req.body, mime);
    // Shared files show under "Designs and files": switch that on for the project's clients.
    res.status(201).json({ share: s, clients: await openToClients(job, "designs") });
  } catch (e) { next(e); }
}

export async function unshare(req, res, next) {
  try {
    if (!(await removeShare(req.params.id))) return res.status(404).json({ error: "Not found", code: "not_found" });
    res.json({ ok: true });
  } catch (e) { next(e); }
}

/* ---------- fixed copies shared with a project's clients ---------- */
const jobClients = (id) => allUsers().filter((u) => u.role === "client" && u.active !== false && (u.jobIds || []).includes(id));
const people = (id) => jobClients(id).map((u) => ({ id: u.id, name: u.name, email: u.email }));
const badJob = (job, res) => { if (typeof job === "string" && jobExists(job)) return false; res.status(404).json({ error: "Project not found", code: "not_found" }); return true; };

export function listCopies(req, res) {
  const { job } = req.query;
  if (badJob(job, res)) return;
  res.set("Cache-Control", "no-store").json({ states: copyStates(job), clients: people(job), files: allShares().filter((s) => s.jobId === job) });
}
export async function makeCopy(req, res, next) {
  try {
    const { job, kind } = req.body || {};
    if (badJob(job, res)) return;
    if (!isKind(kind) || !shareCopy(job, kind)) return res.status(400).json({ error: "There is nothing to share yet", code: "bad_request" });
    await openToClients(job, kind.split(":")[0]);
    res.status(201).json({ states: copyStates(job), clients: people(job) });
  } catch (e) { next(e); }
}
export function removeCopy(req, res) {
  const { job, kind } = req.query;
  if (badJob(job, res)) return;
  stopCopy(job, kind);
  res.json({ states: copyStates(job), clients: people(job) });
}

/** "View as client": the same data the client's own request returns, read-only. Without a client login yet, it shows
 *  what is shared on this project. */
function clientFor(job) {
  const u = jobClients(job)[0];
  if (u) return { u, login: true };
  const j = getState().data.jobs.find((x) => x.id === job);
  return { u: { id: "", role: "client", name: String(j.name || "Client").replace("Sample: ", ""), email: "", jobIds: [job], share: { [job]: Object.fromEntries(SHARE_KEYS.map((k) => [k, true])) } }, login: false };
}
export function viewAsClient(req, res) {
  if (badJob(req.params.job, res)) return;
  const { u, login } = clientFor(req.params.job);
  res.set("Cache-Control", "no-store").json({ ...viewFor(u), login });
}
export function viewFile(req, res, next) {
  if (badJob(req.params.job, res)) return;
  return sendFile(clientFor(req.params.job).u, req, res, next);
}

/* ---------- announcements to one client ---------- */
const clientOr404 = (id, res) => { const u = findById(id); if (!u || u.role !== "client") { res.status(404).json({ error: "Client not found", code: "not_found" }); return null; } return u; };

export function listAnnouncements(req, res) {
  if (!clientOr404(req.query.client, res)) return;
  res.json({ announcements: forClient(req.query.client) });
}

export function postAnnouncement(req, res) {
  const { clientId, jobId, title, text } = req.body || {};
  const u = clientOr404(clientId, res);
  if (!u) return;
  if (typeof text !== "string" || !text.trim()) return res.status(400).json({ error: "Write the announcement", code: "bad_request" });
  if (jobId != null && jobId !== "" && !(u.jobIds || []).includes(jobId)) return res.status(400).json({ error: "Share that project with the client first", code: "bad_request" });
  res.status(201).json({ announcement: addAnnouncement({ clientId, jobId, title: typeof title === "string" ? title : "", text }) });
}

export function deleteAnnouncement(req, res) {
  if (!removeAnnouncement(req.params.id)) return res.status(404).json({ error: "Not found", code: "not_found" });
  res.json({ ok: true });
}
