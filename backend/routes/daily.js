import { Router } from "express";
import express from "express";
import { list, begin, piece, finish, cancel, clear, share, remove, thumb, file } from "../controllers/dailyController.js";
import { MAX_PIECE, MAX_THUMB } from "../lib/daily.js";
import { requireRole } from "../middleware/auth.js";
import { STAFF } from "../lib/users.js";

// Every admin and team login. Clients never reach these routes.
const r = Router();
r.use(requireRole(...STAFF));
r.get("/", list);
r.post("/uploads", begin);
r.put("/uploads/:id", express.raw({ type: "application/octet-stream", limit: MAX_PIECE }), piece);
r.post("/uploads/:id/finish", express.raw({ type: "image/jpeg", limit: MAX_THUMB }), finish);
r.delete("/uploads/:id", cancel);
r.post("/clear", requireRole("admin"), clear);
r.post("/:id/share", requireRole("admin"), share);
r.get("/:id/thumb", thumb);
r.get("/:id/file", file);
r.delete("/:id", remove);
export default r;
