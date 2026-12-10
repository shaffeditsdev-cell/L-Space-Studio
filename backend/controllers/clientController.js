// Client dashboard API (read-only). Every lookup starts from the signed-in client's own account:
// the projects shared with them (req.user.jobIds) and the categories switched on (req.user.share).
// Ids in the request alone never grant access, so one client can never reach another client's data.
import fs from "node:fs";
import { clientView, clientMayOpen } from "../lib/studio.js";
import { allShares, findShare, shareFile, shareMime } from "../lib/shares.js";
import { forClient } from "../lib/announcements.js";

export function overview(req, res) {
  res.set("Cache-Control", "no-store").json(clientView(req.user, allShares(), forClient(req.user.id)));
}

export function file(req, res, next) {
  const s = findShare(req.params.id);
  if (!clientMayOpen(req.user, s)) return res.status(404).json({ error: "Not found", code: "not_found" });
  const path = shareFile(s);
  if (!fs.existsSync(path)) return res.status(404).json({ error: "Not found", code: "not_found" });
  const mime = shareMime(s), ext = path.split(".").pop();
  const name = s.title.replace(/[^\w -]/g, "").trim() || "Design";
  res.set({
    "Content-Type": mime,
    "Content-Disposition": `${req.query.download ? "attachment" : "inline"}; filename="${name}.${ext}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  fs.createReadStream(path).on("error", next).pipe(res);
}
