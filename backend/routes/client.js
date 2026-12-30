import { Router } from "express";
import { overview, file } from "../controllers/clientController.js";
import { clientComment } from "../controllers/meetingController.js";
import { requireRole } from "../middleware/auth.js";

// Clients only. Everything is read-only except commenting on minutes that were shared with them.
const r = Router();
r.use(requireRole("client"));
r.get("/overview", overview);
r.get("/files/:id", file);
r.get("/designs/:id", file); // older links
r.post("/meetings/:id/comments", clientComment);
export default r;
