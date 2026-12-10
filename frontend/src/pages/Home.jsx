import { ui, useStore, commit } from "../store/db.js";
import { go } from "../lib/nav.js";
import { toast, party } from "../lib/fx.js";
import { H2, JobTitle, Ring, Ico } from "../components/ui.jsx";
import { STAGES, K, rs, sum, dueIn, paid, today, short, isOpen, info, live, todo, pct } from "../lib/core.js";
import { newLead, newQuoteForm, newTask, openP, openL } from "../store/actions.jsx";

/** Tile-laying easter egg next to the greeting. */
function Mosaic() {
  const lay = (i) => {
    const on = !ui.laid.includes(i);
    ui.laid = on ? [...ui.laid, i] : ui.laid.filter((x) => x != i);
    commit();
    if (ui.laid.length == 16) { party(); toast("Floor finished. Beautiful work!"); setTimeout(() => { ui.laid = []; commit(); }, 1400); }
  };
  return <div className="mosaic" role="group" aria-label="Tile break: tap to lay tiles">
    {Array.from({ length: 16 }, (_, i) => <button key={i} aria-label={`Tile ${i + 1}`} aria-pressed={ui.laid.includes(i)} onClick={() => lay(i)} />)}
  </div>;
}

const money = (seg) => { ui.seg.money = seg; go("/money"); };

export default function Home() {
  const { jobs, bills } = useStore();
  const col = sum(jobs, dueIn), pay = sum(bills.filter((b) => !b.paid), (b) => b.a), got = sum(jobs, paid), out = sum(bills.filter((b) => b.paid), (b) => b.a), h = new Date().getHours();
  const alerts = [];
  bills.forEach((b) => { if (!b.paid && b.due && b.due <= today(5)) alerts.push([b.due < today() ? "Overdue" : "Due soon", `Pay ${short(b.v)} ${rs(b.a)}`, () => money("pay")]); });
  jobs.forEach((j, i) => {
    if (dueIn(j)) alerts.push(["Collect", `${short(j.name)} · ${rs(dueIn(j))} balance`, () => openP(i)]);
    if (isOpen(j) && info(j).next && info(j).next <= today()) alerts.push(["Follow up", `${short(j.name)} · ${info(j).space}`, () => openL(i)]);
    if (live(j)) todo(j).forEach((t) => { if (!t.done && t.due <= today(1)) alerts.push(["Task", `${t.t} · ${short(t.who)}`, () => openP(i)]); });
  });
  const act = jobs.map((j, i) => ({ j, i })).filter((x) => live(x.j));
  const quick = [["New lead", newLead, "leads"], ["New quote", newQuoteForm, "billing"], ["Scan bill", () => money("scan"), "camera"], ["Add task", () => newTask(), "task"]];
  const funnel = [["New", (j) => isOpen(j) && j.stage == 0], ["In talks", (j) => isOpen(j) && j.stage > 0 && j.stage < 3], ["Quoted", (j) => isOpen(j) && j.stage == 3], ["Won", (j) => j.stage >= 4]];

  return <>
    <div className="hello">
      <div><h2>{h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"}, team</h2><small>{alerts.length ? alerts.length + " things need you today" : "All clear. Nice work."}</small></div>
      <Mosaic />
    </div>
    <div className="quick">{quick.map(([t, f, ic]) => <button key={t} onClick={() => f()}><Ico n={ic} /><b>+</b>{t}</button>)}</div>
    <div className="tiles">
      <button className="hero" onClick={() => money("collect")}><small>To collect from clients</small><b className="n">{K(col)}</b><div className="meter"><i style={{ width: `${got + col ? (got / (got + col)) * 100 : 0}%` }} /></div><small>{K(got)} received so far</small></button>
      <button className="card tile" onClick={() => money("pay")}><small>To pay vendors</small><b className="n">{K(pay)}</b></button>
      <div className="card tile"><small>Cash in hand</small><b className="n">{K(got - out)}</b></div>
    </div>
    <H2>Needs attention</H2>
    <div className="card list">{alerts.length ? alerts.slice(0, 8).map(([k, t, f], n) => <button key={n} onClick={f}><span className={`tag ${k == "Overdue" ? "Approved" : "Sent"}`}>{k}</span><span>{t}</span><span>→</span></button>) : <p className="m">{jobs.length || bills.length ? "No pending payments or tasks." : "No recent activity."}</p>}</div>
    <H2>Sites in progress</H2>
    <div className="cards">{act.length ? act.map(({ j, i }) => <button key={i} className="card job" onClick={() => openP(i)}><span className="row" style={{ flexWrap: "nowrap" }}><Ring p={pct(j)} /><span style={{ flex: 1 }}><JobTitle>{j.q?.title || j.place}</JobTitle><small style={{ display: "block" }}>{short(j.name)} · {STAGES[j.stage]}</small></span></span></button>) : <p className="m">{jobs.length ? "No active sites." : "No projects yet."}</p>}</div>
    <H2>Lead pipeline</H2>
    <div className="funnel">{funnel.map(([t, f]) => <button key={t} onClick={() => { ui.lf = t == "Won" ? "Won" : "Open"; go("/leads"); }}><b>{jobs.filter(f).length}</b><small>{t}</small></button>)}</div>
  </>;
}
