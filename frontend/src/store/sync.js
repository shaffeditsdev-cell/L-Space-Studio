// Keeps the admin's studio data in step with the server.
// - Changes are saved (debounced) as a whole document, tagged with the revision they started from.
// - Team members' small changes (task ticks, site diary notes) arrive as ops. They are replayed here and,
//   if the admin saved in between, by the server, so neither side loses work.
import { db, initStore, loadDoc, snapshot, setSaver, refresh } from "./db.js";
import { request, isSwitched, onSwitchedBack } from "../lib/auth.js";
import { toast } from "../lib/fx.js";

const savedSubs = new Set();
/** Calls f after every save that reached the server. Returns a function that stops it. */
export const onSaved = (f) => { savedSubs.add(f); return () => savedSubs.delete(f); };

let rev = 0, dirty = false, saving = false, timer = null, started = null;

/** Same logic as applyOp in backend/lib/studio.js. */
function applyOp(op) {
  const j = db.jobs.find((x) => x && x.id === op.job);
  if (!j) return;
  if (op.kind === "task") { const t = j.todo?.[op.k]; if (t && t.t === op.t) t.done = !!op.done; }
  else if (op.kind === "log") { j.log ||= []; if (!j.log.some((l) => l.id === op.entry.id)) j.log.unshift({ ...op.entry }); }
}

function schedule(ms = 700) { clearTimeout(timer); timer = setTimeout(flush, ms); }

async function flush() {
  if (saving || !dirty || isSwitched()) return; // waiting for the admin to sign in again
  saving = true; dirty = false;
  try {
    const res = await request("PUT", "/api/studio", { baseRev: rev, data: snapshot() });
    rev = Math.max(rev, res.rev);
    savedSubs.forEach((f) => f());
    if (res.merged?.length) { res.merged.forEach(applyOp); refresh(); }
  } catch (e) {
    if (e.status === 409) { toast("Updated on another device. Loading the latest…"); await reload(); }
    else if (isSwitched()) dirty = true; // the sign-in box explains it; saved again once they are back
    else if (e.status !== 401) {
      // Show why (the server's reason, or no connection), so a problem can be reported instead of retrying silently.
      dirty = true;
      console.error("Studio save failed", e.status, e.message, e.data);
      toast(e.status === 0 ? "Not saved yet: no connection. Retrying…" : `Not saved: ${e.message} (${e.status}). Retrying…`);
      schedule(e.status >= 400 && e.status < 500 ? 15000 : 5000);
    }
  } finally {
    saving = false;
    if (dirty) schedule();
  }
}

async function reload() {
  const s = await request("GET", "/api/studio");
  rev = s.rev; dirty = false;
  loadDoc(s.data);
  refresh();
}

async function poll() {
  if (dirty || saving || document.hidden || isSwitched()) return;
  try {
    const c = await request("GET", "/api/studio/changes?since=" + rev);
    if (dirty || saving) return; // a local edit started meanwhile; the server will merge on save
    if (c.reload) { if (c.rev !== rev) await reload(); return; }
    if (c.ops.length) { c.ops.forEach(applyOp); refresh(); }
    rev = Math.max(rev, c.rev);
  } catch { /* try again next time */ }
}

/** Loads the studio data for the admin. On the very first run, uploads this browser's old data (or the samples). */
export function startSync() {
  started ||= (async () => {
    const s = await request("GET", "/api/studio");
    rev = s.rev;
    setSaver(() => { dirty = true; schedule(); });
    initStore(s.data); // with no server data yet, this reads the old localStorage data or seeds the samples, then saves
    onSwitchedBack(() => { if (dirty) schedule(0); else poll(); });
    setInterval(poll, 20000);
    addEventListener("focus", poll);
    addEventListener("beforeunload", (e) => { if (dirty || saving) { flush(); e.preventDefault(); e.returnValue = ""; } });
  })().catch((e) => { started = null; throw e; });
  return started;
}

/** Saves pending changes now (before something on the server depends on them, such as linking a new project). */
export async function saveNow() {
  clearTimeout(timer);
  while (saving) await new Promise((r) => setTimeout(r, 100));
  await flush();
}
