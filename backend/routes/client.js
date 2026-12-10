import { Router } from "express";
import { overview, design } from "../controllers/clientController.js";
import { requireRole } from "../middleware/auth.js";

const r = Router();
r.use(requireRole("client"));
r.get("/overview", overview);
r.get("/designs/:id", design);
export default r;
