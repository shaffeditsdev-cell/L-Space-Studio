import { Router } from "express";
import express from "express";
import { listUsers, addUser, editUser, removeUser, listShares, share, shareQuotation, unshare, listAnnouncements, postAnnouncement, deleteAnnouncement } from "../controllers/adminController.js";
import { requireRole } from "../middleware/auth.js";

const r = Router();
r.use(requireRole("admin"));
r.get("/users", listUsers);
r.post("/users", addUser);
r.patch("/users/:id", editUser);
r.delete("/users/:id", removeUser);
r.get("/shares", listShares);
r.post("/shares", express.raw({ type: ["application/pdf", "image/jpeg", "image/png", "image/webp"], limit: "60mb" }), share);
r.delete("/shares/:id", unshare);
r.post("/quotation-share", shareQuotation);
r.get("/announcements", listAnnouncements);
r.post("/announcements", postAnnouncement);
r.delete("/announcements/:id", deleteAnnouncement);
export default r;
