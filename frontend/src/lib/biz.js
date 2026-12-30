// Business rules on top of core.js: works on site, team, costs, profit, closed months and history.
// Every field used here is optional on old data, so studios that never fill them in see the same totals as before.
import { db } from "../store/db.js";
import { today, r2, sum, calc, okDoc, paid, payments, totals, dueIn, live, todo, isOpen as openLead, info, short, titleOf, spentOn, dmy, rs, planRows, creditOf, status, invViews } from "./core.js";
import { overall, phases, dstr } from "./schedule.js";

export const newId = (p = "x") => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const count = (n, w) => `${n} ${w}${n == 1 ? "" : "s"}`;

/* ---------- dates and periods ---------- */
export const plus = (d, n) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
export const gap = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
export const moOf = (m, n) => { const t = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + n; return Math.floor(t / 12) + "-" + String((t % 12) + 1).padStart(2, "0"); };
export const moRange = (m) => [m + "-01", plus(moOf(m, 1) + "-01", -1)];
export const moName = (m) => new Date(+m.slice(0, 4), m.slice(5, 7) - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
export const shortDay = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");
export const longDay = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "");
export const inR = (d, r) => !r || (!!d && d >= r[0] && d <= r[1]);
/** Range for "1" (one month), "3".."12" (months up to now) or "fy" (April to March). */
export function perRange(per, month) {
  if (per == "1") return moRange(month);
  const m = today().slice(0, 7);
  if (per == "fy") { const y = +m.slice(0, 4) - (+m.slice(5) < 4 ? 1 : 0); return [y + "-04-01", y + 1 + "-03-31"]; }
  return [moOf(m, 1 - +per) + "-01", moRange(m)[1]];
}
export const monday = () => plus(today(), -((new Date(today() + "T00:00:00").getDay() + 6) % 7));

/* ---------- closed months and history ---------- */
export const lockd = (d) => !!(db.office.lock && d && d.slice(0, 7) <= db.office.lock);
export const lockMsg = () => `${moName(db.office.lock)} is closed. Open the month again in Business, History and closed months.`;
/** Remembers what was deleted or changed. r: what is needed to put it back. */
export function log(a, w, { p = "", x = "", r } = {}) {
  const h = { id: newId("h"), at: new Date().toISOString(), a, w, p, x, ...(r ? { r: JSON.parse(JSON.stringify(r)) } : {}) };
  db.office.hist.unshift(h);
  db.office.hist.length = Math.min(db.office.hist.length, 400);
  return () => { db.office.hist = db.office.hist.filter((y) => y.id != h.id); };
}
/** Puts back a deleted payment, bill or cost from the history. Returns a sentence when it cannot. */
export function restoreIt(h) {
  const { k, job, d } = h.r || {}, j = db.jobs.find((x) => x.id == job);
  if (lockd(d?.date || d?.d)) return lockMsg();
  if (k == "bill") db.bills.push({ ...d, job: j ? db.jobs.indexOf(j) : -1 });
  else if (k == "ocost") db.office.costs.push(d);
  else if (!j) return "That project is no longer here.";
  else if (k == "pay") { (j.pay ||= []).push(d); syncPaid(j); }
  else if (k == "cost") (j.costs ||= []).push(d);
  else return "This cannot be put back.";
  delete h.r; h.back = today();
  return "";
}
/** After money moves: keep the received totals in step and pin the amount of every part that is now fully paid. */
export function syncPaid(j) {
  const got = paid(j); j.got = got;
  if (j.inv) invViews(j).forEach((v) => { v.inv.received = paid(v); v.inv.fix = planRows(v).map((r) => (r.state == "Paid" ? r.amt : null)); });
}

