// Putting the work of a quotation or invoice in order: one short list of every section and item.
// Drag the handle (mouse or finger) or use the arrows. While dragging only a line shows the new place; the move is made on release.
import { useRef, useState } from "react";
import { ui, commit, useStore } from "../store/db.js";
import { moveItem, moveSection } from "../lib/core.js";
import { openSheet, closeSheet } from "./Sheet.jsx";

const Grip = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14" /></svg>;

function ArrangeSheet({ q }) {
  useStore();
  const box = useRef(null), [over, setOver] = useState(null), [held, setHeld] = useState("");
  const S = q.sections, done = () => { ui.open = ""; commit(); };
  /** One step up or down. At the edge of a section the item goes on into the next one. */
  const step = (a, b, d) => {
    if (d < 0) { if (b > 0) moveItem(S, a, b, a, b - 1); else if (a > 0) moveItem(S, a, b, a - 1, S[a - 1].items.length); else return; }
    else if (b < S[a].items.length - 1) moveItem(S, a, b, a, b + 2); else if (a < S.length - 1) moveItem(S, a, b, a + 1, 0); else return;
    done();
  };
  const stepSec = (a, d) => { if (S[a + d]) { moveSection(S, a, a + d); done(); } };
  const spot = (y) => {
    const rows = [...box.current.querySelectorAll("[data-r]")];
    let r = rows.find((e) => y < e.getBoundingClientRect().bottom) || rows[rows.length - 1];
    const c = r.getBoundingClientRect(), [a, b] = r.dataset.r.split("-").map(Number);
    return { a, b, after: y > c.top + c.height / 2 };
  };
  const start = (e, a, b) => {
    if (e.button) return;
    e.preventDefault();
    const scroller = box.current.parentElement; let y = e.clientY, last = null, raf, moved = false;
    setHeld(a + "-" + b);
    const look = () => { if (moved) { last = spot(y); setOver(last); } };
    const tick = () => { const c = scroller.getBoundingClientRect(), d = y < c.top + 70 ? -9 : y > c.bottom - 70 ? 9 : 0; if (d && moved) { scroller.scrollTop += d; look(); } raf = requestAnimationFrame(tick); };
    const move = (v) => { if (v.pointerId != e.pointerId) return; if (Math.abs(v.clientY - e.clientY) > 4) moved = true; y = v.clientY; look(); };
    const end = (v) => {
      if (v.pointerId != e.pointerId) return;
      cancelAnimationFrame(raf); removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end);
      setHeld(""); setOver(null);
      if (v.type != "pointerup" || !last) return;
      if (b < 0) { if (last.a != a) { moveSection(S, a, last.a); done(); } return; }
      // Over a section's name: its first place, or (upper half) the end of the section above.
      if (last.b < 0 && !last.after && last.a > 0) moveItem(S, a, b, last.a - 1, S[last.a - 1].items.length);
      else moveItem(S, a, b, last.a, last.b < 0 ? 0 : last.b + (last.after ? 1 : 0));
      done();
    };
    addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end); raf = requestAnimationFrame(tick);
  };
  const cls = (a, b) => (held == a + "-" + b ? " held" : "") + (over && over.a == a && (held.endsWith("--1") ? b < 0 : over.b == b) ? (over.after && !held.endsWith("--1") ? " after" : " before") : "");
  let n = 0;
  return <div ref={box} className="ar">
    <div className="row ar-head"><h2 style={{ margin: 0 }}>Arrange work</h2><button className="p" onClick={closeSheet}>Done</button></div>
    <p className="m">Drag the lines on the left, or use the arrows. Items can move to another section. The numbers follow.</p>
    {S.map((s, a) => <div key={a}>
      <div className={"ar-row ar-sec" + cls(a, -1)} data-r={a + "--1"}><button className="ar-grip" aria-label={`Drag section ${s.name}`} onPointerDown={(e) => start(e, a, -1)}><Grip /></button><b>{s.name || "Section " + (a + 1)}</b><button aria-label={`Move section ${s.name} up`} disabled={!a} onClick={() => stepSec(a, -1)}>↑</button><button aria-label={`Move section ${s.name} down`} disabled={a == S.length - 1} onClick={() => stepSec(a, 1)}>↓</button></div>
      {s.items.map((x, b) => { n++; return <div key={b} className={"ar-row" + cls(a, b)} data-r={a + "-" + b}><button className="ar-grip" aria-label={`Drag item ${n}`} onPointerDown={(e) => start(e, a, b)}><Grip /></button><span>{n}. {x.title || "New item"}</span><button aria-label={`Move item ${n} up`} disabled={!a && !b} onClick={() => step(a, b, -1)}>↑</button><button aria-label={`Move item ${n} down`} disabled={a == S.length - 1 && b == s.items.length - 1} onClick={() => step(a, b, 1)}>↓</button></div>; })}
      {!s.items.length && <p className="m ar-none">No work here yet.</p>}
    </div>)}
  </div>;
}
export const openArrange = (q) => openSheet(() => <ArrangeSheet q={q} />, "Arrange work");

/** Under an item's title: step up or down, jump to any place, or add forgotten work right here. */
export function MoveRow({ q, a, b, n, onAdd }) {
  const S = q.sections, put = (to, k) => { const at = moveItem(S, a, b, to, k); ui.open = to + "-" + at; commit(); };
  let c = 0;
  return <div className="mv">
    <button aria-label={`Move item ${n} up`} disabled={!a && !b} onClick={() => (b ? put(a, b - 1) : put(a - 1, S[a - 1].items.length))}>↑</button>
    <button aria-label={`Move item ${n} down`} disabled={a == S.length - 1 && b == S[a].items.length - 1} onClick={() => (b < S[a].items.length - 1 ? put(a, b + 2) : put(a + 1, 0))}>↓</button>
    <select aria-label={`Move item ${n} to another place`} value="" onChange={(e) => { const [to, k] = e.target.value.split("-").map(Number); put(to, to == a && k > b ? k + 1 : k); }}>
      <option value="" disabled>Move to…</option>
      {S.map((s, sa) => <optgroup key={sa} label={s.name || "Section " + (sa + 1)}>
        {s.items.map((x, sb) => { c++; return <option key={sb} value={sa + "-" + sb} disabled={sa == a && sb == b}>{`${c}. ${(x.title || "New item").slice(0, 60)}`}</option>; })}
        {sa != a && <option value={sa + "-" + s.items.length}>At the end of {s.name || "Section " + (sa + 1)}</option>}
      </optgroup>)}
    </select>
    <button onClick={onAdd}>+ Add above</button>
  </div>;
}
