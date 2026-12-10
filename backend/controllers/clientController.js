// Client portal. Every lookup starts from the signed-in client's own project list (req.user.jobIds),
// never from an id in the request alone, so one client can never reach another client's data.
import fs from "node:fs";
import { clientView } from "../lib/studio.js";
import { allShares, findShare, shareFile } from "../lib/shares.js";

export function overview(req, res) {
  res.set("Cache-Control", "no-store").json(clientView(req.user, allShares()));
}

export function design(req, res, next) {
  const s = findShare(req.params.id);
  if (!s || !(req.user.jobIds || []).includes(s.jobId)) return res.status(404).json({ error: "Not found", code: "not_found" });
  const file = shareFile(s);
  if (!fs.existsSync(file)) return res.status(404).json({ error: "Not found", code: "not_found" });
  const name = s.title.replace(/[^\w -]/g, "").trim() || "Design";
  res.set({
    "Content-Type": "application/pdf",
    "Content-Disposition": `${req.query.download ? "attachment" : "inline"}; filename="${name}.pdf"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  fs.createReadStream(file).on("error", next).pipe(res);
}