/* ---------- works, tasks and calls: everything somebody has to do ---------- */
export const KINDS = ["Civil and site work", "Carpentry", "Electrical and plumbing", "Ceiling and painting", "Finishing and handover"];
export const kindOf = (n) => (/carpent|laminat|wardrobe|furnit|kitchen|wood/i.test(n) ? KINDS[1] : /electric|plumb|light|wiring/i.test(n) ? KINDS[2] : /ceiling|paint|floor|tile/i.test(n) ? KINDS[3] : /civil|site prep|mason|demol|struct|marking/i.test(n) ? KINDS[0] : KINDS[4]);
export const GROUPS = [["Employee", "Employees"], ["Subcontractor", "Subcontractors"]];
export const typeOf = (p) => (p.type == "Subcontractor" ? "Subcontractor" : "Employee");
export const isIn = (p) => !!p.in && p.inD == today();
export const inText = (p) => (isIn(p) ? (typeOf(p) == "Employee" ? "In since " : "On site since ") + p.in : typeOf(p) == "Employee" ? "Not in yet" : "Not on site yet");
const whoFor = (job) => db.team.find((t) => t.job == job)?.n || "";
/** A work nobody was chosen for goes to whoever looks after that type of work. It can also be given to "Employees" or "Subcontractors" as a whole. "" = nobody. */
export const whoOf = (w) => (w.who === undefined ? whoFor(kindOf(w.name)) : GROUPS.some(([, n]) => n == w.who) || db.team.some((t) => t.n == w.who) ? w.who : "");
export const workState = (w) => (w.done >= 100 ? "Completed" : w.to < today() ? "Late" : w.from <= today() ? "On site" : "Not started");
export const works = () => db.jobs.flatMap((j, i) => (j.sch?.tasks || []).flatMap((w) => (j.closed && w.done < 100 ? [] : [{ k: "work", n: w.name || "New work", i, p: titleOf(j), kind: kindOf(w.name), who: whoOf(w), from: w.from, due: w.to, pct: +w.done || 0, st: workState(w), go: "/schedule/" + i }])));
export const tasks = () => db.jobs.flatMap((j, i) => (live(j) && !j.closed ? todo(j).map((t) => ({ k: "task", n: t.t, i, p: titleOf(j), who: t.who, from: t.due, due: t.due || "", pct: t.done ? 100 : 0, st: t.done ? "Completed" : t.due && t.due < today() ? "Late" : "Not started", go: "/projects/" + i + "?more=1" })) : []));
export const calls = () => db.jobs.flatMap((j, i) => (openLead(j) && info(j).next ? [{ k: "call", n: "Call " + short(j.name), i, p: "Lead", what: info(j).space, who: whoFor("Lead calls"), from: info(j).next, due: info(j).next, pct: 0, st: info(j).next < today() ? "Late" : "Not started", go: "/leads/" + i }] : []));
export const isOpen = (x) => x.st != "Completed";
export const byDue = (a, b) => String(a.due || "9").localeCompare(String(b.due || "9"));
export const everything = () => [...works(), ...tasks(), ...calls()];
export const lateNow = () => everything().filter((x) => x.st == "Late").sort(byDue);
export const dueNow = () => everything().filter((x) => isOpen(x) && x.due == today());
export const dueText = (x) => (x.st == "Late" ? gap(x.due, today()) + "d overdue" : x.due == today() ? "Due today" : x.due ? shortDay(x.due) : "No date");
export const subOf = (x) => (x.k == "call" ? ["Lead", x.what, x.who] : [x.p, short(x.who) || "Not given yet", x.k == "task" ? "Task" : x.pct || x.st == "Late" ? x.pct + "% done" : x.st]).filter(Boolean).join(" · ");

