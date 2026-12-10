// Announcements the admin posts to one client: general ones, or tied to one of their projects.
import { jsonFile } from "./jsonFile.js";
import { newId } from "./studio.js";

const store = jsonFile("announcements.json", () => ({ items: [] }));

export const forClient = (clientId) => store.get().items.filter((a) => a.clientId === clientId);

export function addAnnouncement({ clientId, jobId, title, text }) {
  const a = {
    id: newId("a_"), clientId, jobId: jobId || null,
    title: String(title || "").trim().slice(0, 120), text: String(text || "").trim().slice(0, 2000),
    createdAt: new Date().toISOString(),
  };
  store.set({ items: [a, ...store.get().items] });
  return a;
}

export function removeAnnouncement(id) {
  const before = store.get().items.length;
  store.set({ items: store.get().items.filter((a) => a.id !== id) });
  return store.get().items.length < before;
}

/** When a client account is removed, its announcements go too. */
export function removeForClient(clientId) {
  store.set({ items: store.get().items.filter((a) => a.clientId !== clientId) });
}
