// Stores bill photos (replaces the original "assets" upload capability).
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "uploads"));
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
// File signatures, so only real images are stored whatever the header says.
const MAGIC = { jpg: [0xff, 0xd8, 0xff], png: [0x89, 0x50, 0x4e, 0x47], webp: [0x52, 0x49, 0x46, 0x46] };

export async function saveImage(req, res, next) {
  try {
    const ext = EXT[req.get("content-type")?.split(";")[0]];
    const body = req.body;
    if (!ext || !Buffer.isBuffer(body) || !body.length) return res.status(400).json({ error: "Send a JPEG, PNG or WebP image", code: "bad_request" });
    if (!MAGIC[ext].every((b, i) => body[i] === b)) return res.status(400).json({ error: "The file is not a valid image", code: "bad_request" });
    const name = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
    await fs.promises.writeFile(path.join(UPLOAD_DIR, name), body);
    res.status(201).json({ url: "/uploads/" + name });
  } catch (e) { next(e); }
}
