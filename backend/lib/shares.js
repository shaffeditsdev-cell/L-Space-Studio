// Design presentations (PDF) that the admin has shared with a client's project.
// Files live outside any public folder and are only served through an ownership check.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, jsonFile } from "./jsonFile.js";
import { newId } from "./studio.js";

const DIR = path.join(DATA_DIR, "shared");
fs.mkdirSync(DIR, { recursive: true });
const store = jsonFile("shares.json", () => ({ shares: [] }));

export const allShares = () => store.get().shares;
export const findShare = (id) => allShares().find((s) => s.id === id) || null;
export const shareFile = (s) => path.join(DIR, s.id + ".pdf");

export async function addShare(jobId, title, bytes) {
  const s = { id: newId("d_"), jobId, title: String(title || "Design presentation").trim().slice(0, 120), size: bytes.length, createdAt: new Date().toISOString() };
  await fs.promises.writeFile(shareFile(s), bytes, { mode: 0o600 });
  store.set({ shares: [...allShares(), s] });
  return s;
}

export async function removeShare(id) {
  const s = findShare(id);
  if (!s) return false;
  store.set({ shares: allShares().filter((x) => x.id !== id) });
  await fs.promises.rm(shareFile(s), { force: true });
  return true;
}
