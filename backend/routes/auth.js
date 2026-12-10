import { Router } from "express";
import { staffLogin, clientLogin, clientRegister, logout, me, changePassword } from "../controllers/authController.js";
import { requireRole } from "../middleware/auth.js";

const r = Router();
r.post("/staff/login", staffLogin);   // admin + team only
r.post("/client/login", clientLogin); // clients only
r.post("/client/register", clientRegister); // client self sign-up (always role client, no projects)
r.post("/logout", logout);
r.get("/me", me);
r.post("/password", requireRole("admin", "team", "client"), changePassword);
export default r;
