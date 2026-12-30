import { Router } from "express";
import { list, add, edit, remove, read, comment, uncomment } from "../controllers/meetingController.js";
import { requireRole } from "../middleware/auth.js";

// Minutes of meeting, for admins. Clients comment through routes/client.js.
const r = Router();
r.use(requireRole("admin"));
r.get("/", list);
r.post("/", add);
r.put("/:id", edit);
r.delete("/:id", remove);
r.post("/:id/read", read);
r.post("/:id/comments", comment);
r.delete("/:id/comments/:cid", uncomment);
export default r;
