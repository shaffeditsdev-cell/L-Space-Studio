import { ui, useStore, commit } from "../store/db.js";
import { H2, Seg } from "../components/ui.jsx";
import { rs, short, sum, dueIn, live, todo } from "../lib/core.js";
import { newLead, newPerson, openP } from "../store/actions.jsx";
import Logins from "./Logins.jsx";
import Sharing from "./Sharing.jsx";
import Clients, { openClient } from "./Clients.jsx";
import { openSheet, closeSheet, confirmDelete, DeleteButton } from "../components/Sheet.jsx";
import { toast } from "../lib/fx.js";
import { Docs } from "../components/Docs.jsx";

/** Agreements and other PDFs for one team member or vendor, filed under their stable id. Admin only, never shown to clients. */
const PERSON_CATS = { team: ["Employment agreement", "Offer letter", "ID or KYC", "Other"], vendor: ["Vendor agreement", "Rate card", "GST or KYC", "Other"] };
function DocsButton({ p, kind }) {
  if (!p.id) return null;
  return <button onClick={() => openSheet(function PersonDocs() {
    return <>
      <div className="row"><h2 style={{ margin: 0 }}>{short(p.n)}<small style={{ display: "block", fontSize: 13, fontWeight: 400 }}>{kind == "team" ? p.r || "Team" : p.k || "Vendor"} · documents</small></h2><button onClick={closeSheet}>Close</button></div>
      <Docs section="people" refId={p.id} heading={false} title={`Documents for ${short(p.n)}`} cats={PERSON_CATS[kind]} hint="Agreements, offer letters and ID documents. Only the admin can see these." />
    </>;
  }, `Documents for ${short(p.n)}`)}>Documents</button>;
}

/** Removes a vendor or team member from the list. Their bills and tasks keep the name as written. */
const delPerson = (list, k, kind) => confirmDelete({ title: `Delete ${kind}?`, text: `${short(list[k].n)} will be removed from ${kind == "vendor" ? "Vendors" : "Team"}. Bills and tasks that mention them are kept.`, yes: `Delete ${kind}`, onYes: () => { list.splice(k, 1); toast(kind[0].toUpperCase() + kind.slice(1) + " deleted"); } });

const Row = ({ n, sub, right }) => (
  <div className="line">
    <span className="row" style={{ flexWrap: "nowrap" }}><span className="av">{short(n)[0] || "?"}</span><span>{short(n)}<small style={{ display: "block" }}>{sub}</small></span></span>
    <span>{right}</span>
  </div>
);

export default function People() {
  const { jobs, bills, vendors, team } = useStore();
  const s = ui.seg.people, names = [...new Set(jobs.map((j) => j.name))];
  const add = s == "clients" ? () => openClient(null) : s == "vendors" ? () => newPerson("vendor") : () => newPerson("team");
  return <>
    <div className="row"><H2 style={{ margin: 0 }}>People</H2>{s != "logins" && s != "sharing" && <button className="p" onClick={add}>+ Add</button>}</div>
    <Seg value={s} options={[["clients", "Clients"], ["vendors", "Vendors"], ["team", "Team"], ["logins", "Logins"], ["sharing", "Sharing"]]} onChange={(v) => { ui.seg.people = v; commit(); }} />
    {s == "logins" ? <Logins /> : s == "sharing" ? <Sharing /> : s == "clients" ? <Clients /> : <div className="card">
      {s == "clients" ? (names.length ? null : <p className="m">No clients yet.</p>) : s == "vendors" ? (vendors.length ? null : <p className="m">No vendors yet.</p>) : team.length ? null : <p className="m">No team members yet.</p>}
      {s == "clients" ? names.map((n) => {
        const l = jobs.map((j, i) => ({ j, i })).filter((x) => x.j.name == n), d = sum(l, (x) => dueIn(x.j));
        return <Row key={n} n={n} sub={`${l.length} project${l.length > 1 ? "s" : ""}${l[0].j.phone ? " · " + l[0].j.phone : ""}${d ? " · owes " + rs(d) : ""}`} right={<button onClick={() => openP(l[0].i)}>Open</button>} />;
      }) : s == "vendors" ? vendors.map((v, k) => {
        const d = sum(bills.filter((b) => b.v == v.n && !b.paid), (b) => b.a);
        return <Row key={k} n={v.n} sub={`${v.k}${v.p ? " · " + v.p : ""}`} right={<span className="row" style={{ flexWrap: "nowrap" }}>{d ? <strong>{rs(d)}</strong> : <small>Settled</small>}<DocsButton p={v} kind="vendor" /><DeleteButton small onClick={() => delPerson(vendors, k, "vendor")}>Delete</DeleteButton></span>} />;
      }) : team.map((p, k) => {
        const n = sum(jobs.filter(live), (j) => todo(j).filter((t) => !t.done && t.who == p.n).length);
        return <Row key={k} n={p.n} sub={p.r} right={<span className="row" style={{ flexWrap: "nowrap" }}><small>{n} open task{n == 1 ? "" : "s"}</small><DocsButton p={p} kind="team" /><DeleteButton small onClick={() => delPerson(team, k, "team member")}>Delete</DeleteButton></span>} />;
      })}
    </div>}
  </>;
}
