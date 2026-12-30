// The studio's To do List: reminders with a date, a time and notes, shared by every admin.
// When one is due, it is sent once to every device that switched reminders on (lib/push.js).
import { jsonFile } from "./jsonFile.js";
import { newId } from "./studio.js";
import { okDay, okTime } from "./meetings.js";
import { sendToAdmins } from "./push.js";

const store = jsonFile("reminders.json", () => ({ items: [] }));
const LATE = 12 * 60 * 60e3; // after a restart, one missed longer ago than this is not sent any more
const fail = (message, status = 400, code = "bad_request") => Object.assign(new Error(message), { status, code });
const clean = (v, max) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, max);
/** Dates and times are India time, wherever the server runs. */
export const dueAt = (r) => Date.parse(`${r.date}T${r.time}:00+05:30`);

export const listReminders = () => store.get().items.map(({ sent, ...r }) => r);
export const findReminder = (id) => store.get().items.find((r) => r.id === id) || null;
const change = (id, f) => { let out; store.set({ items: store.get().items.map((r) => (r.id === id ? (out = f(r)) : r)) }); return out; };

function fields(b) {
  const f = { title: clean(b?.title, 160).replace(/\n/g, " "), date: b?.date, time: b?.time, notes: clean(b?.notes, 4000) };
  if (!f.title) throw fail("Write what to do");
  if (!okDay(f.date)) throw fail("Choose the date");
  if (!okTime(f.time)) throw fail("Choose the time");
  return f;
}
export function addReminder(u, b) {
  const r = { id: newId("rm_"), ...fields(b), by: u.name, at: new Date().toISOString(), done: "", sent: false };
  if (dueAt(r) < Date.now() - 60e3) r.sent = true; // written down after the fact: nothing to send
  store.set({ items: [...store.get().items, r] });
  return r;
}
export function editReminder(id, b) {
  const f = fields(b);
  return change(id, (r) => ({ ...r, ...f, sent: r.date === f.date && r.time === f.time ? r.sent : dueAt(f) < Date.now() - 60e3 }));
}
export const doneReminder = (id, on) => change(id, (r) => ({ ...r, done: on ? new Date().toISOString() : "" }));
export const removeReminder = (id) => store.set({ items: store.get().items.filter((r) => r.id !== id) });

const clock = (t) => { const h = +t.slice(0, 2); return `${h % 12 || 12}:${t.slice(3)} ${h < 12 ? "am" : "pm"}`; };
let busy = false;
/** Sends what is due. Marked as sent, and saved, before sending: a restart never repeats one. */
export async function sendDue(now = Date.now()) {
  if (busy) return;
  busy = true;
  try {
    const due = store.get().items.filter((r) => !r.sent && !r.done && dueAt(r) <= now);
    if (!due.length) return;
    const ids = new Set(due.map((r) => r.id));
    await store.set({ items: store.get().items.map((r) => (ids.has(r.id) ? { ...r, sent: true } : r)) });
    for (const r of due) if (now - dueAt(r) < LATE) await sendToAdmins({ title: r.title, body: [clock(r.time), r.notes.slice(0, 140)].filter(Boolean).join(" · "), url: "/todo", tag: r.id });
  } catch (e) { console.error("Reminders:", e.message); } finally { busy = false; }
}
export const startReminders = () => setInterval(sendDue, 20e3).unref();
