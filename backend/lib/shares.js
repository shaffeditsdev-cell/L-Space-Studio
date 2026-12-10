// Design presentations and files (PDF, JPEG, PNG, WebP) the admin has attached to a project for its clients.
// Files live outside any public folder. They are served only to a client the project is shared with
// whose "Designs and files" visibility is turned on.
import { jsonFile } from "./jsonFile.js";
import { blobPut, blobGet, blobRemove } from "./storage.js";
import { newId } from "./studio.js";

const store = jsonFile("shares.json", () => ({ shares: [] }));

/** Allowed types, checked against the file's own first bytes, not just the header. */
export const TYPES = {
  "application/pdf": { ext: "pdf", magic: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  "image/jpeg": { ext: "jpg", magic: [0xff, 0xd8, 0xff] },
  "image/png": { ext: "png", magic: [0x89, 0x50, 0x4e, 0x47] },
  "image/webp": { ext: "webp", magic: [0x52, 0x49, 0x46, 0x46] },
};
export const sniff = (mime, bytes) => { const t = TYPES[mime]; return !!t && Buffer.isBuffer(bytes) && t.magic.every((b, i) => bytes[i] === b); };

export const allShares = () => store.get().shares;
export const findShare = (id) => allShares().find((s) => s.id === id) || null;
export const shareMime = (s) => s.mime || "application/pdf";
export const shareFileName = (s) => s.id + "." + TYPES[shareMime(s)].ext;
/** The shared file's bytes (Supabase Storage or disk), or null. */
export const readShare = (s) => blobGet("shared", shareFileName(s));

export async function addShare(jobId, title, bytes, mime = "application/pdf") {
  const s = { id: newId("d_"), jobId, title: String(title || "Design").trim().slice(0, 120), mime, size: bytes.length, createdAt: new Date().toISOString() };
  await blobPut("shared", shareFileName(s), bytes, mime);
  store.set({ shares: [...allShares(), s] });
  return s;
}

export async function removeShare(id) {
  const s = findShare(id);
  if (!s) return false;
  store.set({ shares: allShares().filter((x) => x.id !== id) });
  await blobRemove("shared", shareFileName(s));
  return true;
}
