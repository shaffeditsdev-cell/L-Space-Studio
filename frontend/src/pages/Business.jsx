// The Summary, Income and Expenses tabs of Business, with history and closed months.
import { db, ui, commit, refresh } from "../store/db.js";
import { go } from "../lib/nav.js";
import { toast, saveFile } from "../lib/fx.js";
import { Box, None, Line, Few, Pills, Breakup, openList } from "../components/kit.jsx";
import { openForm, openSheet, closeSheet, ask } from "../components/Sheet.jsx";
import { Inp, Opt } from "../components/formFields.jsx";
import { offerUndo } from "../lib/undo.js";
import { today, rs, r2, sum, short, titleOf, dueIn, isOpen as openLead, calc, okDoc } from "../lib/core.js";
import { overall } from "../lib/schedule.js";
import { profit, perRange, moOf, moRange, moName, inR, longDay, shortDay, neg, count, attention, winRate, works, COSTS, officeCosts, recNow, setRec, countedBills, billNet, billDay, paysOf, yv, typeOf, nextPay, expText, lockd, lockMsg, log, restoreIt, newId, csv } from "../lib/biz.js";
import { dateStop, costForm } from "../store/actions.jsx";
import { newPayment } from "./Payments.jsx";

const bz = () => (ui.bz.m ||= today().slice(0, 7), ui.bz);
export const range = () => perRange(bz().per, bz().m);
const yr = (m) => new Date(+m.slice(0, 4), m.slice(5, 7) - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
export const perName = () => { if (bz().per == "1") return moName(bz().m); const [a, b] = range(); return `${yr(a)} to ${yr(b)}`; };

export function Period() {
  const b = bz(), now = today().slice(0, 7), put = (o) => { Object.assign(ui.bz, o); refresh(); };
  return <><Pills label="Period" value={b.per} list={[["1", "Month"], ["3", "3M"], ["6", "6M"], ["9", "9M"], ["12", "12M"], ["fy", "Year"]]} onChange={(per) => put({ per })} />
    <div className="k-per">{b.per == "1" && <button aria-label="Month before" onClick={() => put({ m: moOf(b.m, -1) })}>‹</button>}<b>{perName()}</b>{b.per == "1" && <button aria-label="Next month" disabled={b.m >= now} onClick={() => put({ m: moOf(b.m, 1) })}>›</button>}</div></>;
}
const openBreakup = (title, x, label) => openSheet(() => <><div className="row"><h2 style={{ margin: 0 }}>{title}</h2><button onClick={closeSheet}>Close</button></div><Breakup x={x()} label={label} /><p className="m">All before GST, counting only what is entered here.{x().none ? ` ${count(x().none, "project")} ha${x().none == 1 ? "s" : "ve"} no "costs still to come" filled in, so the real figure may be lower.` : ""}</p></>, title);

/* ---------- Summary ---------- */
const fy = (m) => +m.slice(0, 4) - (+m.slice(5) < 4 ? 1 : 0);
function firstMonth() { const l = [...db.jobs.flatMap((j) => [...paysOf(j).map((p) => p.date), ...(j.costs || []).map((c) => c.d)]), ...db.bills.map(billDay), ...db.office.costs.map((c) => c.d), ...db.office.rec.map((x) => x.from + "-01")].filter(Boolean).sort(); return (l[0] || today()).slice(0, 7); }
function spans() {
  const f = firstMonth(), now = today().slice(0, 7), l = [];
  if (ui.bz.span == "Years") for (let y = fy(now); y >= fy(f) && l.length < 6; y--) l.push({ n: `April ${y} to March ${y + 1}`, s: `${y}-${String(y + 1).slice(2)}`, r: [y + "-04-01", y + 1 + "-03-31"] });
  else for (let m = now; m >= f && l.length < 12; m = moOf(m, -1)) l.push({ n: moName(m), s: moName(m).slice(0, 3), r: moRange(m) });
  return l.map((x) => ({ ...x, p: profit(null, "now", x.r) }));
}
export function Summary({ setTab }) {
  const r = range(), x = profit(null, "now", r), f = profit(null, "full"), l = spans(), top = Math.max(1, ...l.flatMap((m) => [m.p.net, m.p.cost])), h = (v) => ({ height: v > 0 ? Math.max(2, (v / top) * 100) + "%" : 0 }), need = attention(), w = winRate(), leads = db.jobs.filter(openLead), fresh = db.jobs.filter((j) => inR(j.added || "", r)).length;
  return <div className="k-cols"><div>
    <Box title={x.v < 0 ? "Loss" : "Profit"} side={perName()}>
      <button className="k-hero" onClick={() => openBreakup("Profit, " + perName(), () => profit(null, "now", r), "Profit")}><b className={"k-big" + (x.v < 0 ? " bad" : "")} style={{ display: "block" }}>{neg(x.v)}</b><small>{!x.net && !x.cost ? "Nothing recorded for this period." : !x.net ? "No money came in, only expenses." : x.v < 0 ? "More went out than came in." : `${x.m}% of income.`} See breakup ›</small></button>
      <div className="k-grid two">{[["Income", x.net, "k-inc", "income"], ["Expenses", x.cost, "k-exp", "expenses"]].map(([n, v, c, t]) => <button key={n} className="k-stat" onClick={() => setTab(t)}><b>{neg(v)}</b><span className="k-key"><span><i className={c} />{n}</span></span></button>)}</div>
      <Line t="Expected profit" s="When every approved job is finished and paid" v={neg(f.v)} bad={f.v < 0} onClick={() => openBreakup("Expected profit", () => profit(null, "full"), "Expected profit")} />
      {need.length > 0 && <Line t="Needs your attention" s={need[0].title + (need.length > 1 ? `, and ${need.length - 1} more` : "")} v={need.length} bad onClick={() => openList("Needs your attention", () => attention().map((a) => ({ t: a.title, s: a.text, go: a.go, v: "" })))} />}
    </Box>
    <Box title="Leads" side={perName()}>
      <div className="k-grid two"><button className="k-stat" onClick={() => go("/leads")}><b>{fresh}</b><span>New leads</span></button><button className="k-stat" onClick={() => go("/leads")}><b>{w.r == null ? "–" : w.r + "%"}</b><span>{w.n ? `Win rate, ${w.w} won of ${w.n} so far` : "None won or lost yet"}</span></button></div>
      <Line t="Open leads" v={leads.length} onClick={() => { ui.lf = "Open"; go("/leads"); }} />
    </Box>
  </div><div>
    <Box title="Over time" side={<Pills label="Show" value={ui.bz.span} list={["Months", "Years"]} onChange={(v) => { ui.bz.span = v; refresh(); }} />}>
      <p className="k-key"><span><i className="k-inc" />Income</span><span><i className="k-exp" />Expenses</span></p>
      <div className="k-cbar" role="img" aria-label={`Income and expenses, in the ${ui.bz.span.toLowerCase()} listed below`}>{[...l].reverse().map((m) => <div key={m.n}><span><i className="k-inc" style={h(m.p.net)} /><i className="k-exp" style={h(m.p.cost)} /></span><small>{m.s}</small></div>)}</div>
      <Few n={3}>{l.map((m) => <Line key={m.n} t={m.n} s={`${neg(m.p.net)} in, ${neg(m.p.cost)} out`} v={neg(m.p.v)} bad={m.p.v < 0} onClick={() => openBreakup(m.n, () => profit(null, "now", m.r), "Profit")} />)}</Few>
    </Box>
    <Box title="Profit by project" side="so far">{db.jobs.some((j) => j.stage >= 4) ? <Few n={5}>{db.jobs.map((j, i) => { if (j.stage < 4) return null; const v = profit(i).v, n = works().filter((x) => x.i == i && x.st == "Late").length, o = dueIn(j); return <Line key={i} t={titleOf(j)} s={[j.sch ? overall(j.sch) + "% done" : "No schedule", n ? count(n, "work") + " late" : "", o ? rs(o) + " to collect" : ""].filter(Boolean).join(" · ")} v={neg(v)} bad={v < 0} onClick={() => go(`/projects/${i}?tab=Money`)} />; })}</Few> : <None>No projects yet.</None>}</Box>
    <Box title="Records"><Line t="History and closed months" s={db.office.lock ? `Closed up to ${moName(db.office.lock)}` : "Deleted and changed entries, and closing a month"} v="Open" onClick={openHistory} /></Box>
  </div></div>;
}

/* ---------- Income ---------- */
const pickProject = (title, then) => { const l = db.jobs.map((j, i) => [i, `${titleOf(j)}, ${short(j.name)}`]).filter(([i]) => db.jobs[i].stage >= 4); if (!l.length) { toast("Add a project first"); return; } openList(title, () => l.map(([i, t]) => ({ t, v: "", onClick: () => then(i) })), () => "Choose the project"); };
const got = (r) => db.jobs.flatMap((j, i) => paysOf(j).filter((p) => inR(p.date, r)).map((p) => ({ p, j, i }))).sort((a, b) => String(b.p.date).localeCompare(String(a.p.date)));
export function Income() {
  const r = range(), x = profit(null, "now", r), l = got(r), due = db.jobs.map((j, i) => ({ j, i })).filter((x) => dueIn(x.j)).sort((a, b) => (nextPay(a.j) || "9").localeCompare(nextPay(b.j) || "9")), sent = db.jobs.map((j, i) => ({ j, i })).filter((x) => x.j.stage == 3 && !x.j.lost && x.j.q);
  return <><div className="k-cols">
    <Box title="Received" side={perName()}><b className="k-big" style={{ display: "block" }}>{neg(x.net)}</b>{r2(x.gross - x.net) != 0 && <p className="m">{neg(x.gross)} with GST</p>}
      {l.length ? <Few n={5}>{l.map(({ p, j, i }, k) => <Line key={k} t={titleOf(j)} s={[p.date ? longDay(p.date) : "Earlier", p.mode, p.refund ? "Refund" : ""].filter(Boolean).join(" · ")} v={neg(yv(p))} bad={p.refund} onClick={() => go(`/projects/${i}?tab=Billing`)} />)}</Few> : <None>Nothing received in this period.</None>}
      <p><button className="p" onClick={() => pickProject("Record payment", newPayment)}>+ Record payment</button></p></Box>
    <div><Box title="To collect"><b className="k-big" style={{ display: "block" }}>{rs(sum(due, (x) => dueIn(x.j)))}</b>
      {due.length ? <Few n={5}>{due.map(({ j, i }) => <Line key={i} t={titleOf(j)} s={`${short(j.name)} · ${expText(nextPay(j))}`} v={rs(dueIn(j))} bad={nextPay(j) && nextPay(j) < today()} onClick={() => go(`/projects/${i}?tab=Billing`)} />)}</Few> : <None>Everyone has paid.</None>}</Box>
      <Box title="Coming next">{sent.length ? <><p className="m">{count(sent.length, "quotation")} waiting for an answer</p><Few n={4}>{sent.map(({ j, i }) => <Line key={i} t={titleOf(j)} s={short(j.name)} v={rs(calc(okDoc(j.q)).t)} onClick={() => go("/quotations/" + i)} />)}</Few></> : <None>No quotations waiting for an answer.</None>}</Box></div>
  </div><p className="m">Received is before GST. To collect and Coming next include GST where it is charged.</p></>;
}

/* ---------- Expenses ---------- */
/** Monthly pay of one employee, or a monthly office cost. */
function recForm(s, kind, who, n) {
  const c = s && recNow(s), l = Array.from({ length: 12 }, (_, i) => moOf(today().slice(0, 7), -i)).filter((m) => !lockd(m + "-01"));
  if (!l.length) { toast(lockMsg()); return; }
  openForm(who ? "Monthly pay" : "Monthly office cost", <>
    {who ? <p className="m">{short(who)}{c && !c.to ? `, ${rs(c.amt)} a month now` : ""}</p> : <Inp n="n" l="What it is for" def={n} placeholder="Office rent" />}
    <div className="grid"><Inp n="amt" l="Amount each month (₹)" t="number" min="0" step="any" def={c && !c.to ? c.amt : ""} />{!who && <Inp n="gst" l="GST in it (₹, optional)" t="number" min="0" step="any" required={false} def={c?.gst || ""} />}<Opt n="from" l="From" list={l.map((m) => [m, moName(m)])} /></div>
    <p className="m">Counts on the first day of every month until you change it. Months before this keep the old amount. Enter 0 to stop it.</p>
  </>, (d) => { const name = who || d.n.trim(); setRec(s || newId("s"), { kind, who, n: name, amt: +d.amt, gst: +d.gst || 0, from: d.from }); toast(+d.amt ? "Saved" : "Stopped"); }, (d) => (+d.gst > +d.amt ? "The GST cannot be more than the amount." : ""));
}
function oneCost(who, c) {
  openForm(c ? "Office cost" : who ? "Payment to " + short(who) : "Office cost", <>
    {!who && <Inp n="n" l="What it is for" def={c?.n} />}
    <div className="grid"><Inp n="amt" l="Amount (₹)" t="number" min="1" step="any" def={c?.amt} /><Inp n="gst" l="GST in it (₹, optional)" t="number" min="0" step="any" required={false} def={c?.gst || ""} /><Inp n="d" l="Date" t="date" def={c?.d || today()} /></div>
    <Inp n="note" l="Note (optional)" required={false} def={c?.note} />
  </>, (d) => { const x = { n: who ? "Payment to " + short(who) : d.n.trim(), who: who || "", amt: r2(+d.amt), gst: r2(+d.gst || 0), d: d.d, note: d.note.trim() }; if (c) { log("Changed", "office cost " + rs(c.amt), { p: "Office", x: "Now " + rs(x.amt) }); Object.assign(c, x); } else db.office.costs.unshift({ id: newId("o"), ...x }); toast("Saved"); },
  (d) => (!(+d.amt > 0) ? "Enter the amount." : +d.gst > +d.amt ? "The GST cannot be more than the amount." : dateStop(d.d) || (c && lockd(c.d) ? lockMsg() : "")));
}
function dropOffice(c) {
  if (lockd(c.d)) { toast(lockMsg()); return; }
  const k = db.office.costs.indexOf(c); db.office.costs.splice(k, 1);
  const un = log("Deleted", "office cost " + rs(c.amt), { p: "Office", x: `${c.n}, ${longDay(c.d)}`, r: { k: "ocost", d: c } });
  commit(); closeSheet(); offerUndo("Cost deleted", () => { db.office.costs.splice(k, 0, c); un(); });
}
const costSheet = (c) => ask({ title: `${c.n}, ${rs(c.amt)}`, text: [longDay(c.d) + (c.note ? ". " + c.note : "")], yes: "Edit", no: "Close", onYes: () => oneCost(c.who, c) });
/** Everything paid to one person: project costs given to them and office payments. */
const paidTo = (who, r) => [...db.jobs.flatMap((j, i) => (j.costs || []).filter((c) => c.who == who).map((c) => ({ c, at: titleOf(j), open: () => costForm(i, c) }))), ...db.office.costs.filter((c) => c.who == who).map((c) => ({ c, at: "Office", open: () => costSheet(c) }))].filter((x) => inR(x.c.d, r)).sort((a, b) => b.c.d.localeCompare(a.c.d));
function openPerson(p) {
  const emp = typeOf(p) == "Employee";
  openSheet(function Pay() {
    const c = recNow(p.n), l = paidTo(p.n);
    return <><div className="row"><h2 style={{ margin: 0 }}>{short(p.n)}</h2><button onClick={closeSheet}>Close</button></div>
      <p className="m">{p.r}{emp ? (c && !c.to ? ` · ${rs(c.amt)} a month from ${moName(c.from)}` : c ? " · Pay stopped" : " · Pay not filled in") : ""}</p>
      <p className="row k-btns">{emp && <button className="p" onClick={() => recForm(p.n, "sal", p.n, p.n)}>{c && !c.to ? "Change pay" : "Fill in pay"}</button>}<button className={emp ? "" : "p"} onClick={() => oneCost(p.n)}>+ Add payment</button><button onClick={() => pickProject("Payment for which project?", (i) => costForm(i))}>Project cost</button></p>
      {l.length ? <Few n={8}>{l.map((x, k) => <Line key={k} t={rs(x.c.amt)} s={`${longDay(x.c.d)} · ${x.at}`} v="Open" onClick={x.open} />)}</Few> : <None>No single payments yet.</None>}</>;
  }, short(p.n));
}
export function Expenses({ setTab }) {
  const r = range(), x = profit(null, "now", r), all = officeCosts(r), net = (c) => r2((+c.amt || 0) - (+c.gst || 0));
  // Paid to a person for a project counts under Team here; "Other labour" and the rest leave those out, so nothing shows twice.
  const mine = (p) => r2(sum(all.filter((c) => c.who == p.n), (c) => c.v) + sum(db.jobs, (j) => sum((j.costs || []).filter((c) => c.who == p.n && inR(c.d, r)), net)));
  const inTeam = (who) => who && db.team.some((p) => p.n == who), teamV = sum(db.team, mine);
  const kinds = COSTS.map((n) => [n == "Labour" ? "Other labour" : n, () => db.jobs.flatMap((j, i) => (j.costs || []).filter((c) => c.n == n && inR(c.d, r) && !inTeam(c.who)).map((c) => ({ c, i, j })))]);
  const pb = countedBills((b) => b.job >= 0 && inR(billDay(b), r)), ob = countedBills((b) => !(b.job >= 0) && inR(billDay(b), r)), rest = all.filter((c) => !inTeam(c.who)), names = [...new Set(rest.map((c) => (c.rec ? c.rec.s : c.one.id)))];
  const billRows = (l) => () => l.map((b) => ({ t: short(b.name || b.what || b.v), s: [short(b.v || ""), longDay(billDay(b)), b.paid ? "Paid" : "To pay"].filter(Boolean).join(" · "), v: rs(billNet(b)), go: "/money?tab=pay" }));
  return <><Box title="Expenses" side={perName()}><b className="k-big" style={{ display: "block" }}>{neg(x.cost)}</b>
      <p className="row k-btns"><button className="p" onClick={() => setTab("scan")}>Scan bills</button><button onClick={() => pickProject("Add cost", (i) => costForm(i))}>+ Project cost</button><button onClick={() => oneCost("")}>+ Office cost</button><button onClick={() => recForm("", "cost", "", "")}>+ Monthly cost</button></p></Box>
    <div className="k-cols">
      <Box title="Team" side={neg(teamV)}>{db.team.length ? ["Employee", "Subcontractor"].map((g) => { const l = db.team.filter((p) => typeOf(p) == g); return l.length > 0 && <div key={g}><p className="k-group">{g}s</p>{l.map((p) => { const c = recNow(p.n); return <Line key={p.id || p.n} t={short(p.n)} s={[p.r, g == "Employee" ? (c && !c.to ? rs(c.amt) + " a month" : c ? "Pay stopped" : "Pay not filled in") : count(paidTo(p.n).length, "payment") + " so far"].filter(Boolean).join(" · ")} v={neg(mine(p))} onClick={() => openPerson(p)} />; })}</div>; }) : <None>Add your employees and subcontractors under Team first.</None>}<p className="m">Tap a name to fill in their pay or add a payment. Until then, profit does not take it off.</p></Box>
      <div><Box title="Projects" side={neg(sum(kinds, ([, f]) => sum(f(), (z) => net(z.c))) + sum(pb, billNet))}>
        {kinds.map(([n, f]) => <Line key={n} t={n} v={neg(sum(f(), (z) => net(z.c)))} onClick={() => openList(n + ", " + perName(), () => f().map(({ c, i, j }) => ({ t: titleOf(j), s: [longDay(c.d), c.note].filter(Boolean).join(" · "), v: rs(net(c)), onClick: () => costForm(i, c) })))} />)}
        <Line t="Bills" s="Bills with an amount" v={neg(sum(pb, billNet))} onClick={() => openList("Project bills, " + perName(), billRows(pb))} /></Box>
      <Box title="Office" side={neg(sum(rest, (c) => c.v) + sum(ob, billNet))}>
        {names.map((s) => { const l = rest.filter((c) => (c.rec ? c.rec.s : c.one.id) == s), c = l[l.length - 1], now = c.rec && recNow(s); return <div key={s} className="row" style={{ flexWrap: "nowrap" }}><Line t={c.n} s={now ? (now.to ? "Every month until " + moName(now.to) : rs(now.amt) + " every month") : longDay(c.d)} v={neg(sum(l, (z) => z.v))} onClick={() => (now ? recForm(s, now.kind, now.who, now.n) : costSheet(c.one))} />{!now && <button aria-label={"Delete " + c.n} onClick={() => dropOffice(c.one)}>✕</button>}</div>; })}
        {ob.length > 0 && <Line t="Office bills" s="Bills with an amount" v={neg(sum(ob, billNet))} onClick={() => openList("Office bills, " + perName(), billRows(ob))} />}
        {!names.length && !ob.length && <None>No office costs in this period.</None>}</Box></div>
    </div><p className="m">All before GST you can claim back.</p></>;
}

/* ---------- export, history, closed months ---------- */
export async function exportBusiness() {
  const r = range(), x = profit(null, "now", r), day = (d) => (d ? d.split("-").reverse().join("/") : "");
  const rows = [["LSPACE Business", perName()], [], ["Profit", "Amount before GST"], ...x.L.map(([n, v]) => [n, v]), ["Profit", x.v], [], ["Received", "Project", "Client", "Date", "Amount with TDS", "Method"], ...got(r).map(({ p, j }) => [p.no || (p.refund ? "Refund" : "Payment"), titleOf(j), short(j.name), day(p.date), yv(p), p.mode]), [],
    ["Cost", "Project", "Paid to", "Date", "Before GST", "GST"], ...db.jobs.flatMap((j) => (j.costs || []).filter((c) => inR(c.d, r)).map((c) => [c.n, titleOf(j), short(c.who || ""), day(c.d), r2(c.amt - (c.gst || 0)), c.gst || 0])), ...countedBills((b) => inR(billDay(b), r)).map((b) => ["Bill " + (b.billNo || ""), db.jobs[b.job] ? titleOf(db.jobs[b.job]) : "Office", short(b.v), day(billDay(b)), billNet(b), +b.gst || 0]), ...officeCosts(r).map((c) => [c.n, "Office", short(c.who || ""), day(c.d), c.v, +(c.rec || c.one).gst || 0])];
  try { await saveFile(new Blob([csv(rows)], { type: "text/csv" }), `LSPACE business ${perName()}.csv`); toast("Exported"); } catch (e) { toast("Export was not saved"); }
}
function openHistory() {
  openSheet(function History() {
    const l = db.office.hist, last = moOf(today().slice(0, 7), -1), next = db.office.lock ? moOf(db.office.lock, 1) : last;
    return <><div className="row"><h2 style={{ margin: 0 }}>History and closed months</h2><button onClick={closeSheet}>Close</button></div>
      <div className="card"><p style={{ marginTop: 0 }}>{db.office.lock ? <>Closed up to <b>{moName(db.office.lock)}</b>. Payments, costs and bills in these months cannot be changed.</> : "No month is closed. Close a month when its accounts are done, so nothing in it changes by mistake."}</p>
        <p className="row k-btns">{next <= last && <button className="p" onClick={() => ask({ title: `Close ${moName(next)}?`, text: "Payments, costs and bills up to the end of this month can no longer be changed or deleted. You can open it again.", yes: "Close the month", onYes: () => { db.office.lock = next; log("Closed", moName(next)); commit(); toast("Month closed"); } })}>Close {moName(next)}</button>}
          {db.office.lock && <button onClick={() => { const m = db.office.lock; db.office.lock = moOf(m, -1) < firstMonth() ? "" : moOf(m, -1); log("Opened", moName(m)); commit(); toast("Month opened"); }}>Open {moName(db.office.lock)}</button>}</p></div>
      {l.length ? <Few n={20}>{l.map((h) => <div key={h.id} className="k-line"><span><b>{h.a} {h.w}</b><small>{[h.p, h.x?.replace(/^Low (option|to )|( to )Low,/, (m) => m.replace("Low", "Standard")), new Date(h.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })].filter(Boolean).join(" · ")}</small></span>{h.r ? <button onClick={() => { const e = restoreIt(h); if (e) toast(e); else { commit(); toast("Put back"); } }}>Put back</button> : h.back && <em>Put back {shortDay(h.back)}</em>}</div>)}</Few> : <None>Nothing deleted or changed yet.</None>}</>;
  }, "History");
}
