import { ui, useStore, commit } from "../store/db.js";
import { H2, Seg } from "../components/ui.jsx";
import { rs, short, sum } from "../lib/core.js";
import { newPerson, removeAt } from "../store/actions.jsx";
import Logins from "./Logins.jsx";
import Sharing from "./Sharing.jsx";
import TeamList, { editMember } from "./Team.jsx";
import { openSheet, closeSheet, confirmDelete, DeleteButton } from "../components/Sheet.jsx";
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
const delPerson = (list, k, kind) => confirmDelete({ title: `Delete ${kind}?`, text: `${short(list[k].n)} will be removed from ${kind == "vendor" ? "Vendors" : "Team"}. Bills and tasks that mention them are kept.`, yes: `Delete ${kind}`, onYes: () => removeAt(list, k, kind[0].toUpperCase() + kind.slice(1) + " deleted") });

const Row = ({ n, sub, right }) => (
  <div className="line">
    <span className="row" style={{ flexWrap: "nowrap" }}><span className="av">{short(n)[0] || "?"}</span><span>{short(n)}<small style={{ display: "block" }}>{sub}</small></span></span>
    <span>{right}</span>
  </div>
);

export default function People() {
  const { bills, vendors } = useStore();
  const s = ["vendors", "logins", "sharing"].includes(ui.seg.people) ? ui.seg.people : "team";
  return <>
    <div className="row"><H2 style={{ margin: 0 }}>Team</H2>{s == "team" ? <button className="p" onClick={() => editMember(null)}>+ Add member</button> : s == "vendors" && <button className="p" onClick={() => newPerson("vendor")}>+ Add vendor</button>}</div>
    <Seg value={s} options={[["team", "Team"], ["vendors", "Vendors"], ["logins", "Logins"], ["sharing", "Sharing"]]} onChange={(v) => { ui.seg.people = v; commit(); }} />
    {s == "logins" ? <Logins /> : s == "sharing" ? <Sharing /> : s == "team" ? <TeamList /> : <div className="card">
      {vendors.length ? null : <p className="m">No vendors yet.</p>}
      {vendors.map((v, k) => {
        const d = sum(bills.filter((b) => b.v == v.n && !b.paid), (b) => b.a);
        return <Row key={v.id || k} n={v.n} sub={`${v.k}${v.p ? " · " + v.p : ""}`} right={<span className="row" style={{ flexWrap: "nowrap" }}>{d ? <strong>{rs(d)}</strong> : <small>Settled</small>}<DocsButton p={v} kind="vendor" /><DeleteButton small onClick={() => delPerson(vendors, k, "vendor")}>Delete</DeleteButton></span>} />;
      })}
    </div>}
  </>;
}
