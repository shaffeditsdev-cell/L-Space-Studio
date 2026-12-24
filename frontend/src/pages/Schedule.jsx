import { Fragment, useEffect, useRef } from "react";
import { useParams, Navigate } from "react-router-dom";
import { PDFDocument } from "pdf-lib";
import { db, ui, useStore, commit, refresh } from "../store/db.js";
import { go } from "../lib/nav.js";
import { toast, saveFile, logoImg } from "../lib/fx.js";
import { H2, Ico, In, DateIn } from "../components/ui.jsx";
import { showImg, confirmDelete, openForm, DeleteButton } from "../components/Sheet.jsx";
import { dmy, today, short, inRs, OPTS, calc } from "../lib/core.js";
import { dnum, dstr, dshort, overall, finished, okDate, normalise, phases, payPlan, drawSch, schOpt, schFor, schView, schQuote, copyOption, moveMoney } from "../lib/schedule.js";
import { schIcons, ICON_NAMES } from "../lib/icons.js";
import { newSch, openSch, later } from "../store/actions.jsx";
import { offerUndo } from "../lib/undo.js";
import { Docs } from "../components/Docs.jsx";

export function ScheduleList() {
  const { jobs } = useStore();
  const l = jobs.map((j, i) => [j, i]).filter(([j]) => j.sch);
  return <>
    <div className="row"><H2 style={{ margin: 0 }}>Work schedules</H2><button className="p" onClick={() => newSch()}>+ New schedule</button></div>
    <p className="m">Set the start and handover dates, adjust the works, then share one page with the client.</p>
    {l.length ? l.map(([j, i]) => <button key={i} className="card job" onClick={() => openSch(i)}>
      <strong>{short(j.name)}</strong>{schOpt(j) && OPTS.filter((o) => o === schOpt(j) || (j.schAlts || []).some((s) => s.opt === o)).map((o) => <Fragment key={o}> <span className={"tag " + (o === schOpt(j) ? "Sent" : "")}>{o}</span></Fragment>)}<small style={{ display: "block" }}>{j.place} · {dmy(j.sch.start)} to {dmy(j.sch.end)}</small><small style={{ display: "block" }}>{overall(j.sch)}% complete</small>
    </button>) : <div className="card">No schedules yet.</div>}
  </>;
}

function HowCalc({ s }) {
  const l = s.tasks, days = s.mode == "days", w = (t) => (days ? dnum(t.to) - dnum(t.from) + 1 : 1), total = l.reduce((a, t) => a + w(t), 0), sum = l.reduce((a, t) => a + w(t) * t.done, 0) / 100;
  if (s.mode == "own") return <p>You set this figure yourself. {finished(s)} of {l.length} works are marked 100%.</p>;
  const done = l.filter((t) => t.done > 0);
  return <>
    {done.length ? done.map((t, k) => <div key={k} className="row"><span>{t.name}{t.from > today() && <> <small>(starts later, check this)</small></>}</span><span>{days ? w(t) + " days × " : ""}{t.done}%</span></div>) : <p>No work has a completed % yet.</p>}
    <p><small>{l.filter((t) => !t.done).length} works are at 0%.</small></p>
    <p><b>{+sum.toFixed(1)} ÷ {total} {days ? "days" : "works"} = {overall(s)}%</b></p>
  </>;
}

const ids = new WeakMap(); let nid = 0;
const keyOf = (t) => { if (!ids.has(t)) ids.set(t, ++nid); return ids.get(t); };

function applySch(s, msg = "Chart updated") { normalise(s); commit(); toast(msg); }

