// Overview: greeting, summary chips, four stat cards, lead pipeline bar, then attention / sites / quick actions.
import { ui, useStore, commit } from "../store/db.js";
import { go } from "../lib/nav.js";
import { toast, party } from "../lib/fx.js";
import { useAuth } from "../lib/auth.js";
import { JobTitle, Ring, Ico } from "../components/ui.jsx";
import { STAGES, K, rs, sum, dueIn, paid, today, short, isOpen, info, live, todo, pct } from "../lib/core.js";
import { newLead, newQuoteForm, newTask, openP, openL } from "../store/actions.jsx";

/** Tile-laying easter egg. */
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
const Card = ({ title, children, id }) => <section className="card ov-card" id={id}><h3 className="ov-h">{title}</h3>{children}</section>;

// Lead pipeline segments: [label, test, colour]
const FUNNEL = [
  ["New", (j) => isOpen(j) && j.stage == 0, "color-mix(in srgb,#1e2424 22%,#ffffff)"],
  ["In talks", (j) => isOpen(j) && j.stage > 0 && j.stage < 3, "var(--ink)"],
  ["Quoted", (j) => isOpen(j) && j.stage == 3, "color-mix(in srgb,#ee3482 45%,#ffffff)"],
  ["Won", (j) => j.stage >= 4, "#ee3482"],
];

export default function Home() {
  const { jobs, bills } = useStore();
  const { user } = useAuth();
  const col = sum(jobs, dueIn), got = sum(jobs, paid);
  const unpaid = bills.filter((b) => !b.paid), pay = sum(unpaid, (b) => b.a), out = sum(bills.filter((b) => b.paid), (b) => b.a);
  const overdue = unpaid.filter((b) => b.due && b.due < today()).length;
  const h = new Date().getHours(), first = String(user?.name || "").trim().split(/\s+/)[0] || "team";

  const alerts = [];
  unpaid.forEach((b) => { if (b.due && b.due <= today(5)) alerts.push([b.due < today() ? "Overdue" : "Due soon", `Pay ${short(b.v)} ${rs(b.a)}`, () => money("pay")]); });
  jobs.forEach((j, i) => {
    if (dueIn(j)) alerts.push(["Collect", `${short(j.name)} · ${rs(dueIn(j))} balance`, () => openP(i)]);
    if (isOpen(j) && info(j).next && info(j).next <= today()) alerts.push(["Follow up", `${short(j.name)} · ${info(j).space}`, () => openL(i)]);
    if (live(j)) todo(j).forEach((t) => { if (!t.done && t.due <= today(1)) alerts.push(["Task", `${t.t} · ${short(t.who)}`, () => openP(i)]); });
  });
  const act = jobs.map((j, i) => ({ j, i })).filter((x) => live(x.j));
  const funnel = FUNNEL.map(([t, f, c]) => [t, jobs.filter(f).length, c]);
  const leads = sum(funnel, (x) => x[1]), won = funnel[3][1];
  const quick = [["New lead", newLead, "leads"], ["New quote", newQuoteForm, "billing"], ["Scan bill", () => money("scan"), "camera"], ["Add task", () => newTask(), "task"]];
  const toLeads = (t) => { ui.lf = t == "Won" ? "Won" : "Open"; go("/leads"); };

  return <>
    <div className="ov-hello">
      <h2>{h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"}, <span>{first}</span></h2>
      <p className="m">{alerts.length ? `${alerts.length} ${alerts.length == 1 ? "thing needs" : "things need"} you today.` : "All clear. Nice work."}</p>
    </div>
    <div className="ov-chips">
      <button className="p ov-chip" onClick={() => go("/projects")}>{act.length} {act.length == 1 ? "site" : "sites"} in progress</button>
      <button className="on ov-chip ov-dark" onClick={() => document.getElementById("ov-attn")?.scrollIntoView({ behavior: "smooth" })}>{alerts.length} need attention</button>
    </div>

    <div className="ov-stats">
      <button className="hero ov-stat ov-pink" onClick={() => money("collect")}><small>To collect</small><b className="n">{K(col)}</b><small>{K(got)} received so far</small></button>
      <button className="hero ov-stat" onClick={() => money("pay")}><small>To pay vendors</small><b className="n">{K(pay)}</b><small>{overdue ? `${overdue} overdue` : unpaid.length ? "All on schedule" : "Nothing to pay"}</small></button>
      <button className="hero ov-stat ov-dark" onClick={() => money("profit")}><small>Cash in hand</small><b className="n">{K(got - out)}</b><small>{K(out)} paid out</small></button>
      <button className="hero ov-stat" onClick={() => toLeads("Won")}><small>Leads won</small><b className="n">{won} / {leads}</b><small>{leads - won} still open</small></button>
    </div>

    <Card title="Lead pipeline">
      <div className="ov-bar" role="img" aria-label={funnel.map(([t, n]) => `${t} ${n}`).join(", ")}>
        {leads ? funnel.map(([t, n, c]) => n ? <i key={t} style={{ width: `${(n / leads) * 100}%`, background: c }} /> : null) : null}
      </div>
      <div className="ov-legend">{funnel.map(([t, n, c]) => <button key={t} className="on ov-leg" onClick={() => toLeads(t)}><i className="ov-sw" style={{ background: c }} />{t} <b>{n}</b></button>)}</div>
    </Card>

    <div className="ov-grid">
      <Card title="Needs attention" id="ov-attn">
        <div className="list">{alerts.length ? alerts.slice(0, 8).map(([k, t, f], n) => <button key={n} onClick={f}><span className={`tag ${k == "Overdue" ? "Approved" : "Sent"}`}>{k}</span><span>{t}</span><span aria-hidden="true">→</span></button>) : <p className="m">Nothing needs attention right now.</p>}</div>
      </Card>
      <Card title="Sites in progress">
        <div className="list">{act.length ? act.map(({ j, i }) => <button key={i} onClick={() => openP(i)}><Ring p={pct(j)} /><span><JobTitle>{j.q?.title || j.place}</JobTitle><small style={{ display: "block" }}>{short(j.name)} · {STAGES[j.stage]}</small></span><span aria-hidden="true">→</span></button>) : <p className="m">{jobs.length ? "No active sites." : "No projects yet."}</p>}</div>
      </Card>
      <Card title="Quick actions">
        <div className="quick">{quick.map(([t, f, ic]) => <button key={t} onClick={() => f()}><Ico n={ic} /><b>+</b>{t}</button>)}</div>
        <small>Tile break</small>
        <Mosaic />
      </Card>
    </div>
  </>;
}
