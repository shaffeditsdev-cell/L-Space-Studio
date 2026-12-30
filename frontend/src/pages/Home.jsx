// Overview: the day-to-day view. Today (what needs you), Planner (this week and results), Pipeline (where everything
// stands) and Team (who is in and how much they have). Works come from schedules, tasks from projects, calls from leads.
import { db, ui, useStore, commit, refresh } from "../store/db.js";
import { go } from "../lib/nav.js";
import { saveFile, toast } from "../lib/fx.js";
import { useAuth } from "../lib/auth.js";
import { Ico, DateIn } from "../components/ui.jsx";
import { Box, None, Line, Few, Tabs, Pills, Track, Stat, Lines, Spark, openList, openWorks, WorkLine } from "../components/kit.jsx";
import { today, short, rs, K, sum, dmy, isOpen as openLead, info, calc, okDoc, titleOf, payments, live, status, LS } from "../lib/core.js";
import { newLead, newQuoteForm, newTask } from "../store/actions.jsx";
import { overall } from "../lib/schedule.js";
import { works, tasks, calls, everything, isOpen, lateNow, dueNow, byDue, plus, gap, monday, shortDay, longDay, moRange, count, KINDS, GROUPS, typeOf, isIn, attention, yv, csv } from "../lib/biz.js";
import { useReminders, dueAt, clock, byTime } from "../lib/reminders.js";
import { openReminder } from "./Todo.jsx";
import { Members, openMember } from "./Team.jsx";

const set = (k, v) => { ui[k] = v; refresh(); };
const dayName = () => new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }).replace(/^(\w+) /, "$1, ");
const STATES = ["Not started", "On site", "Late", "Completed"];
const jobList = (f) => () => db.jobs.map((j, i) => ({ j, i })).filter((x) => f(x.j)).map(({ j, i }) => ({ t: short(j.name), s: [info(j).space, status(j)].filter(Boolean).join(" · "), go: j.stage >= 4 ? "/projects/" + i : "/leads/" + i }));
const quotes = (f) => () => db.jobs.map((j, i) => ({ j, i })).filter((x) => x.j.q && f(x.j)).map(({ j, i }) => ({ t: titleOf(j), s: short(j.name) + " · " + j.q.no, v: K(calc(okDoc(j.q)).t), go: "/quotations/" + i }));
const Legend = ({ rows }) => <div className="k-legend">{rows.map(([t, c, list]) => <button key={t} onClick={() => openWorks(t, list)}><i className={c} />{t} <b>{list().length}</b></button>)}</div>;

