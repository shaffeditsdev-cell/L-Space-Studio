import { Router } from "express";
import { staffLogin, clientLogin, clientRegister, setupStatus, setupAdmin, logout, me, changePassword, googleConfig, clientGoogle } from "../controllers/authController.js";
import { requireRole } from "../middleware/auth.js";

const r = Router();
r.post("/staff/login", staffLogin);   // admin + team only
r.post("/client/login", clientLogin); // clients only
r.post("/client/register", clientRegister); // client self sign-up (always role client, no projects)
r.get("/google/config", googleConfig);       // public Google client id, or null when Google sign-in is off
r.post("/client/google", clientGoogle);      // Sign in with Google: clients only
r.get("/setup", setupStatus);   // first run only: is an admin account still needed?
r.post("/setup", setupAdmin);   // first run only: create the admin (404 once one exists)
r.post("/logout", logout);
r.get("/me", me);
r.post("/password", requireRole("admin", "team", "client"), changePassword);
export default r;
