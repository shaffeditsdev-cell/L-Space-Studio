// Client profiles (People › Clients) and the projects that belong to them. A project carries its client's id;
// older ones are matched by the client's name. Every list of the studio is grouped with byClient().
import { db } from "../store/db.js";
import { short, titleOf } from "./core.js";

export const key = (s) => short(s ?? "").trim().toLowerCase();
export const clientOf = (j) => (j.clientId && db.clients.find((c) => c.id === j.clientId)) || db.clients.find((c) => key(c.name) === key(j.name)) || null;
export const clientName = (j) => clientOf(j)?.name || short(j.name);
export const projectsOf = (c) => db.jobs.map((j, i) => ({ j, i })).filter((x) => clientOf(x.j) === c);
/** The email a client signs in with ("" when there is none or access is switched off). */
export const mailOf = (c) => (c.noLogin ? "" : String(c.login || c.email || "").trim().toLowerCase());

const az = (a, b) => a.localeCompare(b, "en", { sensitivity: "base", numeric: true });
/** [{ j, ... }] -> [{ id, name, client, items }], clients A to Z and their projects A to Z. */
export function byClient(list) {
  const m = new Map();
  for (const x of list) {
    const c = clientOf(x.j), id = c?.id || "n:" + key(x.j.name);
    if (!m.has(id)) m.set(id, { id, name: c?.name || short(x.j.name), client: c, items: [] });
    m.get(id).items.push(x);
  }
  const l = [...m.values()].sort((a, b) => az(a.name, b.name));
  l.forEach((g) => g.items.sort((a, b) => az(titleOf(a.j), titleOf(b.j))));
  return l;
}