/* ---------- money: income, costs and profit, all before GST ---------- */
/** All money received on a project. Older projects without a payment list count as one undated amount. */
export const paysOf = (j) => { const l = payments(j); if (l.length) return l; const p = j.stage >= 4 ? r2(paid(j)) : 0; return p ? [{ date: "", amount: p, mode: "" }] : []; };
export const yv = (p) => r2((+p.amount || 0) + (+p.tds || 0));
/** The GST share of a document, 0 to 1. */
const gstShare = (j) => { const d = j.inv || okDoc(j.q); if (!d) return 0; const T = calc(d); return T.t ? sum(T.tax, (x) => x[1]) / T.t : 0; };
export const COSTS = ["Materials", "Labour", "Transport and other"];
export const billDay = (b) => b.date || b.due || b.scanned || "";
export const billNet = (b) => r2((+b.a || 0) - (+b.gst || 0));
/** Why a bill is left out of the costs, or "" when it counts: already typed in as a cost, or the same bill saved twice. */
export function whyOut(b) {
  if (b.cid) return "Already entered as a cost";
  if (!b.billNo) return "";
  const same = db.bills.find((x) => x.billNo == b.billNo && x.a == b.a && String(x.v).toLowerCase() == String(b.v).toLowerCase());
  return same && same != b ? "Same bill saved before" : "";
}
/** Bills that count in the money. Scanned bills are a photo, a name and a date: with no amount they are left out. */
export const countedBills = (f = () => true) => db.bills.filter((b) => +b.a > 0 && f(b) && !whyOut(b));
/** Monthly pay and office costs for each month in the range, plus one-off costs. */
export function officeCosts(r, kind) {
  const now = today().slice(0, 7), out = [];
  for (const x of db.office.rec) {
    if (kind && x.kind != kind) continue;
    for (let m = x.from; m <= now && (!x.to || m <= x.to); m = moOf(m, 1)) if (inR(m + "-01", r)) out.push({ kind: x.kind, who: x.who, n: x.n, d: m + "-01", v: r2((+x.amt || 0) - (+x.gst || 0)), rec: x });
  }
  for (const c of db.office.costs) { const k = c.who ? "sal" : "cost"; if ((!kind || k == kind) && inR(c.d, r)) out.push({ kind: k, who: c.who, n: c.n, d: c.d, v: r2((+c.amt || 0) - (+c.gst || 0)), one: c }); }
  return out;
}
/** The rule in force now for one person's pay or one monthly office cost. */
export const recNow = (s) => db.office.rec.filter((x) => x.s == s).sort((a, b) => b.from.localeCompare(a.from))[0];
/** Monthly amount from a month on. Earlier months keep the old amount. amt 0 stops it. */
export function setRec(s, { kind, who = "", n, amt, gst = 0, from }) {
  const cur = recNow(s), L = db.office.rec;
  db.office.rec = L.filter((x) => !(x.s == s && x.from >= from));
  const last = recNow(s);
  if (last && (!last.to || last.to >= from)) last.to = moOf(from, -1);
  if (+amt > 0) db.office.rec.push({ id: newId("r"), s, kind, who, n, amt: +amt, gst: +gst || 0, from });
  log(cur ? "Changed" : "Added", `${n}, ${rs(+amt)} a month`, { x: "From " + moName(from) });
}

/** Profit. i: one project, or null for the whole business. mode "now": money received so far; "full": the full agreed amounts. */
export function profit(i, mode = "now", r) {
  const L = [], ids = (i == null ? db.jobs.map((_, k) => k) : [i]).filter((k) => db.jobs[k].stage >= 4), full = mode == "full";
  const jobs = ids.map((k) => db.jobs[k]), bills1 = jobs.flatMap(invViews); // each invoice with its own payments and GST
  const gross = r2(full ? sum(bills1, (j) => totals(j).t - creditOf(j)) : sum(bills1, (j) => sum(paysOf(j).filter((p) => inR(p.date, r)), yv)));
  const gst = r2(full ? sum(bills1, (j) => (totals(j).t - creditOf(j)) * gstShare(j)) : sum(bills1, (j) => sum(paysOf(j).filter((p) => inR(p.date, r)), yv) * gstShare(j)));
  const net = r2(gross - gst); let cost = 0;
  L.push([full ? "Agreed with clients" : "Received from clients", gross]);
  if (gst) L.push(["GST in it", -gst]);
  L.push([full ? "Agreed, before GST" : "Received, before GST", net, 1]);
  const minus = (n, v) => { v = r2(v); if (v) { cost = r2(cost + v); L.push([n, -v]); } };
  const all = i == null ? db.jobs.map((_, k) => k) : [i];
  for (const n of COSTS) minus(n, sum(all, (k) => sum((db.jobs[k].costs || []).filter((c) => c.n == n && inR(c.d, r)), (c) => (+c.amt || 0) - (+c.gst || 0))));
  const bills = countedBills((b) => (i == null ? b.job >= 0 : b.job == i) && inR(billDay(b), r));
  minus("Bills paid, before GST", sum(bills.filter((b) => b.paid), billNet));
  minus("Bills to pay, before GST", sum(bills.filter((b) => !b.paid), billNet));
  if (i == null) {
    minus("General or office bills", sum(countedBills((b) => !(b.job >= 0) && inR(billDay(b), r)), billNet));
    minus("Employee pay", sum(officeCosts(r, "sal"), (x) => x.v));
    minus("Other office costs", sum(officeCosts(r, "cost"), (x) => x.v));
  }
  if (full) minus("Costs still to come", sum(jobs, (j) => (j.closed ? 0 : +j.left || 0)));
  const v = r2(net - cost);
  return { L, net, cost, v, gross, m: net > 0 ? Math.round((v / net) * 100) : null, none: full ? jobs.filter((j) => !j.closed && j.left == null).length : 0 };
}
export const neg = (v) => (Math.round(v) < 0 ? "− " + rs(-v) : rs(v));

