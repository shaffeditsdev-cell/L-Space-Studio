// Creates or updates logins from a list, one per line:   Role | email | password | name
//   Admin | hi@lspace.in | <password> | (anything)     -> the one admin gets this email and password (name kept)
//   Team  | basith@lspace.in | <password> | Basith      -> created, or its password and name updated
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
  for (const r of rows) {
    const existing = findByEmail(r.email);
    if (r.role === "admin") {
      const admin = allUsers().find((u) => u.role === "admin");
      if (existing && existing !== admin) throw new Error(`${r.email} already belongs to a ${existing.role} login.`);
      if (!admin) { await createUser({ role: "admin", email: r.email, name: "LSPACE Admin", password: r.password }); console.log(`admin  ${r.email}  created`); continue; }
      const was = admin.email;
      admin.email = r.email;
      await updateUser(admin.id, { password: r.password, active: true });
      destroyUserSessions(admin.id);
      console.log(`admin  ${r.email}  password set${was !== r.email ? ` (email changed from ${was})` : ""}`);
    } else if (existing) {
      if (existing.role !== r.role) throw new Error(`${r.email} is already a ${existing.role} login, not ${r.role}.`);
      await updateUser(existing.id, { password: r.password, active: true, ...(r.name ? { name: r.name, member: r.name } : {}) });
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
