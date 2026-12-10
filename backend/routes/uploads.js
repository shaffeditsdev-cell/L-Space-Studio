import { Router } from "express";
import express from "express";
import { saveImage } from "../controllers/uploadController.js";

const r = Router();
// Raw image body (image/jpeg, image/png, image/webp), up to 15 MB.
r.post("/", express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "15mb" }), saveImage);
export default r;
