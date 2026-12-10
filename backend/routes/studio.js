import { Router } from "express";
import { getDoc, putDoc, changes, teamOverview, teamTask, teamDiary } from "../controllers/studioController.js";
import { requireRole } from "../middleware/auth.js";

// Full studio data: admin only.
export const studio = Router();
studio.use(requireRole("admin"));
studio.get("/", getDoc);
studio.put("/", putDoc);
studio.get("/changes", changes);

// Team workspace: assigned projects and tasks only. Scope is checked per project in lib/studio.js.
export const team = Router();
team.use(requireRole("team"));
team.get("/overview", teamOverview);
team.post("/jobs/:jobId/tasks/:k", teamTask);
team.post("/jobs/:jobId/diary", teamDiary);