/** When the next payment is expected: the date the owner set, else the invoice's due date. */
export const nextPay = (j) => (j.invs?.length ? invViews(j).filter((v) => dueIn(v) > 0.5).map(nextPay).filter(Boolean).sort()[0] || "" : j.inv ? j.inv.next || j.inv.expiry || "" : "");
export const expText = (d) => (!d ? "Payment date not set" : d < today() ? "Was expected " + shortDay(d) : d == today() ? "Expected today" : "Expected " + shortDay(d));
export const overPaid = (j) => (j.invs?.length ? r2(sum(invViews(j), overPaid)) : j.stage >= 4 && (j.inv || j.q) ? r2(Math.max(0, paid(j) - (totals(j).t - creditOf(j)))) : 0);
export const handover = (j) => j.hand || j.sch?.end || "";

/** What needs the owner, most urgent first: [title, text, path]. */
export function attention() {
  const t = today(), o = [], add = (rank, title, text, go) => o.push({ rank, title, text, go });
  db.jobs.forEach((j, i) => {
    if (j.stage < 4 || j.closed) return;
    const n = titleOf(j), who = short(j.name), late = (j.sch?.tasks || []).filter((w) => workState(w) == "Late"), left = (j.sch?.tasks || []).some((w) => w.done < 100);
    if (j.stage < 7 && left && j.sch.end < t) add(0, `${n} is past its handover date`, `Due ${shortDay(j.sch.end)}, ${overall(j.sch)}% completed`, "/schedule/" + i);
    else if (late.length) add(1, `${count(late.length, "work")} late at ${n}`, late.map((w) => w.name).join(", "), "/schedule/" + i);
    const out = r2(spentOn(i) - paid(j));
    if (out > 0 && j.stage < 7) add(1, `${n} has spent more than it received`, `${rs(out)} short so far`, "/projects/" + i + "?tab=Money");
    if (overPaid(j) > 0.5) add(2, `${who} has paid ${rs(overPaid(j))} extra`, `${n}. Give it back, or use it for new work`, "/projects/" + i + "?tab=Billing");
    for (const v of invViews(j)) {
      const due = dueIn(v), nx = nextPay(v), at = v !== j && v.inv !== j.inv ? "?v=" + v.inv.id : "";
      if (!(due > 0.5)) continue;
      const row = v.sch && planRows(v).find((x) => x.left > 0.5), ph = row && phases(j.sch)[row.i];
      if (nx && nx < t) add(1, `${rs(due)} is late from ${who}`, `${n}. ${expText(nx)}`, "/invoices/" + i + at);
      else if (ph && dstr(ph.f) <= t) add(2, `Collect ${rs(row.left)} from ${who}`, `Phase ${row.i + 1} has started at ${n}. ${rs(due)} is left in all`, "/projects/" + i + "?tab=Billing");
      else add(3, `Collect ${rs(due)} from ${who}`, n, "/projects/" + i + "?tab=Billing");
    }
  });
  db.jobs.forEach((j, i) => { if (j.stage == 3 && !j.lost && j.q && j.q.expiry && j.q.expiry < t) add(3, `Quotation with no answer, ${rs(calc(j.q).t)}`, `${titleOf(j)}, ${short(j.name)}. Expired ${shortDay(j.q.expiry)}`, "/quotations/" + i); });
  const due = db.jobs.filter((j) => openLead(j) && info(j).next && info(j).next <= t);
  if (due.length) add(2, `${count(due.length, "lead")} to call back`, due.map((j) => short(j.name)).join(", "), "/leads");
  const pay = countedBills((b) => !b.paid);
  if (pay.length) add(4, `${count(pay.length, "bill")} to pay, ${rs(sum(pay, (b) => b.a))}`, pay.map((b) => short(b.v || b.name)).join(", "), "/money?tab=pay");
  return o.sort((a, b) => a.rank - b.rank);
}

/** Win rate of leads decided so far. */
export function winRate() { const w = db.jobs.filter((j) => j.stage >= 4).length, l = db.jobs.filter((j) => j.lost && j.stage < 4).length; return { w, n: w + l, r: w + l ? Math.round((w / (w + l)) * 100) : null }; }
export { status, dmy };

/** CSV text that opens correctly in Excel. Cells that look like formulas are made plain. */
export const csv = (rows) => "\ufeff" + rows.map((r) => r.map((v) => { if (typeof v == "number") return v; let s = String(v ?? ""); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(",")).join("\r\n");
