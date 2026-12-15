import { Router } from "express";
import express from "express";
import { list, upload, edit, remove, file } from "../controllers/documentController.js";
import { requireRole } from "../middleware/auth.js";

// PDF documents on studio records. Admin only: team members and clients never reach these routes.
// Clients see a document only through /api/client/files/:id, when the admin has shown it to them.
const r = Router();
r.use(requireRole("admin"));
r.get("/", list);
r.post("/", express.raw({ type: "application/pdf", limit: "51mb" }), upload);
r.patch("/:id", edit);
r.delete("/:id", remove);
r.get("/:id/file", file);
export default r;
