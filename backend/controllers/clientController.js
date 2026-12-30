// Client dashboard API. Clients only read; the one thing they can send is a comment on minutes (meetingController.js). Every lookup starts from the signed-in client's own account:
// the projects shared with them (req.user.jobIds) and the categories switched on (req.user.share).
// Ids in the request alone never grant access, so one client can never reach another client's data.
import { clientMayOpen } from "../lib/studio.js";
import { clientView } from "../lib/clientView.js";
import { allShares, findShare, shareFileName, readShare, shareMime } from "../lib/shares.js";
import { findDoc, readDoc, clientDocs, clientMayOpenDoc, pdfHeaders } from "../lib/documents.js";
import { linkProjects } from "../lib/clientAccess.js";
import { findShared, clientDaily } from "../lib/daily.js";
import { clientMeetings } from "../lib/meetings.js";
import { sendDaily, sendThumb } from "./dailyController.js";
import { forClient } from "../lib/announcements.js";

export const viewFor = (u) => clientView(u, allShares(), u.id ? forClient(u.id) : [], (jobId) => clientDocs(u, jobId), clientDaily, (jobId) => clientMeetings(jobId, u.id));
export async function overview(req, res, next) {
  try {
    await linkProjects(req.user); // a project added since they signed in shows up by itself
    res.set("Cache-Control", "no-store").json(viewFor(req.user));
  } catch (e) { next(e); }
}

const notFound = (res) => res.status(404).json({ error: "Not found", code: "not_found" });

export const file = (req, res, next) => sendFile(req.user, req, res, next);

/** Sends one shared file to user u, after checking that this client may open it. */
export async function sendFile(u, req, res, next) {
  try {
  // A PDF document the admin chose to show this client (Team › Sharing switches still apply).
  const d = findDoc(req.params.id);
  if (d) {
    if (!clientMayOpenDoc(u, d)) return notFound(res);
    const buf = await readDoc(d);
    return buf ? res.set(pdfHeaders(d, !!req.query.download)).send(buf) : notFound(res);
  }
  // A photo or video from Daily work. Never cached, so "Stop sharing" works at once.
  const w = findShared(u, req.params.id);
  if (w) return req.query.thumb ? sendThumb(w, res, next, "private, no-store") : sendDaily(w, req, res, next, "private, no-store");
  const s = findShare(req.params.id);
  if (!clientMayOpen(u, s)) return notFound(res);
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