function PhaseCard({ s, j }) {
  const l = phases(s);
  if (!l.length) return null;
  const setPhase = (i, side, v) => {
    if (!v) return;
    const L = phases(s).map((p) => [p.f, p.t]), d = dnum(v);
    L[i][side] = d;
    if (L[i][1] < L[i][0]) L[i][1 - side] = d;
    for (let k = i + 1; k < L.length; k++) { if (k == i + 1 && !(side == 1 || L[k][0] <= L[i][1])) break; L[k][0] = L[k - 1][1] + 1; if (L[k][1] < L[k][0]) L[k][1] = L[k][0]; }
    for (let k = i - 1; k >= 0; k--) { if (k == i - 1 && !(side == 0 || L[k][1] >= L[i][0])) break; L[k][1] = L[k + 1][0] - 1; if (L[k][0] > L[k][1]) L[k][0] = L[k][1]; }
    s.ph = L.map((p) => p.map(dstr));
    applySch(s, "Phases updated");
  };
  const end = l.at(-1).t, w = s.tasks, first = w.length ? Math.min(...w.map((t) => dnum(t.from))) : l[0].f, last = w.length ? Math.max(...w.map((t) => dnum(t.to))) : end, out = first < l[0].f || last > end;
  // Phase payments follow the phases: a new phase gets 0% (set it in Phase payments), a removed phase's share moves to its neighbour.
  const pay = () => { const P = payPlan(j); return [[...P.pct], [...P.rec]]; };
  const addPhase = () => {
    const L = l.map((p) => [p.f, p.t]), len = Math.max(1, end - L.at(-1)[0] + 1), [pc, rc] = pay();
    L.push([end + 1, end + len]); pc.push(0); rc.push(0);
    s.ph = L.map((p) => p.map(dstr)); s.pay = pc; if (s.rec) s.rec = rc;
    applySch(s, "Phase " + L.length + " added after Phase " + (L.length - 1));
  };
  const removePhase = (i) => {
    if (l.length < 2) return;
    const L = l.map((p) => [p.f, p.t]), [pc, rc] = pay(), k = i ? i - 1 : 1;
    if (i) L[i - 1][1] = L[i][1]; else L[1][0] = L[0][0];
    pc[k] += pc[i]; rc[k] += rc[i]; L.splice(i, 1); pc.splice(i, 1); rc.splice(i, 1);
    s.ph = L.map((p) => p.map(dstr)); s.pay = pc.map((v) => Math.round(v * 100) / 100); if (s.rec) s.rec = rc;
    applySch(s, "Phase removed");
  };
  const equal = () => {
    const n = l.length, a = l[0].f, total = end - a + 1;
    if (n == 3 && !s.pay) { delete s.ph; delete s.p2; delete s.p3; applySch(s, "Split into three equal phases"); return; }
    s.ph = Array.from({ length: n }, (_, k) => [a + Math.floor((total * k) / n), a + Math.floor((total * (k + 1)) / n) - 1]).map((p) => p.map(dstr));
    applySch(s, "Split into " + n + " equal phases");
  };
  return <div className="card" id="phcard">
    <small>Project phases</small>
    {l.map((p, i) => <div key={i}>
      <div className="row"><strong>{p.name}</strong><span>{p.t - p.f + 1} {p.t > p.f ? "days" : "day"}{l.length > 1 && <> <button type="button" className="x" aria-label={"Remove " + p.name} onClick={() => removePhase(i)}>✕</button></>}</span></div>
      <div className="grid">
        <label>Start<DateIn value={dstr(p.f)} onCommit={(v) => setPhase(i, 0, v)} /></label>
        <label>End<DateIn value={dstr(p.t)} onCommit={(v) => setPhase(i, 1, v)} /></label>
      </div>
    </div>)}
    {out && <p><strong>Some works fall outside the phases. Works run {dshort(first)} to {dshort(last)}.</strong></p>}
    <p className="row"><button className="p" onClick={addPhase}>+ Add phase</button><button onClick={equal}>Split equally</button></p>
  </div>;
}