/* ---------- Today ---------- */
function updates() {
  const t = today(), l = [];
  db.jobs.forEach((j, i) => {
    const n = titleOf(j);
    payments(j).forEach((p) => p.date && l.push({ d: p.date, t: p.refund ? `${rs(-p.amount)} refunded for ${n}` : `${rs(yv(p))} received for ${n}`, s: [short(j.name), p.mode].filter(Boolean).join(", "), go: "/projects/" + i + "?tab=Billing" }));
    if (j.q) l.push({ d: j.q.date, t: "Quotation for " + n, s: j.stage >= 4 ? "Approved" : j.stage == 3 ? "Sent" : "Draft", go: "/quotations/" + i });
    if (j.added) l.push({ d: j.added, t: "New lead, " + short(j.name), s: info(j).space, go: "/leads/" + i });
    (j.log || []).forEach((x) => x.site && l.push({ d: x.d, t: x.t, s: "Site diary, " + n, go: "/projects/" + i + "?more=1" }));
  });
  db.bills.forEach((b) => l.push({ d: b.scanned || b.date, t: "Bill added, " + short(b.name || b.what || b.v || "no name"), s: (db.jobs[b.job] ? titleOf(db.jobs[b.job]) : "Office") + (+b.a > 0 ? ", " + rs(b.a) : ""), go: "/money?tab=" + (+b.a > 0 ? "pay" : "scan") }));
  return l.filter((x) => x.d && x.d <= t).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 5);
}
function Today() {
  const t = today(), w = works(), late = lateNow(), due = dueNow(), on = w.filter((x) => x.st == "On site" || x.st == "Late"), avg = on.length ? Math.round(sum(on, (x) => x.pct) / on.length) : 0, need = attention(), news = updates();
  const paidToday = () => db.jobs.flatMap((j, i) => payments(j).filter((p) => p.date == t).map((p) => ({ t: titleOf(j), s: p.mode, v: rs(yv(p)), go: "/projects/" + i + "?tab=Billing" })));
  const rows = [["Works and tasks due today", () => dueNow().filter((x) => x.k != "call")], ["Works starting today", () => works().filter((x) => x.from == t)], ["Lead calls due today", () => dueNow().filter((x) => x.k == "call")]];
  const { items, waiting } = useReminders(), todo = (items || []).filter((r) => !r.done && r.date <= t).sort(byTime);
  const replies = waiting.map((w) => ({ ...w, i: db.jobs.findIndex((j) => j.id == w.jobId) })).filter((w) => w.i >= 0);
  return <div className="k-cols">
    <div>
      {replies.length > 0 && <Box title="New comments on minutes" side={String(sum(replies, (w) => w.n))}><Few n={5}>{replies.map((w) => <Line key={w.id} t={w.title} s={titleOf(db.jobs[w.i])} v={w.n + " new"} onClick={() => go(`/projects/${w.i}?tab=Minutes`)} />)}</Few></Box>}
      <Box title="To do today" side={<button className="k-link" onClick={() => go("/todo")}>Open list</button>}>{todo.length ? <Few n={5}>{todo.map((r) => <Line key={r.id} t={r.title} s={r.notes.split("\n")[0].slice(0, 90)} v={r.date < t ? "Was due " + shortDay(r.date) : clock(r.time)} bad={dueAt(r) <= Date.now()} onClick={() => go("/todo")} />)}</Few> : <None>No reminders for today.</None>}</Box>
      <Box title="Needs attention" side={late.length > 0 && <span className="bad">{late.length} late</span>}>
        {late.length + due.length ? <div className="k-rail"><Few n={8}>{[...late, ...due].map((x, i) => <WorkLine key={i} x={x} />)}</Few></div> : <None>No late works, tasks or calls.</None>}
      </Box>
      {need.length > 0 && <Box title="Money and handovers" side={String(need.length)}><Few n={5}>{need.map((x, i) => <Line key={i} t={x.title} s={x.text} v="" onClick={() => go(x.go)} />)}</Few></Box>}
      <Box title="Today" side={<span className="k-live">LIVE</span>}>
        <button className="k-hero" onClick={() => openWorks("Works open at your sites", () => works().filter((x) => x.st == "On site" || x.st == "Late"))}><span className="k-n">{on.length}</span><small>{on.length == 1 ? "work" : "works"} open at your sites today ›</small><Track p={avg} /></button>
        <p className="m">{on.length ? avg + "% done on average" : "No work is open today"}</p>
        {rows.map(([n, f]) => <button key={n} className="k-kv" onClick={() => openWorks(n, f)}><span>{n}</span><b>{f().length} ›</b></button>)}
        <button className="k-kv" onClick={() => openList("Payments received today", paidToday)}><span>Payments received today</span><b>{paidToday().length} ›</b></button>
      </Box>
    </div>
    <div>
      <Box title="Who's in today" side={`${db.team.filter(isIn).length} of ${db.team.length} are in`}><Members /></Box>
      <Box title="Recent updates">{news.length ? news.map((x, i) => <Line key={i} t={x.t} s={x.s} v={x.d == t ? "Today" : gap(x.d, t) + "d ago"} onClick={() => go(x.go)} />) : <None>No updates yet.</None>}</Box>
      <Box title="Quick actions"><div className="quick">{[["New lead", newLead, "leads"], ["New quote", newQuoteForm, "billing"], ["Scan bill", () => go("/money?tab=scan"), "camera"], ["Add task", () => newTask(), "task"], ["Set reminder", () => openReminder(), "alert"]].map(([n, f, ic]) => <button key={n} onClick={() => f()}><Ico n={ic} />{n}</button>)}</div></Box>
    </div>
  </div>;
}

