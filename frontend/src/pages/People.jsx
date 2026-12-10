import { ui, useStore, commit } from "../store/db.js";
import { H2, Seg } from "../components/ui.jsx";
import { rs, short, sum, dueIn, live, todo } from "../lib/core.js";
import { newLead, newPerson, openP } from "../store/actions.jsx";
import Logins from "./Logins.jsx";
import Sharing from "./Sharing.jsx";

const Row = ({ n, sub, right }) => (
  <div className="line">
    <span className="row" style={{ flexWrap: "nowrap" }}><span className="av">{short(n)[0] || "?"}</span><span>{short(n)}<small style={{ display: "block" }}>{sub}</small></span></span>
    <span>{right}</span>
  </div>
);

export default function People() {
  const { jobs, bills, vendors, team } = useStore();
  const s = ui.seg.people, names = [...new Set(jobs.map((j) => j.name))];
  const add = s == "clients" ? newLead : s == "vendors" ? () => newPerson("vendor") : () => newPerson("team");
  return <>
    <div className="row"><H2 style={{ margin: 0 }}>People</H2>{s != "logins" && s != "sharing" && <button className="p" onClick={add}>+ Add</button>}</div>
    <Seg value={s} options={[["clients", "Clients"], ["vendors", "Vendors"], ["team", "Team"], ["logins", "Logins"], ["sharing", "Sharing"]]} onChange={(v) => { ui.seg.people = v; commit(); }} />
    {s == "logins" ? <Logins /> : s == "sharing" ? <Sharing /> : <div className="card">
      {s == "clients" ? (names.length ? null : <p className="m">No clients yet.</p>) : s == "vendors" ? (vendors.length ? null : <p className="m">No vendors yet.</p>) : team.length ? null : <p className="m">No team members yet.</p>}
      {s == "clients" ? names.map((n) => {
        const l = jobs.map((j, i) => ({ j, i })).filter((x) => x.j.name == n), d = sum(l, (x) => dueIn(x.j));
        return <Row key={n} n={n} sub={`${l.length} project${l.length > 1 ? "s" : ""}${l[0].j.phone ? " · " + l[0].j.phone : ""}${d ? " · owes " + rs(d) : ""}`} right={<button onClick={() => openP(l[0].i)}>Open</button>} />;
      }) : s == "vendors" ? vendors.map((v, k) => {
        const d = sum(bills.filter((b) => b.v == v.n && !b.paid), (b) => b.a);
        return <Row key={k} n={v.n} sub={`${v.k}${v.p ? " · " + v.p : ""}`} right={d ? <strong>{rs(d)}</strong> : <small>Settled</small>} />;
      }) : team.map((p, k) => {
        const n = sum(jobs.filter(live), (j) => todo(j).filter((t) => !t.done && t.who == p.n).length);
        return <Row key={k} n={p.n} sub={p.r} right={<small>{n} open task{n == 1 ? "" : "s"}</small>} />;
      })}
    </div>}
  </>;
}
