// Bottom sheet (#sheet) used for forms, the item library and the photo viewer.
import { useState, useSyncExternalStore } from "react";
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
/** check(values): return a sentence to stop the save and keep the form open, or nothing to go on. */
export function openForm(title, fields, done, check) {
  openSheet(function FormSheet() {
    const [err, setErr] = useState("");
    return <>
      <h2 style={{ marginTop: 0 }}><AutoIco text={title} />{title}</h2>
      <form onSubmit={(e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)), stop = check && check(d); if (stop) { setErr(stop); return; } closeSheet(); done(d); commit(); }}>
        {fields}
        {err && <p className="warn" role="alert">{err}</p>}
        <p className="row"><button type="button" onClick={closeSheet}>Cancel</button><button className="p">Save</button></p>
      </form>
    </>;
  });
}

export function showImg(u, alt = "Bill photo") {
  openSheet(function Photo() {
    return <><button onClick={closeSheet}>Close</button><img alt={alt} style={{ width: "100%", marginTop: 10 }} src={u} /></>;
  });
}

/** A question with a clear yes button (nothing is deleted). */
export function ask({ title, text, yes = "Yes", no = "Cancel", onYes }) {
  openSheet(function Ask() {
    return <>
      <h2 style={{ marginTop: 0 }}>{title}</h2>
      {[].concat(text || []).map((t, i) => <p key={i}>{t}</p>)}
      <p className="row"><button onClick={closeSheet}>{no}</button><button className="p" onClick={() => { closeSheet(); onYes(); }}>{yes}</button></p>
    </>;
  }, title);
}

/** "Are you sure?" before deleting something. `also` adds one tick box (label) whose value reaches onYes. */
export function confirmDelete({ title, text, also, yes = "Delete", onYes }) {
  openSheet(function ConfirmDelete() {
    return <>
      <h2 style={{ marginTop: 0 }}>{title}</h2>
      <p>{text}</p>
      <form onSubmit={(e) => { e.preventDefault(); const tick = !!e.target.also?.checked; closeSheet(); onYes(tick); commit(); }}>
        {also && <label className="line check"><input type="checkbox" name="also" /><span>{also}</span></label>}
        <p className="m">This cannot be undone.</p>
        <p className="row"><button type="button" onClick={closeSheet}>Cancel</button><button className="p">{yes}</button></p>
      </form>
    </>;
  }, title);
}

/** The Delete button at the foot of a screen or on a row. */
export const DeleteButton = ({ children, onClick, small }) => (
  <button type="button" className={"del" + (small ? " sm" : "")} onClick={onClick}>
    <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg>{children}
  </button>
);
