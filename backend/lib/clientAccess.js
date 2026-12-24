// Who may see which project in the client portal.
//
// A client profile (People › Clients) with an email is all a client needs: the first time that email signs in, its
// login is made from the profile, and the client's projects are linked to it with every category on.
//  - Projects belong to a profile by clientId, or by the client's name on older projects.
//  - A project the admin unshared by hand is not linked again (users.js keeps the list in u.unlinked).
//  - c.noLogin on a profile: the admin switched portal access off.
// "Share with client" on a file, quotation or schedule turns on the matching People › Sharing switch (openToClients).
import { getState } from "./studio.js";
import { allUsers, createUser, updateUser, renameClient, findByEmail, normEmail, SHARE_KEYS } from "./users.js";
import { destroyUserSessions } from "./sessions.js";

const key = (s) => String(s || "").replace("Sample: ", "").trim().toLowerCase();
const data = () => getState().data || {};
const profiles = () => (data().clients || []).filter(Boolean);
/** The email a client signs in with, or "" when they have none or access is off. */
export const mailOf = (c) => (c.noLogin ? "" : normEmail(c.login || c.email));
const profileOf = (j) => profiles().find((c) => j.clientId && c.id === j.clientId) || profiles().find((c) => key(c.name) === key(j.name)) || null;
const jobsOf = (c) => (data().jobs || []).filter((j) => j && !j.lost && profileOf(j) === c);

/** Everything on for a newly linked project. Quotations still marked by the old rule (no "shown" yet) that are
 *  only drafts would come along, so then the Quotation switch waits for "Share with client". */
export function defaultShare(jobId) {
  const j = (data().jobs || []).find((x) => x && x.id === jobId);
  const draft = j && [j.q, ...(j.alts || [])].some((q) => q && q.shown == null && !(q === j.q && j.stage >= 3));
  return Object.fromEntries(SHARE_KEYS.map((k) => [k, !(k === "quotation" && draft)]));
}

/** Links a client login to the projects of its profile. Nothing is saved when there is nothing new. */
export async function linkProjects(u) {
  const have = new Set([...(u.jobIds || []), ...(u.unlinked || [])]);
  const add = profiles().filter((c) => mailOf(c) === u.email).flatMap(jobsOf).map((j) => j.id).filter((id) => !have.has(id));
  if (add.length) await updateUser(u.id, { jobIds: [...(u.jobIds || []), ...add], share: Object.fromEntries(add.map((id) => [id, defaultShare(id)])) });
  return u;
}

/** The client account for this email: the existing one, or a new one when a client profile has the email. Staff: null. */
export async function clientByEmail(email) {
  const mail = normEmail(email);
  let u = findByEmail(mail);
  if (!u) {
    const c = mail && profiles().find((x) => mailOf(x) === mail);
    if (!c) return null;
    try { u = await createUser({ role: "client", email: mail, name: c.contact || c.name, jobIds: [] }); }
    catch (e) { if (e.code !== "conflict") throw e; u = findByEmail(mail); } // made by another request just now
  }
  return u && u.role === "client" ? linkProjects(u) : null;
}

/** After a profile was saved. `was`: the email it signed in with before. That email stops working. */
export async function syncProfileLogin(clientId, was) {
  const c = profiles().find((x) => x.id === clientId);
  if (!c) { const e = new Error("The client was not saved yet. Try again."); e.status = 404; e.code = "not_found"; throw e; }
  const mail = mailOf(c), old = normEmail(was), taken = mail && findByEmail(mail);
  if (taken && taken.role !== "client") { const e = new Error("This email belongs to a studio login. Use another email for the client."); e.status = 409; e.code = "conflict"; throw e; }
  const before = old && old !== mail ? findByEmail(old) : null;
  if (before?.role === "client") {
    if (profiles().some((x) => mailOf(x) === old)) { // another client still uses it: only this client's projects go
      const mine = new Set(jobsOf(c).map((j) => j.id));
      await updateUser(before.id, { jobIds: (before.jobIds || []).filter((id) => !mine.has(id)) });
    } else {
      if (mail && !taken) renameClient(before.id, mail); else await updateUser(before.id, { active: false });
      destroyUserSessions(before.id);
    }
  }
  if (!mail) return null;
  const u = await clientByEmail(mail);
  if (u && u.active === false) await updateUser(u.id, { active: true });
  return u;
}

/** Turns a category on for the project's clients. Returns the clients who can now see it ([] when there are none). */
export async function openToClients(jobId, cat) {
  const j = (data().jobs || []).find((x) => x && x.id === jobId), c = j && profileOf(j), mail = c ? mailOf(c) : "", out = [];
  if (mail) await clientByEmail(mail);
  for (const u of allUsers()) {
    if (u.role !== "client" || u.active === false) continue;
    const linked = (u.jobIds || []).includes(jobId);
    if (!linked && !(mail && u.email === mail)) continue;
    const on = u.share?.[jobId] || {};
    if (!linked || on[cat] !== true) {
      await updateUser(u.id, { ...(linked ? {} : { jobIds: [...(u.jobIds || []), jobId] }), share: { [jobId]: { ...on, [cat]: true } } });
    }
    out.push({ name: u.name, email: u.email });
  }
  return out;
}
