// "Share with client" should mean the client sees it. When the studio shares a file on a project (a design
// presentation, or a PDF ticked "Client can see this"), turn on the matching People › Sharing switch for that
// project's clients, so nobody has to remember a second step:
//  - every active client login the project is already shared with, and
//  - the login on the client profile whose name matches the project's client (People › Clients), which also
//    gets the project linked.
// Other switches are left as they are. Returns the clients who can now see it ([] when the project has none).
import { getState } from "./studio.js";
import { allUsers, updateUser, normEmail } from "./users.js";

const key = (s) => String(s || "").replace("Sample: ", "").trim().toLowerCase();

/** The client login named on the project's client profile (People › Clients), or "". */
export function profileLogin(jobId) {
  const d = getState().data || {}, j = (d.jobs || []).find((x) => x && x.id === jobId);
  if (!j) return "";
  const c = (d.clients || []).find((x) => x && x.login && key(x.name) === key(j.name));
  return c ? normEmail(c.login) : "";
}

export async function openToClients(jobId, cat) {
  const mail = profileLogin(jobId), out = [];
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
