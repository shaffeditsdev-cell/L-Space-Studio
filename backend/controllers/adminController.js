// Admin only: logins for team members and clients, and design PDFs shared with clients.
import { allUsers, createUser, updateUser, deleteUser, publicUser, findById, MAX_TEAM } from "../lib/users.js";
import { destroyUserSessions } from "../lib/sessions.js";
import { jobExists } from "../lib/studio.js";
import { allShares, addShare, removeShare, sniff } from "../lib/shares.js";
import { openToClients, defaultShare, syncProfileLogin } from "../lib/clientAccess.js";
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
    if (role === "client") await updateUser(u.id, { share: Object.fromEntries(u.jobIds.map((id) => [id, defaultShare(id)])) });
    res.status(201).json({ user: publicUser(u) });
  } catch (e) { next(e); }
}

export async function editUser(req, res, next) {
  try {
    const { name, active, member, jobIds } = req.body || {};
    let { password, share } = req.body || {};
    if (share != null && (typeof share !== "object" || Array.isArray(share))) return res.status(400).json({ error: "share must be an object", code: "bad_request" });
    if (jobIds != null && !(Array.isArray(jobIds) && jobIds.every(jobExists))) return res.status(400).json({ error: "Pick projects that exist", code: "bad_request" });
    const was = findById(req.params.id);
    if (was?.role === "client") {
      password = undefined; // clients have none
      // A project shared by hand starts with everything on, unless the request says otherwise.
      const added = (jobIds || []).filter((id) => !(was.jobIds || []).includes(id) && !share?.[id]);
      if (added.length) share = { ...share, ...Object.fromEntries(added.map((id) => [id, defaultShare(id)])) };
    }
    const u = await updateUser(req.params.id, { name, active, password, member, jobIds, share, ...(password != null && req.params.id !== req.user.id ? { mustChange: true } : {}) });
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

/** POST /api/admin/client-login { client, was }: after a client profile is saved, makes its email able to sign in. */
export async function profileLogin(req, res, next) {
  try {
    const { client, was } = req.body || {};
    if (typeof client !== "string") return res.status(400).json({ error: "Pick a client", code: "bad_request" });
    res.json({ user: publicUser(await syncProfileLogin(client, typeof was === "string" ? was : "")) });
  } catch (e) { next(e); }
}

/** POST /api/admin/schedule-share { job }: shows the work schedule chart to the project's clients. */
export async function shareSchedule(req, res, next) {
  try {
    const { job } = req.body || {};
    if (typeof job !== "string" || !jobExists(job)) return res.status(400).json({ error: "Pick a project that exists", code: "bad_request" });
    res.json({ clients: await openToClients(job, "schedule") });
  } catch (e) { next(e); }
}

/** POST /api/admin/quotation-share { job }: opens the Quotation switch for the project's clients. Which quotations
 *  they then see is set on each one (shown), saved with the studio data. */
export async function shareQuotation(req, res, next) {
  try {
    const { job } = req.body || {};
    if (typeof job !== "string" || !jobExists(job)) return res.status(400).json({ error: "Pick a project that exists", code: "bad_request" });
    res.json({ clients: await openToClients(job, "quotation") });
  } catch (e) { next(e); }
}

export async function unshare(req, res, next) {
  try {
    if (!(await removeShare(req.params.id))) return res.status(404).json({ error: "Not found", code: "not_found" });
    res.json({ ok: true });
  } catch (e) { next(e); }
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