/* ---------- Planner ---------- */
const perDay = (mode, from, n) => { const m = {}; for (const w of works()) if (mode == "Finished" ? !isOpen(w) : w.pct > 0 || !isOpen(w)) { const d = mode == "Finished" ? w.due : w.from; m[d] = (m[d] || 0) + 1; } return Array.from({ length: n }, (_, i) => m[plus(from, i)] || 0); };
const leadDays = (from, n) => Array.from({ length: n }, (_, i) => db.jobs.filter((j) => j.added == plus(from, i)).length);
const add = (l) => sum(l, (v) => v);
async function saveWorks() {
  const rows = [["Work", "Type", "Project", "Given to", "From", "Due", "Done %", "Status"], ...everything().map((x) => [x.n, x.k == "work" ? x.kind : x.k == "task" ? "Task" : "Lead call", x.p, short(x.who || ""), x.from, x.due, x.pct, x.st])];
  try { await saveFile(new Blob([csv(rows)], { type: "text/csv" }), "LSPACE works.csv"); toast("Works exported"); } catch (e) { toast("Not saved. Try again"); }
}
function Planner() {
  const t = today(), m = monday(), sel = ui.oday && ui.oday >= m && ui.oday <= plus(m, 6) ? ui.oday : t, all = everything().filter(isOpen), late = lateNow(), w = works();
  const n = ui.oper, a = plus(t, 1 - n), a0 = plus(a, -n), fin = perDay("Finished", a, n), nl = leadDays(a, n), open = w.filter(isOpen), lw = w.filter((x) => x.st == "Late").sort(byDue), done = w.length - open.length;
  const mode = ui.ow, now = perDay(mode, a, n), was = perDay(mode, a0, n), inMode = () => works().filter((x) => (mode == "Finished" ? !isOpen(x) : x.pct > 0) && (mode == "Finished" ? x.due : x.from) >= a && (mode == "Finished" ? x.due : x.from) <= t);
  const Bar = ({ name, l, onClick }) => { const d = l.filter((x) => !isOpen(x)).length, late = l.filter((x) => x.st == "Late").length; return <button className="k-bar" onClick={onClick}><span>{name}</span><Track p={l.length ? (d / l.length) * 100 : 0} /><span>{d}/{l.length}{late > 0 && <span className="bad"> · {late} late</span>}</span></button>; };
  return <>
    <h2>This week</h2>
    <div className="k-cols">
      <Box title="1. Carry over" side={late.length > 0 && <span className="bad">clear first</span>}>{late.length ? <div className="k-rail"><Few n={8}>{late.map((x, i) => <WorkLine key={i} x={x} />)}</Few></div> : <None>Nothing is late.</None>}</Box>
      <Box title="2. Deadlines by day" side={`${shortDay(m)} to ${shortDay(plus(m, 6))}`}>
        <div className="k-days" role="group" aria-label="Day">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => { const x = plus(m, i), c = all.filter((y) => y.due == x).length; return <button key={d} className={"k-day" + (x == t ? " now1" : "")} aria-pressed={x == sel} aria-label={`${longDay(x)}, ${c} due`} onClick={() => set("oday", x)}><small>{d}</small><b>{+x.slice(8)}</b><small>{c ? c + " due" : "–"}</small></button>; })}</div>
        <p><b>{sel == t ? "Today" : longDay(sel)}</b></p>
        {all.filter((x) => x.due == sel).map((x, i) => <WorkLine key={i} x={x} />)}{!all.some((x) => x.due == sel) && <None>Nothing due on this day.</None>}
      </Box>
    </div>
    <Box title="3. Ready to plan" side="not yet scheduled"><div className="k-grid">{[["Site visits to book", jobList((j) => openLead(j) && j.stage < 2)], ["Quotations to write", jobList((j) => openLead(j) && j.stage == 2 && !j.q)], ["Draft quotations to send", quotes((j) => j.stage < 3 && !j.lost)]].map(([n, f]) => <Stat key={n} n={f().length} t={n} on={f().length > 0} onClick={() => openList(n, f)} />)}</div></Box>
    <div className="row"><h2>Results, last {n} days</h2><span className="row"><Pills label="Period" value={n} list={[[7, "7 days"], [30, "30 days"], [90, "90 days"]]} onChange={(v) => set("oper", v)} /><button onClick={saveWorks}>↓ CSV</button></span></div>
    <div className="k-tiles">
      <button className="k-tile pk" onClick={() => openWorks("Works finished", () => works().filter((x) => !isOpen(x) && x.due >= a && x.due <= t))}><span>Works finished</span><span className="k-osp"><b>{add(fin)}</b><Spark a={fin} /></span><small>{add(perDay("Finished", a0, n))} in the {n} days before</small></button>
      <button className="k-tile ch" onClick={() => openList("New leads", jobList((j) => j.added >= a))}><span>New leads</span><span className="k-osp"><b>{add(nl)}</b><Spark a={nl} /></span><small>{add(leadDays(a0, n))} in the {n} days before</small></button>
      <button className="k-tile" onClick={() => openWorks("Open works", () => works().filter(isOpen))}><span>Open works</span><b>{open.length}</b><Track p={w.length ? (done / w.length) * 100 : 0} /><small>{w.length ? Math.round((done / w.length) * 100) : 0}% of all works finished</small></button>
      <button className="k-tile" onClick={() => openWorks("Late works", () => works().filter((x) => x.st == "Late"))}><span>Late works</span><b className={lw.length ? "bad" : ""}>{lw.length}</b><small>{lw.length ? `Oldest is ${count(gap(lw[0].due, t), "day")} late` : "Everything is on time"}</small></button>
    </div>
    <Box title="Work over time" side={<Pills label="Show" value={mode} list={["Finished", "Started"]} onChange={(v) => set("ow", v)} />}>
      <button className="k-hero" onClick={() => openWorks("Works " + mode.toLowerCase(), inMode)}><span className="k-n">{add(now)}</span><small>works {mode.toLowerCase()} ›</small></button>
      <p className="k-key"><span><i className="k-inc" />Last {n} days</span><span><i className="k-exp" />The {n} days before</span></p>
      <Lines now={now} was={was} from={a} label={"Works " + mode.toLowerCase()} unit={mode.toLowerCase()} />
    </Box>
    <div className="k-cols">
      <Box title="By project">{db.jobs.some((j) => j.sch) ? db.jobs.map((j, i) => j.sch && !j.closed && <Bar key={i} name={titleOf(j)} l={w.filter((x) => x.i == i)} onClick={() => go("/schedule/" + i)} />) : <None>No schedules yet.</None>}</Box>
      <Box title="By type of work">{KINDS.map((k) => <Bar key={k} name={k} l={w.filter((x) => x.kind == k)} onClick={() => openWorks(k, () => works().filter((x) => x.kind == k))} />)}</Box>
    </div>
    <p className="m">Finished and started works are counted on their schedule dates.</p>
  </>;
}

