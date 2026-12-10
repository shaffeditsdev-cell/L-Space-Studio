// Stores bill photos (replaces the original "assets" upload capability) in the "uploads" bucket:
// Supabase Storage when configured, otherwise backend/uploads. Staff only (checked in server.js).
import crypto from "node:crypto";
import { blobPut, blobGet } from "../lib/storage.js";

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MIME = Object.fromEntries(Object.entries(EXT).map(([m, e]) => [e, m]));
// File signatures, so only real images are stored whatever the header says.
const MAGIC = { jpg: [0xff, 0xd8, 0xff], png: [0x89, 0x50, 0x4e, 0x47], webp: [0x52, 0x49, 0x46, 0x46] };

export async function saveImage(req, res, next) {
  try {
    const mime = req.get("content-type")?.split(";")[0], ext = EXT[mime];
    const body = req.body;
    if (!ext || !Buffer.isBuffer(body) || !body.length) return res.status(400).json({ error: "Send a JPEG, PNG or WebP image", code: "bad_request" });
    if (!MAGIC[ext].every((b, i) => body[i] === b)) return res.status(400).json({ error: "The file is not a valid image", code: "bad_request" });
    const name = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
    await blobPut("uploads", name, body, mime);
    res.status(201).json({ url: "/uploads/" + name });
  } catch (e) { next(e); }
}

/** GET /uploads/:name — the same URLs as before, now read from the storage layer. */
export async function getImage(req, res, next) {
  try {
    const name = req.params.name, mime = MIME[name.split(".").pop()];
    if (!mime || !/^[\w-]+\.\w+$/.test(name)) return res.status(404).json({ error: "Not found", code: "not_found" });
    const buf = await blobGet("uploads", name);
    if (!buf) return res.status(404).json({ error: "Not found", code: "not_found" });
    res.set({ "Content-Type": mime, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" }).send(buf);
  } catch (e) { next(e); }
}
