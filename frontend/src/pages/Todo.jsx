// To do List: reminders with a date, a time and notes, shared by every admin. Upcoming by day, Past = what was ticked off.
import { useEffect, useState } from "react";
import { today } from "../lib/core.js";
import { toast } from "../lib/fx.js";
import { gap } from "../lib/biz.js";
import { DateIn, Ico } from "../components/ui.jsx";
import { Pills } from "../components/kit.jsx";
import { openSheet, closeSheet, confirmDelete } from "../components/Sheet.jsx";
import { useReminders, saveReminder, loadReminders, dueAt, clock, byTime, pushState, pushOn, pushOff } from "../lib/reminders.js";
import "../styles/meetings.css";

const full = (d) => new Date(d + "T00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", ...(d.slice(0, 4) != today().slice(0, 4) ? { year: "numeric" } : {}) }).replace(/^(\w+) /, "$1, ");
const dayName = (d) => { const n = gap(today(), d); return n == 0 ? "Today" : n == 1 ? "Tomorrow" : n == -1 ? "Yesterday" : ""; };
const span = (ms) => { const m = Math.max(1, Math.round(ms / 60e3)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ""}` : `${Math.round(m / 1440)} day${Math.round(m / 1440) == 1 ? "" : "s"}`; };
const nextHour = () => { const h = new Date().getHours() + 1; return h > 23 ? { date: new Date(Date.parse(today()) + 864e5).toISOString().slice(0, 10), time: "09:00" } : { date: today(), time: String(h).padStart(2, "0") + ":00" }; };
const run = async (f, ok) => { try { await f(); if (ok) toast(ok); } catch (e) { toast(e.message); loadReminders(); } };

/** New reminder, or r to change. The form stays open until the server has it. */
export function openReminder(r) {
  const start = r || nextHour();
  openSheet(function ReminderForm() {
    const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
    const save = async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(e.target));
      setBusy(true); setErr("");
      try { await saveReminder(r ? "PUT" : "POST", r ? "/" + encodeURIComponent(r.id) : "", d); closeSheet(); toast(r ? "Reminder changed" : `Reminder set for ${clock(d.time)}, ${dayName(d.date) || full(d.date)}`); }
      catch (x) { setErr(x.message); setBusy(false); }
    };
    return <><h2 style={{ marginTop: 0 }}>{r ? "Edit reminder" : "New reminder"}</h2>
      <form onSubmit={save}>
        <label>What to do<input name="title" required maxLength={160} defaultValue={r?.title} placeholder="Call the tile supplier" /></label>
        <div className="mt-two"><label>Date<DateIn name="date" value={start.date} required /></label><label>Time<input name="time" type="time" required defaultValue={start.time} /></label></div>
        <label>Notes (optional)<textarea name="notes" rows={4} maxLength={4000} defaultValue={r?.notes} /></label>
        {err && <p className="warn" role="alert">{err}</p>}
        <p className="row"><button type="button" onClick={closeSheet}>Cancel</button><button className="p" disabled={busy}>{busy ? "Saving…" : "Save"}</button></p>
      </form></>;
  }, r ? "Edit reminder" : "New reminder");
}

function Card({ r, now }) {
  const [busy, setBusy] = useState(false), left = dueAt(r) - now, path = "/" + encodeURIComponent(r.id);
  const tick = async (on) => { setBusy(true); await run(() => saveReminder("POST", path + "/done", { on }), on ? "Done" : "Back in Upcoming"); setBusy(false); };
  const del = () => confirmDelete({ title: "Delete reminder?", text: r.title, onYes: () => run(() => saveReminder("DELETE", path), "Reminder deleted") });
  return <article className="card td-card">
    <p className="td-time"><b>{clock(r.time)}</b>{!r.done && <span className={"td-tag" + (left <= 0 ? " late" : "")}>{left > 0 ? "In " + span(left) : left > -60e3 ? "Now" : span(-left) + " late"}</span>}</p>
    <h3>{r.title}</h3>
    {r.notes && <p className="mt-text">{r.notes}</p>}
    <small>Added by {r.by}{r.done ? ` · Done ${new Date(r.done).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}</small>
    <button type="button" className={"td-main" + (r.done ? "" : " p")} disabled={busy} onClick={() => tick(!r.done)}>{r.done ? "Not done yet" : "Mark as done"}</button>
    <div className="mt-two"><button type="button" onClick={() => openReminder(r)}>Edit</button><button type="button" className="mt-del" onClick={del}>Delete</button></div>
  </article>;
}

const WHY = { none: "This browser cannot show reminders when the app is closed. They still show while it is open.", blocked: "Notifications are blocked for this app. Allow them in this device's settings, then come back.", install: "To get reminders on an iPhone or iPad, add the app first: tap Share, then Add to Home Screen, and open it from there." };
function Alerts() {
  const [s, setS] = useState(""), [busy, setBusy] = useState(false);
  const look = () => pushState().then(setS, () => setS("none"));
  useEffect(() => { look(); }, []);
  if (!s) return null;
  const flip = async (f, ok) => { setBusy(true); await run(f, ok); await look(); setBusy(false); };
  return <div className="card td-push">{s == "on" ? <><span>Reminders are on for this device.</span><button type="button" disabled={busy} onClick={() => flip(pushOff, "Reminders are off on this device")}>Turn off</button></>
    : s == "off" ? <><span>Get a notification here when a reminder is due, even with the app closed.</span><button type="button" className="p" disabled={busy} onClick={() => flip(pushOn, "Reminders are on for this device")}>{busy ? "Turning on…" : "Turn on reminders"}</button></>
    : <span>{WHY[s]}</span>}</div>;
}

export default function Todo() {
  const { items, err } = useReminders(), [tab, setTab] = useState("up"), [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 20e3); return () => clearInterval(t); }, []);
  if (!items) return err ? <div className="card"><p>{err}</p><button className="p" onClick={loadReminders}>Try again</button></div> : <p className="m pulse">Loading…</p>;
  const l = items.filter((r) => !r.done == (tab == "up")).sort(byTime), days = new Map();
  if (tab != "up") l.reverse();
  l.forEach((r) => days.has(r.date) ? days.get(r.date).push(r) : days.set(r.date, [r]));
  return <div className="td">
    <div className="row td-top"><Pills label="Show" value={tab} list={[["up", "Upcoming"], ["past", "Past"]]} onChange={setTab} /><button className="p" onClick={() => openReminder()}>+ New reminder</button></div>
    <Alerts />
    {!l.length && <div className="card td-none"><Ico n="task" /><b>{tab == "up" ? "Nothing to do right now" : "Nothing here yet"}</b><span className="m">{tab == "up" ? "Add a reminder with a date, a time and notes." : "Reminders you mark as done move here."}</span></div>}
    <div>{[...days].map(([d, x]) => <section key={d}><h2 className="td-day">{dayName(d) ? <>{dayName(d)} <small>{full(d)}</small></> : full(d)}</h2><div className="td-grid">{x.map((r) => <Card key={r.id} r={r} now={now} />)}</div></section>)}</div>
    <p className="m">Every LSPACE admin sees this list. Clients never do.</p>
  </div>;
}
