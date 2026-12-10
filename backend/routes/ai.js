import { Router } from "express";
import { status, json, text } from "../controllers/aiController.js";
import { validatePrompt } from "../middleware/validate.js";

const r = Router();
r.get("/status", status);
r.post("/json", validatePrompt({ images: true }), json);
r.post("/text", validatePrompt({ images: false }), text);
export default r;