function PayCard({ j }) {
  const l = phases(j.sch);
  if (!l.length) return null;
  const s = j.sch, P = payPlan(j), q = schQuote(j);
  const setPay = (k, i, v) => {
    const n = Math.max(0, Math.round((+v || 0) * 100) / 100);
    if (k == "value") { if (v === "") delete s.value; else s.value = n; }
    else if (k == "pay") { const L = [...P.pct]; L[i] = Math.min(100, n); s.pay = L; }
    else { const L = [...P.rec]; L[i] = n; s.rec = L; delete s.paid; }
    applySch(s, "Payments updated");
  };
  const row = (a, b) => <div className="row"><span>{a}</span><strong>{b}</strong></div>;
  return <div className="card">
    <small>Phase payments (shown on the chart)</small>
    {s.value != null ? <p><small>You typed this value yourself. Clear it to use the quotation's amount.</small></p> : q ? <p><small>Value from {q.no}{q.opt ? ` (${q.opt})` : ""}: {inRs(calc(q).t)}</small></p> : j.schLabel ? <p><small>There is no {j.schLabel} quotation for this project yet. Type the value, or make that quotation and it fills in here.</small></p> : null}
    <label>Project value ₹ (incl. GST)<In type="number" min="0" step="any" value={P.total || ""} placeholder="Type the agreed amount" onCommit={(v) => setPay("value", 0, v)} /></label>
    {l.map((p, i) => <div key={i}>
      {i > 0 && <hr />}
      <div className="row"><strong>{p.name}</strong><span>{P.total ? inRs(P.due[i]) + " to release" : "Enter value"}</span></div>
      <div className="grid">
        <label>Share %<In type="number" min="0" max="100" step="any" value={P.pct[i]} onCommit={(v) => setPay("pay", i, v)} /></label>
        <label>Amount received ₹<In type="number" min="0" step="any" value={P.rec[i] || ""} placeholder="0" onCommit={(v) => setPay("rec", i, v)} /></label>
      </div>
      {P.total && P.due[i] ? row("Balance for " + p.name, P.bal[i] ? inRs(P.bal[i]) : "Paid in full") : P.total ? <p><small>Set a share % for {p.name}, or remove it.</small></p> : null}
    </div>)}
    <hr />
    {row("Total received", inRs(P.got))}
    {P.total ? row("Balance to collect", inRs(P.balance)) : null}
    {P.extra ? row("Received above project value", inRs(P.extra)) : null}
    {P.moved && <p><small>Money received is set against the oldest unpaid phase first, so any extra carries forward.</small></p>}
    {P.sum != 100 && <p><strong>The shares add up to {P.sum}%, not 100%. Fix this before downloading.</strong></p>}
  </div>;
}

function CopyCard({ j, sj, replace }) {
  const l = db.jobs.map((x, i) => [x, i]).filter(([x, i]) => i != sj && x.sch?.tasks.length);
  if (!l.length && !j.sch.before) return null;
  const copyWorks = () => {
    const from = db.jobs[+ui.copyFrom];
    if (ui.copyFrom === "" || !from?.sch) { toast("Choose a client to copy from"); return; }
    const s = j.sch, src = from.sch.tasks, first = Math.min(...src.map((t) => dnum(t.from))), move = dnum(ui.copyStart || s.start) - first, { before, ...old } = s;
    s.before = JSON.parse(JSON.stringify(old));
    s.tasks = src.map((t) => ({ name: t.name, from: dstr(dnum(t.from) + move), to: dstr(dnum(t.to) + move), done: 0, ...(t.ic ? { ic: t.ic } : {}) }));
    delete s.ph; delete s.p2; delete s.p3; delete s.own; if (s.mode == "own") delete s.mode;
    ui.copyFrom = ui.copyStart = "";
    applySch(s, src.length + " works copied");
  };
  return <div className="card">
    <small>Same works as another client</small>
    {l.length > 0 && <>
      <label>Copy works from<select defaultValue={ui.copyFrom} onChange={(e) => (ui.copyFrom = e.target.value)}><option value="">Choose a client</option>{l.map(([x, i]) => <option key={i} value={i}>{short(x.name)} ({x.sch.tasks.length} works)</option>)}</select></label>
      <label>Start these works on<DateIn value={ui.copyStart || j.sch.start} onCommit={(v) => (ui.copyStart = v)} /></label>
      <button className="p" onClick={copyWorks}>Copy works</button>
      <p><small>Work names, order, durations and gaps are copied. Progress starts at 0%. Payments are not copied.</small></p>
    </>}
    {j.sch.before && <button onClick={() => { const b = j.sch.before; replace(b); applySch(b, "Copy undone"); }}>Undo copy</button>}
  </div>;
}

/** High, Mid and Low: each has its own works, dates, phases and payments. One of them is the project's schedule. */
function OptionCard({ job, s, show }) {
  const now = schOpt(job), alts = job.schAlts || [], at = s === job.sch ? now : s.opt;
  const pick = (o) => {
    if (o === at) return;
    if (!now) { job.sch.opt = o; commit(); toast("This is now the " + o + " schedule"); offerUndo("Marked as " + o, () => { if (!job.schAlts?.length) delete job.sch.opt; }); return; }
    if (o === now || alts.some((x) => x.opt === o)) { show(o); return; }
    openForm(`Add a ${o} schedule?`, <p>It starts with the works, dates and payment shares of the {at} schedule, at 0% progress. Then change what is different. The {at} schedule stays as it is.</p>, () => {
      job.sch.opt = now; // from here on it no longer follows the quotation's option
      const c = copyOption(s, o);
      (job.schAlts ||= []).push(c); show(o); toast(o + " schedule added");
    });
  };
  const use = () => openForm(`Use the ${at} schedule?`, <p>Project progress and the client's page will follow the {at} schedule. The {now} schedule is kept. Money already received is carried over.</p>, () => {
    const old = job.sch, k = alts.indexOf(s);
    if (k < 0) return;
    moveMoney(job, s);
    alts[k] = old; job.sch = s; show(at); toast(at + " is now the project's schedule");
  });
  return <div className="card opt-row" id="schopt">
    <div className="row"><b>Options</b><div className="pill-list">{OPTS.map((o) => { const there = o === now || alts.some((x) => x.opt === o); return <button key={o} type="button" className={o === at ? "on" : ""} aria-pressed={o === at} onClick={() => pick(o)}>{now && !there ? "+ " : ""}{o}</button>; })}</div></div>
    {!now ? <p><small>Choose which option this schedule is for. Then you can add the others.</small></p>
      : s === job.sch ? <p><small>In use for this project{alts.length ? ": progress and the client's page follow it" : ". Tap another option to add its schedule"}.</small></p>
        : <p className="row"><small>Not in use. The project and the client's page follow the {now} schedule.</small><button type="button" onClick={use}>Use {at} for the project</button></p>}
  </div>;
}

async function exportSch(j, kind) {
  if (!j.sch.tasks.length) { toast("Add at least one work first"); return; }
  if (phases(j.sch).length && payPlan(j).sum != 100) { toast("Payment shares must add up to 100%"); return; }
  try {
    const c = drawSch(j), base = (j.name.replace("Sample: ", "") + " work schedule" + (j.schLabel ? " " + j.schLabel : "")).replace(/[^\w -]/g, "");
    let blob, name;
    if (kind == "png") { blob = await new Promise((r) => c.toBlob(r, "image/png")); name = base + ".png"; }
    else {
      const D = await PDFDocument.create(), p = D.addPage([841.89, (841.89 * c.height) / c.width]), im = await D.embedPng(c.toDataURL("image/png"));
      p.drawImage(im, { x: 0, y: 0, width: 841.89, height: (841.89 * c.height) / c.width });
      blob = new Blob([await D.save()], { type: "application/pdf" }); name = base + ".pdf";
    }
    await saveFile(blob, name);
    toast("Schedule saved");
  } catch (e) { toast("Not saved. Try again"); }
}

/** Drag ⠿ to reorder works. Cards move in the DOM while dragging; React's order is restored before the state changes. */
function dragWork(ev, s) {
  if (ev.button > 0) return;
  ev.preventDefault();
  const card = ev.currentTarget.closest(".wk"), box = card.parentNode, start = [...box.querySelectorAll(":scope>.wk")];
  let y = ev.clientY, run = true;
  card.classList.add("drag");
  const place = () => {
    const others = [...box.querySelectorAll(":scope>.wk")].filter((c) => c !== card), next = others.find((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
    if (next) { if (card.nextElementSibling !== next) box.insertBefore(card, next); }
    else if (others.length && others.at(-1).nextElementSibling !== card) others.at(-1).after(card);
  };
  const move = (e) => { y = e.clientY; place(); };
  const scroll = () => { if (!run) return; const d = y < 90 ? -9 : y > innerHeight - 130 ? 9 : 0; if (d) { scrollBy(0, d); place(); } requestAnimationFrame(scroll); };
  const end = () => {
    run = false;
    removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end);
    card.classList.remove("drag");
    const order = [...box.querySelectorAll(":scope>.wk")].map((c) => +c.dataset.i);
    const anchor = start.at(-1).nextSibling;
    for (const c of start) box.insertBefore(c, anchor);
    if (order.some((n, i) => n !== i)) { s.tasks = order.map((n) => s.tasks[n]); applySch(s, "Order updated"); }
  };
  addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  scroll();
}

export function ScheduleDetail() {
  const { jobs } = useStore();
  const sj = +useParams().id, job = jobs[sj];
  const list = useRef();
  useEffect(() => { if (!(logoImg.complete && logoImg.naturalWidth)) { const f = () => refresh(); logoImg.addEventListener("load", f); return () => logoImg.removeEventListener("load", f); } }, []);
  if (!job?.sch) return <Navigate to="/schedule" replace />;
  const s = schFor(job, ui.schOpt), j = schView(job, s);
  const show = (o) => { ui.schOpt = o; ui.sday = null; refresh(); };
  /** Puts another version of the shown schedule in its place. */
  const replace = (v) => { if (s.opt) v.opt = s.opt; if (s === job.sch) job.sch = v; else job.schAlts[job.schAlts.indexOf(s)] = v; };
  normalise(s);
  const day = ui.sday || (today() >= s.start && today() <= s.end ? today() : s.start), on = s.tasks.filter((t) => t.from <= day && t.to >= day);
  const icons = schIcons(s.tasks);
  const setTask = (i, k, v) => {
    const t = s.tasks[i];
    if (k == "done") t.done = Math.max(0, Math.min(100, +v || 0));
    else if (k == "name") t.name = v;
    else if (okDate(v)) { t[k] = v; if (t.from > t.to) t[k == "from" ? "to" : "from"] = v; }
    normalise(s); commit();
  };
  const shiftWork = (i, d) => {
    const l = s.tasks, k = i + d;
    if (k < 0 || k >= l.length) return;
    [l[i], l[k]] = [l[k], l[i]];
    applySch(s, "Order updated");
    setTimeout(() => list.current?.querySelectorAll(".grip")[k]?.focus());
  };
  const remove = () => {
    const alts = job.schAlts || [], main = s === job.sch, name = alts.length ? j.schLabel + " schedule" : "schedule", next = main && alts[0];
    confirmDelete({
      title: `Delete ${alts.length ? name : "work schedule"}?`,
      text: `The ${name} for ${short(j.name)} (${s.tasks.length} works) will be removed. ${next ? `The ${next.opt} schedule is then used for the project.` : "The project stays."}`,
      yes: "Delete schedule",
      onYes: () => {
        const put = (sch, list) => { job.sch = sch; if (list.length) job.schAlts = list; else delete job.schAlts; };
        const was = job.sch, list = [...alts], money = next && { rec: next.rec, paid: next.paid };
        const undo = () => offerUndo("Schedule deleted", () => { if (next) for (const k of ["rec", "paid"]) { if (money[k] === undefined) delete next[k]; else next[k] = money[k]; } put(was, list); });
        if (!alts.length) { later(() => go("/schedule"), () => { delete job.sch; undo(); }); return; }
        if (main) moveMoney(job, next);
        put(main ? next : was, main ? list.slice(1) : list.filter((x) => x !== s));
        ui.schOpt = ui.sday = null; commit(); undo();
      },
    });
  };
  const chart = drawSch(j).toDataURL("image/png");
  return <>
    <button onClick={() => { ui.sday = ui.schOpt = null; go("/schedule"); }}>← All schedules</button>
    <H2 text={short(j.name)}>{short(j.name)} <small>{j.place}</small></H2>
    <OptionCard job={job} s={s} show={show} />
    <Fragment key={j.schLabel}>
    <div className="card"><small>Project dates, taken from your works</small><b className="n" id="schrange" style={{ fontSize: 20 }}>{dmy(s.start)} to {dmy(s.end)}</b></div>
    <CopyCard j={j} sj={sj} replace={replace} />
    <PhaseCard s={s} j={j} />
    <PayCard j={j} />
    <div className="card">
      <label>Overall completed is based on<select value={s.mode || "works"} onChange={(e) => { s.mode = e.target.value; if (s.mode == "own" && s.own == null) s.own = 0; commit(); }}>
        {[["works", "Number of works (each counts equally)"], ["days", "Days (longer works count more)"], ["own", "My own figure"]].map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </select></label>
      {s.mode == "own" && <label>Overall completed %<In type="number" min="0" max="100" value={s.own} onCommit={(v) => { s.own = Math.max(0, Math.min(100, Math.round(+v || 0))); commit(); }} /></label>}
      <details><summary id="schsum">Overall {overall(s)}% · how is it worked out?</summary><div id="schhow"><HowCalc s={s} /></div></details>
    </div>
    <div className="gantt"><img id="schimg" className="slide" alt={`Work schedule chart for ${short(j.name)}`} src={chart} onClick={() => showImg(chart)} /></div>
    <small>Swipe sideways to see the whole chart.</small>
    <p><button className="p" onClick={() => exportSch(j, "png")}>Download image</button> <button className="p" onClick={() => exportSch(j, "pdf")}>Download PDF</button></p>
    <div className="card">
      <label>What happens on<DateIn value={day} onCommit={(v) => { ui.sday = v; commit(); }} /></label>
      {on.length ? on.map((t, k) => <div key={k} className="row"><span>{t.name}</span><strong>{t.done}%</strong></div>) : <small>No work planned on this date.</small>}
    </div>
    <H2>Works and progress</H2>
    <p className="m">The chart updates as you change a work. Drag ⠿ to change the order.</p>
    <div ref={list}>
      {s.tasks.map((t, i) => <div key={keyOf(t)} className="card wk" data-i={i}>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <button className="grip" aria-label={`Drag to reorder ${t.name}. Arrow keys also move it`} onPointerDown={(e) => dragWork(e, s)} onKeyDown={(e) => { if (e.key == "ArrowUp" || e.key == "ArrowDown") { e.preventDefault(); shiftWork(i, e.key == "ArrowUp" ? -1 : 1); } }}>⠿</button>
          <In aria-label="Work name" value={t.name} onCommit={(v) => setTask(i, "name", v)} />
          <button aria-label="Remove work" onClick={() => { s.tasks.splice(i, 1); applySch(s, "Work removed"); }}>✕</button>
        </div>
        <div className="grid">
          <label>From<DateIn value={t.from} onCommit={(v) => setTask(i, "from", v)} /></label>
          <label>To<DateIn value={t.to} onCommit={(v) => setTask(i, "to", v)} /></label>
        </div>
        <div className="grid">
          <label>Completed % · <span className="days">{dnum(t.to) - dnum(t.from) + 1} days</span><In type="number" min="0" max="100" step="5" value={t.done} onCommit={(v) => setTask(i, "done", v)} /></label>
          <label><span className="lab"><Ico n={icons[i]} />Icon</span><select value={t.ic || ""} onChange={(e) => { t.ic = e.target.value; applySch(s, "Icon updated"); }}><option value="">Automatic</option>{Object.entries(ICON_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
      </div>)}
    </div>
    <button onClick={() => { s.tasks.push({ name: "New work", from: s.end, to: s.end, done: 0 }); applySch(s, "Work added at the bottom"); }}>+ Add work</button> <button className="p" onClick={() => applySch(s)}>Update chart</button>
    </Fragment>
    {j.id && <Docs section="schedule" jobId={j.id} title="Meeting and activity documents" cats={["Meeting", ...new Set(s.tasks.map((t) => t.name).filter(Boolean))]} hint="Pick the meeting or work the PDF belongs to, then upload. Minutes, approvals, method statements…" />}
    <p className="delrow"><DeleteButton onClick={remove}>Delete this {job.schAlts?.length ? j.schLabel + " " : ""}schedule</DeleteButton></p>
  </>;
}