/* ---------- Pipeline ---------- */
function Pipeline() {
  const w = works(), by = (f, s) => () => works().filter((x) => (!f || x.kind == f) && x.st == s), first = KINDS.find((k) => w.some((x) => x.kind == k && x.st == "Late"));
  const Acc = ({ t, n, tiles, children, open }) => <details className="k-box" open={open}><summary className="k-head"><h2>{t}</h2><span className="k-side">{n ? n + " active" : "Nothing active"}</span></summary><div className="k-grid">{tiles}</div>{children}</details>;
  const leads = db.jobs.map((j, i) => ({ j, i })).filter((x) => openLead(x.j)).sort((a, b) => String(info(a.j).next || "9").localeCompare(String(info(b.j).next || "9"))), qs = db.jobs.map((j, i) => ({ j, i })).filter((x) => x.j.q && x.j.stage < 4 && !x.j.lost), t = today();
  return <>
    <Box title="Overall pipeline" side="all works">{w.length ? <div className="k-stack" role="img" aria-label={STATES.map((s) => `${s} ${by("", s)().length}`).join(", ")}>{STATES.map((s, i) => <i key={s} className={"c" + i} style={{ flex: by("", s)().length }} />)}</div> : <None>No works yet. Add a schedule to a project.</None>}<Legend rows={STATES.map((s, i) => [s, "c" + i, by("", s)])} /></Box>
    <div className="k-cols"><div>
      <Acc t="Leads" n={leads.length} tiles={LS.map((s) => { const f = jobList((j) => status(j) == s); return <Stat key={s} n={f().length} t={s} on={f().length > 0} onClick={() => openList("Leads: " + s.toLowerCase(), f)} />; })}>
        <Few n={6}>{leads.map(({ j, i }) => <Line key={i} t={short(j.name)} s={[info(j).space, status(j)].filter(Boolean).join(" · ")} v={!info(j).next ? "No date" : info(j).next < t ? "Was due " + shortDay(info(j).next) : info(j).next == t ? "Today" : shortDay(info(j).next)} bad={info(j).next && info(j).next < t} onClick={() => go("/leads/" + i)} />)}</Few></Acc>
      <Acc t="Quotations" n={qs.length} tiles={[["Draft", (j) => j.stage < 3 && !j.lost], ["Sent", (j) => j.stage == 3 && !j.lost], ["Approved", (j) => j.stage >= 4]].map(([s, f]) => <Stat key={s} n={quotes(f)().length} t={s} on={quotes(f)().length > 0} onClick={() => openList("Quotations: " + s.toLowerCase(), quotes(f))} />)}>
        <Few n={6}>{qs.map(({ j, i }) => { const old = j.stage == 3 && j.q.expiry && j.q.expiry < t; return <Line key={i} t={titleOf(j)} s={`${short(j.name)} · ${K(calc(okDoc(j.q)).t)}`} v={old ? "Expired" : j.stage == 3 ? "Sent" : "Draft"} bad={old} onClick={() => go("/quotations/" + i)} />; })}</Few></Acc>
      <Acc t="Designs" n={db.decks.length} tiles={null}><Few n={6}>{db.decks.map((d, i) => <Line key={d.id || i} t={d.title} s={[short(d.client || ""), d.place].filter(Boolean).join(" · ")} v="Open" onClick={() => go("/designs/" + i)} />)}</Few></Acc>
    </div><div>
      {KINDS.map((k) => { const o = w.filter((x) => x.kind == k && (x.st == "Late" || x.st == "On site")).sort(byDue); return <Acc key={k} t={k} n={o.length} open={k == first} tiles={STATES.map((s) => { const f = by(k, s); return <Stat key={s} n={f().length} t={s} on={f().length > 0} onClick={() => openWorks(`${k}: ${s.toLowerCase()}`, f)} />; })}><Few n={6}>{o.map((x, i) => <WorkLine key={i} x={x} />)}</Few></Acc>; })}
    </div></div>
  </>;
}

