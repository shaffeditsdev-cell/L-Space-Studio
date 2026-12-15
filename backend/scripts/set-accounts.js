// Creates or updates logins from a list, one per line:   Role | email | password | name
//   Admin | hi@lspace.in | <password> | (anything)     -> the existing admin gets this email and password (name kept)
//   Admin | basith@lspace.in | <password> | Basith     -> another admin with the same full access (a team login is promoted)
//   Team  | x@lspace.in | <password> | X              -> team login: created, or its password and name updated
// Lines that do not start with Admin, Team or Client are ignored, so a pasted list with notes is fine.
//   node scripts/set-accounts.js /path/to/accounts.txt
// Stop the backend first (it keeps accounts in memory). Delete the list afterwards: it holds passwords.
import "dotenv/config";
import fs from "node:fs";
import { allUsers, createUser, findByEmail, normEmail, updateUser } from "../lib/users.js";
import { destroyUserSessions } from "../lib/sessions.js";
import { initStorage, flushWrites } from "../lib/storage.js";

async function serverRunning() {
  try { const r = await fetch(`http://localhost:${process.env.PORT || 5000}/api/health`, { signal: AbortSignal.timeout(1500) }); return r.ok; }
  catch { return false; }
}

try {
  const file = process.argv[2];
  if (!file) throw new Error("Usage: node scripts/set-accounts.js /path/to/accounts.txt");
  const rows = fs.readFileSync(file, "utf8").split(/\r?\n/)
    .map((l) => l.split("|").map((x) => x.trim()))
    .filter((c) => c.length >= 3 && /^(admin|team|client)$/i.test(c[0]))
    .map(([role, email, password, name = ""]) => ({ role: role.toLowerCase(), email: normEmail(email), password, name }));
  if (!rows.length) throw new Error("No account lines found (Role | email | password | name).");
  if (await serverRunning()) throw new Error("The backend is running. Stop it first: sudo systemctl stop lspace-studio");
  await initStorage();
  // The first Admin line takes over the existing admin login (its email and password); further Admin lines are
  // extra admins with the same full access. A team login listed as Admin is turned into an admin.
  let first = true;
  for (const r of rows) {
    const existing = findByEmail(r.email);
    if (r.role === "admin") {
      const owner = allUsers().find((u) => u.role === "admin");
      if (first && owner && (!existing || existing === owner)) {
        first = false;
        const was = owner.email;
        owner.email = r.email;
        await updateUser(owner.id, { password: r.password, active: true, mustChange: true });
        destroyUserSessions(owner.id);
        console.log(`admin  ${r.email}  password set${was !== r.email ? ` (email changed from ${was})` : ""}`);
        continue;
      }
      first = false;
      if (existing) {
        if (existing.role === "client") throw new Error(`${r.email} is a client login; it cannot become an admin.`);
        const promoted = existing.role === "team";
        existing.role = "admin"; delete existing.member;
        await updateUser(existing.id, { password: r.password, active: true, mustChange: true, ...(r.name ? { name: r.name } : {}) });
        destroyUserSessions(existing.id);
        console.log(`admin  ${r.email}  ${promoted ? "changed from team to admin" : "password updated"}`);
      } else {
        await createUser({ role: "admin", extraAdmin: true, email: r.email, name: r.name || r.email.split("@")[0], password: r.password });
        console.log(`admin  ${r.email}  created`);
      }
    } else if (existing) {
      if (existing.role !== r.role) throw new Error(`${r.email} is already a ${existing.role} login, not ${r.role}.`);
      await updateUser(existing.id, { password: r.password, active: true, mustChange: true, ...(r.name ? { name: r.name, member: r.name } : {}) });
      destroyUserSessions(existing.id);
      console.log(`${r.role.padEnd(6)} ${r.email}  password updated`);
    } else {
      await createUser({ role: r.role, email: r.email, name: r.name || r.email.split("@")[0], member: r.name, password: r.password });
      console.log(`${r.role.padEnd(6)} ${r.email}  created`);
    }
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await flushWrites();
  process.exit();
}
