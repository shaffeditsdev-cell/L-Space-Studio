import { Router } from "express";
import { overview, file } from "../controllers/clientController.js";
import { requireRole } from "../middleware/auth.js";

// Clients only, and read-only: there are no write routes here.
const r = Router();
r.use(requireRole("client"));
r.get("/overview", overview);
r.get("/files/:id", file);
r.get("/designs/:id", file); // older links
export default r;