/* ---------- Team ---------- */
function Team() {
  const m = monday(), t = today(), r = { Today: [t, t], "This week": [m, plus(m, 6)], "This month": moRange(t.slice(0, 7)), Custom: [ui.tfrom || plus(t, -29), ui.tto || t] }[ui.tper];
  const who = ui.twho, okWho = (x) => !who || (who == "none" ? !x.who : GROUPS.some(([g, n]) => g == who && n == x.who) || db.team.some((p) => p.n == x.who && (p.n == who || typeOf(p) == who)));
  const inP = () => everything().filter((x) => !r || (x.due && x.due >= r[0] && x.due <= r[1])), mine = () => inP().filter(okWho), W = (s) => () => mine().filter((x) => x.k != "call" && (!s || x.st == s)), C = () => mine().filter((x) => x.k == "call");
  const cap = 10, ppl = db.team.filter((p) => !who || p.n == who || typeOf(p) == who).map((p) => ({ p, open: everything().filter((x) => x.who == p.n && isOpen(x)).length })).sort((a, b) => b.open - a.open), none = () => inP().filter((x) => x.k != "call" && !x.who && isOpen(x));
  return <div className="k-cols">
    <Box title="Who's in today" side={`${db.team.filter(isIn).length} of ${db.team.length} are in`}><Members /></Box>
    <Box title="Team load">
      <Pills label="Period" value={ui.tper} list={["All time", "Today", "This week", "This month", "Custom"]} onChange={(v) => set("tper", v)} />
      {ui.tper == "Custom" && <div className="grid"><label>From<DateIn value={r[0]} onCommit={(v) => set("tfrom", v)} /></label><label>To<DateIn value={r[1]} onCommit={(v) => set("tto", v)} /></label></div>}
      <label>Team member<select value={who} onChange={(e) => set("twho", e.target.value)}><option value="">Everyone</option>{GROUPS.map(([g, n]) => <option key={g} value={g}>All {n.toLowerCase()}</option>)}<option value="none">Not given yet</option>{db.team.map((p) => <option key={p.id || p.n} value={p.n}>{short(p.n)}</option>)}</select></label>
      <div className="k-grid">{[["Works assigned", W()], ["On site now", W("On site")], ["Completed", W("Completed")], ["Not started", W("Not started")], ["Late works", W("Late")], ["Lead calls", C]].map(([n, f]) => <Stat key={n} n={f().length} t={n} on={n == "On site now" && f().length > 0} bad={n == "Late works" && f().length > 0} onClick={() => openWorks(n, f)} />)}</div>
      {GROUPS.map(([g, n]) => { const l = ppl.filter((x) => typeOf(x.p) == g); return l.length > 0 && <div key={g}><p className="k-group">{n}<span>{count(sum(l, (x) => x.open), "open item")}</span></p>{l.map(({ p, open }) => <button key={p.id || p.n} className="k-bar" onClick={() => openMember(p)}><span>{short(p.n)}<small style={{ display: "block" }}>{[p.r, p.job].filter(Boolean).join(" · ")}</small></span><Track p={(open / cap) * 100} /><span>{open} open</span></button>)}</div>; })}
      {none().length > 0 && <Line t="Not given yet" s="Works with nobody on them" v={count(none().length, "open work")} onClick={() => openWorks("Not given yet", none)} />}
      <p className="m">Works, tasks and calls are counted by their due date. The bar is full at {cap} open items.</p>
    </Box>
  </div>;
}

const TABS = { Today, Planner, Pipeline, Team };
export default function Home() {
  useStore();
  const { user } = useAuth(), late = lateNow().length, need = [...lateNow(), ...dueNow()].length, h = new Date().getHours(), first = String(user?.name || "").trim().split(/\s+/)[0] || "LSPACE", Tab = TABS[ui.ot] || Today;
  return <>
    <h2 className="k-hi">Good {h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"}, {first}</h2>
    <p className="k-sub">{dayName()} · <button className="k-link" onClick={() => openWorks("Needs you today", () => [...lateNow(), ...dueNow()])}>{need} {need == 1 ? "thing needs" : "things need"} you today</button></p>
    {late > 0 && <button className="k-late" onClick={() => openWorks("Overdue now", lateNow)}>{late} overdue</button>}
    <Tabs label="Overview" value={ui.ot} list={Object.keys(TABS)} onChange={(v) => set("ot", v)} />
    <Tab />
  </>;
}
