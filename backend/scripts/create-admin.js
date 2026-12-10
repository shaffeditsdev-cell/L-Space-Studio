// Creates the one admin account, or resets its password.
//   npm run create-admin                 asks for email, name and password
//   npm run create-admin -- --reset      sets a new password for the existing admin
// The password is typed in the terminal (hidden) and stored only as a scrypt hash.
import readline from "node:readline";
import { allUsers, createUser, updateUser } from "../lib/users.js";
import { destroyUserSessions } from "../lib/sessions.js";
import { passwordProblem } from "../lib/passwords.js";
import { initStorage, flushWrites } from "../lib/storage.js";

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
const ask = (q) => new Promise((ok) => rl.question(q, ok));
function askHidden(q) {
  return new Promise((ok) => {
    const write = rl._writeToOutput;
    rl._writeToOutput = (s) => { if (s.includes(q)) write.call(rl, s); else if (s !== "\r\n" && s !== "\n") write.call(rl, "*"); };
    rl.question(q, (a) => { rl._writeToOutput = write; process.stdout.write("\n"); ok(a); });
  });
}

async function newPassword() {
  for (;;) {
    const a = await askHidden("Password: ");
    const p = passwordProblem(a);
    if (p) { console.log(p); continue; }
    if ((await askHidden("Repeat password: ")) !== a) { console.log("The passwords do not match."); continue; }
    return a;
  }
}

// The running server keeps accounts in memory and would overwrite a change made here, so it must be stopped first.
async function serverRunning() {
  try { const r = await fetch(`http://localhost:${process.env.PORT || 5000}/api/health`, { signal: AbortSignal.timeout(1500) }); return r.ok; }
  catch { return false; }
}

try {
  if (await serverRunning()) throw new Error("The backend is running. Stop it first (Ctrl+C in its terminal), run this again, then start the backend.");
  await initStorage();
  const admin = allUsers().find((u) => u.role === "admin");
  if (process.argv.includes("--reset")) {
    if (!admin) throw new Error("There is no admin account yet. Run without --reset.");
    console.log(`New password for ${admin.email}`);
    await updateUser(admin.id, { password: await newPassword() });
    destroyUserSessions(admin.id);
    console.log("Password changed. The admin is signed out everywhere.");
  } else {
    if (admin) throw new Error(`An admin already exists (${admin.email}). Use --reset to change its password.`);
    const email = await ask("Admin email: ");
    const name = await ask("Your name: ");
    const u = await createUser({ role: "admin", email, name, password: await newPassword() });
    console.log(`Admin ${u.email} created. Sign in at /studio-login.`);
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await flushWrites(); // make sure the account is saved (Supabase or disk) before exiting
  process.exit();
}
