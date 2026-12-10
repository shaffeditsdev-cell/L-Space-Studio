// Bottom sheet (#sheet) used for forms, the item library and the photo viewer.
import { useSyncExternalStore } from "react";
import { commit, useStore } from "../store/db.js";
import { AutoIco } from "./ui.jsx";

let current = null, n = 0;
const subs = new Set();
const notify = () => subs.forEach((f) => f());

/** Opens the sheet with a component. It re-renders whenever app data changes. */
export function openSheet(Comp, label = "Work library") { current = { Comp, label, key: ++n }; notify(); }
export function closeSheet() { current = null; notify(); }

export function Sheet() {
  useStore();
  const c = useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => current);
  return (
    <div id="sheet" hidden={!c} onClick={(e) => { if (e.target === e.currentTarget) closeSheet(); }}>
      <div role="dialog" aria-label={c?.label || "Work library"}>{c && <c.Comp key={c.key} />}</div>
    </div>
  );
}

/* ---------- simple forms (the original form()) ---------- */
export function openForm(title, fields, done) {
  openSheet(function FormSheet() {
    return <>
      <h2 style={{ marginTop: 0 }}><AutoIco text={title} />{title}</h2>
      <form onSubmit={(e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); closeSheet(); done(d); commit(); }}>
        {fields}
        <p className="row"><button type="button" onClick={closeSheet}>Cancel</button><button className="p">Save</button></p>
      </form>
    </>;
  });
}

export function showImg(u) {
  openSheet(function Photo() {
    return <><button onClick={closeSheet}>Close</button><img alt="Bill photo" style={{ width: "100%", marginTop: 10 }} src={u} /></>;
  });
}
