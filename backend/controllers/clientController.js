// Client dashboard API (read-only). Every lookup starts from the signed-in client's own account:
// the projects shared with them (req.user.jobIds) and the categories switched on (req.user.share).
// Ids in the request alone never grant access, so one client can never reach another client's data.
import { clientView, clientMayOpen } from "../lib/studio.js";
import { allShares, findShare, shareFileName, readShare, shareMime } from "../lib/shares.js";
import { findDoc, readDoc, clientDocs, clientMayOpenDoc, pdfHeaders } from "../lib/documents.js";
import { linkProjects } from "../lib/clientAccess.js";
import { forClient } from "../lib/announcements.js";

export async function overview(req, res, next) {
  try {
    await linkProjects(req.user); // a project added since they signed in shows up by itself
    res.set("Cache-Control", "no-store").json(clientView(req.user, allShares(), forClient(req.user.id), (jobId) => clientDocs(req.user, jobId)));
  } catch (e) { next(e); }
}

const notFound = (res) => res.status(404).json({ error: "Not found", code: "not_found" });

export async function file(req, res, next) {
  try {
  // A PDF document the admin chose to show this client (People › Sharing switches still apply).
  const d = findDoc(req.params.id);
  if (d) {
    if (!clientMayOpenDoc(req.user, d)) return notFound(res);
    const buf = await readDoc(d);
    return buf ? res.set(pdfHeaders(d, !!req.query.download)).send(buf) : notFound(res);
  }
  const s = findShare(req.params.id);
  if (!clientMayOpen(req.user, s)) return notFound(res);
  const buf = await readShare(s);
  if (!buf) return notFound(res);
  const mime = shareMime(s), ext = shareFileName(s).split(".").pop();
  const name = s.title.replace(/[^\w -]/g, "").trim() || "Design";
  res.set({
    "Content-Type": mime,
    "Content-Disposition": `${req.query.download ? "attachment" : "inline"}; filename="${name}.${ext}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.send(buf);
  } catch (e) { next(e); }
}
