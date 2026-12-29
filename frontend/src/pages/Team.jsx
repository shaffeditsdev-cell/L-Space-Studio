// Team: employees and subcontractors, who is in today, what each looks after and what is open for them.
import { useState } from "react";
import { db, ui, commit, refresh } from "../store/db.js";
import { go } from "../lib/nav.js";
import { toast } from "../lib/fx.js";
import { openSheet, closeSheet, confirmDelete } from "../components/Sheet.jsx";
import { Pills, Line, None, Few } from "../components/kit.jsx";
import { Docs } from "../components/Docs.jsx";
import { today, short, rs } from "../lib/core.js";
import { KINDS, GROUPS, typeOf, isIn, inText, everything, isOpen, byDue, dueText, count, recNow } from "../lib/biz.js";
import { removeAt } from "../store/actions.jsx";

const punch = (p) => { if (isIn(p)) { p.in = ""; } else { p.in = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }); p.inD = today(); } commit(); };
const openOf = (p) => everything().filter((x) => x.who == p.n && isOpen(x)).sort(byDue);

function Member({ p, full }) {
  const l = full ? openOf(p) : [], late = l.filter((x) => x.st == "Late").length;
  return <div className="k-mem"><button className="k-who" onClick={() => openMember(p)}><i className={"k-av" + (isIn(p) ? " in" : "")} style={{ fontStyle: "normal" }}>{short(p.n)[0] || "?"}</i><span><b>{short(p.n)}</b><small>{full ? p.r || "Role not set" : inText(p)}</small>
    {full && <small>{p.job || "No type of work set"}. {l.length ? count(l.length, "open item") : "Nothing open"}{late > 0 && <span className="bad">, {late} late</span>}</small>}</span></button>
    <button className="k-in" aria-pressed={isIn(p)} aria-label={`${short(p.n)}, ${isIn(p) ? "in, tap to mark out" : "not in, tap to mark in"}`} onClick={() => punch(p)}>{isIn(p) ? "In" : "Mark in"}</button></div>;
}
/** The list of people in two groups. full: with their role and open work. only: "Employee" or "Subcontractor". */
export function Members({ full, only }) {
  if (!db.team.length) return <None>No team members yet. Add them under Team.</None>;
  return GROUPS.filter(([g]) => !only || g == only).map(([g, n]) => { const l = db.team.filter((p) => typeOf(p) == g); return (l.length > 0 || only) && <div key={g}><p className="k-group">{n}<span>{l.filter(isIn).length} of {l.length} in</span></p>{l.map((p) => <Member key={p.id || p.n} p={p} full={full} />)}{!l.length && <None>No {n.toLowerCase()} yet.</None>}</div>; });
}

export const openMember = (p) => openSheet(function MemberSheet() {
  const l = openOf(p), pay = recNow(p.n);
  return <>
    <div className="row"><h2 style={{ margin: 0 }}>{short(p.n)}</h2><button onClick={closeSheet}>Close</button></div>
    <p className="m">{[typeOf(p), p.r, p.job].filter(Boolean).join(" · ")}<br />{inText(p)}{pay && !pay.to ? ` · ${rs(pay.amt)} a month` : ""}</p>
    <p className="row k-btns">{p.phone && <a className="btn" href={"tel:" + p.phone}>Call {p.phone}</a>}<button className="p" onClick={() => punch(p)}>{isIn(p) ? "Mark out" : "Mark in"}</button><button onClick={() => editMember(p)}>Edit</button></p>
    <h3>Open work ({l.length})</h3>
    {l.length ? <Few n={6}>{l.map((x, i) => <Line key={i} t={x.n} s={x.p} v={dueText(x)} bad={x.st == "Late"} onClick={() => { closeSheet(); go(x.go); }} />)}</Few> : <None>Nothing open.</None>}
    {p.id && <Docs section="people" refId={p.id} heading={false} title={`Documents for ${short(p.n)}`} cats={["Employment agreement", "Offer letter", "ID or KYC", "Other"]} hint="Agreements, offer letters and ID documents. Only the admin can see these." />}
  </>;
}, short(p.n));

/** Add or edit a person. Everything given to them follows a new name. group: which kind a new person is; then(name): runs once they are added. */
export const editMember = (p, group, then) => openSheet(function MemberForm() {
  const [type, setType] = useState(p ? typeOf(p) : group ? group : ui.tf == "Subcontractor" ? "Subcontractor" : "Employee"), [err, setErr] = useState("");
  const save = (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target)), n = d.n.trim(), old = p?.n;
    if (!n) { setErr("Add a name."); return; }
    if (db.team.some((x) => x != p && x.n.toLowerCase() == n.toLowerCase())) { setErr("Someone on the team already has this name."); return; }
    const x = { n, type, r: d.r.trim(), phone: d.phone.trim(), job: d.job };
    if (!p) { db.team.push(x); then?.(n); }
    else {
      Object.assign(p, x);
      if (old != n) {
        db.jobs.forEach((j) => { (j.todo || []).forEach((t) => { if (t.who == old) t.who = n; }); (j.sch?.tasks || []).forEach((w) => { if (w.who == old) w.who = n; }); (j.costs || []).forEach((c) => { if (c.who == old) c.who = n; }); });
        db.office.rec.forEach((x) => { if (x.who == old) { x.who = x.s = x.n = n; } }); db.office.costs.forEach((c) => { if (c.who == old) c.who = n; });
      }
    }
    commit(); closeSheet(); toast(p ? "Saved" : "Team member added");
  };
  return <form onSubmit={save}>
    <h2 style={{ marginTop: 0 }}>{p ? "Team member" : "New team member"}</h2>
    <Pills label="Group" value={type} list={GROUPS.map(([g]) => g)} onChange={setType} />
    <label>Name<input name="n" required defaultValue={p?.n || ""} /></label>
    <label>{type == "Employee" ? "Role" : "Business name or trade"}<input name="r" defaultValue={p?.r || ""} /></label>
    <label>Phone<input name="phone" type="tel" defaultValue={p?.phone || ""} /></label>
    <label>Looks after<select name="job" defaultValue={p?.job || ""}><option value="">No fixed type of work</option>{[...KINDS, "Lead calls"].map((k) => <option key={k}>{k}</option>)}</select></label>
    <p className="m">Works of this type go to the first person who looks after it. You can choose anyone in the project's schedule.{p ? " If they have a login, it is matched by name: update it under Logins after changing the name." : ""}</p>
    {err && <p className="warn" role="alert">{err}</p>}
    <p className="row">{p ? <button type="button" onClick={() => confirmDelete({ title: "Remove from the team?", text: `${short(p.n)} will be removed. Works, tasks and costs that mention them are kept.`, yes: "Remove", onYes: () => removeAt(db.team, db.team.indexOf(p), "Team member removed") })}>Remove</button> : <button type="button" onClick={closeSheet}>Cancel</button>}<button className="p">Save</button></p>
  </form>;
}, "Team member");

export default function TeamList() {
  const f = ui.tf, n = (g) => db.team.filter((p) => typeOf(p) == g).length;
  return <>
    <p className="m">Your employees and subcontractors.{db.team.length ? ` ${db.team.filter(isIn).length} of ${db.team.length} are in today.` : ""}</p>
    <Pills label="Group" value={f} list={[["All", "All " + db.team.length], ...GROUPS.map(([g, t]) => [g, `${t} ${n(g)}`])]} onChange={(v) => { ui.tf = v; refresh(); }} />
    <section className="k-box" style={{ marginTop: 10 }}><Members full only={f == "All" ? "" : f} /></section>
  </>;
}
