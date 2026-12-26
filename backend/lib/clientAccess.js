// Who may see which project in the client portal.
//
// A client profile (Clients) with an email is all a client needs: the first time that email signs in, its
// login is made from the profile, and the client's projects are linked to it with every category on.
//  - Projects belong to a profile by clientId, or by the client's name on older projects.
//  - A project the admin unshared by hand is not linked again (users.js keeps the list in u.unlinked).
//  - c.noLogin on a profile: the admin switched portal access off.
// "Share with client" on a file, quotation or schedule turns on the matching Team › Sharing switch (openToClients).
import { getState } from "./studio.js";
import { firstCopies } from "./copies.js";
import { allUsers, createUser, updateUser, renameClient, findByEmail, normEmail, SHARE_KEYS } from "./users.js";
import { destroyUserSessions } from "./sessions.js";

const key = (s) => String(s || "").replace("Sample: ", "").trim().toLowerCase();
const data = () => getState().data || {};
const profiles = () => (data().clients || []).filter(Boolean);
/** The email a client signs in with, or "" when they have none or access is off. */
export const mailOf = (c) => (c.noLogin ? "" : normEmail(c.login || c.email));
/** More people the client asked for (c.people: [{ name, email, phone }]). Each signs in with their own email and sees the same projects. */
export const peopleOf = (c) => (Array.isArray(c.people) ? c.people : []).filter((p) => p && normEmail(p.email));
/** Every email that may sign in for this client. */
const mailsOf = (c) => (c.noLogin ? [] : [mailOf(c), ...peopleOf(c).map((p) => normEmail(p.email))].filter(Boolean));
const profileOf = (j) => profiles().find((c) => j.clientId && c.id === j.clientId) || profiles().find((c) => key(c.name) === key(j.name)) || null;
const jobsOf = (c) => (data().jobs || []).filter((j) => j && !j.lost && profileOf(j) === c);

/** Everything on for a newly linked project. The quotation, invoice and schedule still wait for "Share": the client
 *  only gets the fixed copies made then (lib/copies.js). */
export const defaultShare = () => Object.fromEntries(SHARE_KEYS.map((k) => [k, true]));

/** Links a client login to the projects of its profile. Nothing is saved when there is nothing new. */
export async function linkProjects(u) {
  firstCopies();
  const have = new Set([...(u.jobIds || []), ...(u.unlinked || [])]);
  const add = profiles().filter((c) => mailsOf(c).includes(u.email)).flatMap(jobsOf).map((j) => j.id).filter((id) => !have.has(id));
  if (add.length) await updateUser(u.id, { jobIds: [...(u.jobIds || []), ...add], share: Object.fromEntries(add.map((id) => [id, defaultShare(id)])) });
  return u;
}

/** The client account for this email: the existing one, or a new one when a client profile has the email. Staff: null. */
export async function clientByEmail(email) {
  const mail = normEmail(email);
  let u = findByEmail(mail);
  if (!u) {
    const c = mail && profiles().find((x) => mailsOf(x).includes(mail));
    if (!c) return null;
    const person = mailOf(c) === mail ? null : peopleOf(c).find((p) => normEmail(p.email) === mail);
    try { u = await createUser({ role: "client", email: mail, name: person ? person.name || c.name : c.contact || c.name, jobIds: [] }); }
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
    if (profiles().some((x) => mailsOf(x).includes(old))) { // another client still uses it: only this client's projects go
      const mine = new Set(jobsOf(c).map((j) => j.id));
      await updateUser(before.id, { jobIds: (before.jobIds || []).filter((id) => !mine.has(id)) });
    } else {
      if (mail && !taken) renameClient(before.id, mail); else await updateUser(before.id, { active: false });
      destroyUserSessions(before.id);
    }
  }
  if (c.noLogin) for (const p of peopleOf(c)) { // switched off for the client: the other people too
    const m = normEmail(p.email), x = findByEmail(m);
    if (x?.role === "client" && !profiles().some((q) => mailsOf(q).includes(m))) { await updateUser(x.id, { active: false }); destroyUserSessions(x.id); }
  }
  if (!mail) return null;
  const u = await clientByEmail(mail);
  if (u && u.active === false) await updateUser(u.id, { active: true });
  return u;
}

/** One of the client's other people: makes their login (or switches it back on) and links the client's projects. */
export async function personLogin(clientId, email) {
  const c = profiles().find((x) => x.id === clientId), mail = normEmail(email), bad = (m, s, code) => { const e = new Error(m); e.status = s; e.code = code; return e; };
  if (!c || !peopleOf(c).some((p) => normEmail(p.email) === mail)) throw bad("This person was not saved yet. Try again.", 404, "not_found");
  if (c.noLogin) throw bad("Sign-in is switched off for this client. Switch it on in Edit client first.", 400, "bad_request");
  const taken = findByEmail(mail);
  if (taken && taken.role !== "client") throw bad("This email belongs to a studio login. Use another email.", 409, "conflict");
  const u = await clientByEmail(mail);
  if (u && u.active === false) await updateUser(u.id, { active: true });
  return u;
}

/** Turns a category on for the project's clients. Returns the clients who can now see it ([] when there are none). */
export async function openToClients(jobId, cat) {
  firstCopies();
  const j = (data().jobs || []).find((x) => x && x.id === jobId), c = j && profileOf(j), mails = c ? mailsOf(c) : [], out = [];
  for (const m of mails) await clientByEmail(m);
  for (const u of allUsers()) {
    if (u.role !== "client" || u.active === false) continue;
    const linked = (u.jobIds || []).includes(jobId);
    if (!linked && !mails.includes(u.email)) continue;
    const on = u.share?.[jobId] || {};
    if (!linked || on[cat] !== true) {
      await updateUser(u.id, { ...(linked ? {} : { jobIds: [...(u.jobIds || []), jobId] }), share: { [jobId]: { ...on, [cat]: true } } });
    }
    out.push({ name: u.name, email: u.email });
  }
  return out;
}
