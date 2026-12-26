// Building blocks of the Overview, Business, Team and project screens.
import { useEffect, useRef, useState } from "react";
import { go } from "../lib/nav.js";
import { openSheet, closeSheet } from "./Sheet.jsx";
import { shortDay, plus, dueText, subOf, neg } from "../lib/biz.js";

/** Card with a pink marker in its heading. side: small text or button on the right. */
export const Box = ({ title, side, children, className = "" }) => <section className={"k-box " + className}><div className="k-head"><h2>{title}</h2>{side && <span className="k-side">{side}</span>}</div>{children}</section>;
export const None = ({ children }) => <p className="k-none">{children}</p>;
/** One tappable line: title, small text below, value on the right. */
export const Line = ({ t, s, v, bad, onClick }) => {
  const body = <><span><b>{t}</b>{s && <small>{s}</small>}</span>{v != null && v !== "" && <em className={bad ? "bad" : ""}>{v}{onClick && " ›"}</em>}</>;
  return onClick ? <button className="k-line" onClick={onClick}>{body}</button> : <div className="k-line">{body}</div>;
};
/** Shows the first n children, the rest behind "Show more". */
export const Few = ({ n = 4, children }) => { const l = [children].flat(9).filter(Boolean); return <>{l.slice(0, n)}{l.length > n && <details className="k-more"><summary>Show {l.length - n} more</summary>{l.slice(n)}</details>}</>; };
export const Tabs = ({ value, list, onChange, label }) => {
  const ref = useRef();
  // on a phone the row is wider than the screen: bring the chosen tab into view
  useEffect(() => { const r = ref.current, b = r?.querySelector("[aria-pressed=true]"); if (b) r.scrollLeft = b.offsetLeft - r.offsetLeft - (r.clientWidth - b.offsetWidth) / 2; }, [value]);
  return <div className="k-stick"><div className="k-tabs" ref={ref} role="group" aria-label={label} style={{ gridTemplateColumns: `repeat(${list.length},auto)` }}>{list.map((t) => { const [k, n] = Array.isArray(t) ? t : [t, t]; return <button key={k} aria-pressed={k == value} onClick={() => onChange(k)}>{n}</button>; })}</div></div>;
};
export const Pills = ({ value, list, onChange, label }) => <div className="k-pills" role="group" aria-label={label}>{list.map((t) => { const [k, n] = Array.isArray(t) ? t : [t, t]; return <button key={k} aria-pressed={k == value} onClick={() => onChange(k)}>{n}</button>; })}</div>;
export const Track = ({ p }) => <span className="k-track"><i style={{ width: Math.max(0, Math.min(100, p || 0)) + "%" }} /></span>;
/** Number tile that opens the list behind it. */
export const Stat = ({ n, t, on, bad, onClick }) => <button className={"k-stat" + (on ? " on" : "")} onClick={onClick}><b className={bad ? "bad" : ""}>{n}</b><span>{t}</span></button>;

/** Opens the list behind a number. rows(): [{t, s, v, bad, go}], read again whenever the data changes. */
export function openList(title, rows, sub) {
  openSheet(function List() {
    const l = rows();
    return <>
      <div className="row" style={{ flexWrap: "nowrap" }}><h2 style={{ margin: 0 }}>{title}</h2><button onClick={closeSheet}>Close</button></div>
      <p className="m" style={{ margin: "4px 0 10px" }}>{sub ? sub(l) : `${l.length} in the list`}</p>
      {l.length ? l.map((x, i) => <Line key={i} {...x} onClick={x.go || x.onClick ? () => { if (x.go) { closeSheet(); go(x.go); } else x.onClick(); } : undefined} />) : <None>Nothing here right now.</None>}
    </>;
  }, title);
}
export const openWorks = (title, list) => openList(title, () => list().map((x) => ({ t: x.n, s: subOf(x), v: x.st == "Completed" ? "Done" : dueText(x), bad: x.st == "Late", go: x.go })));
export const WorkLine = ({ x }) => <Line t={x.n} s={subOf(x)} v={dueText(x)} bad={x.st == "Late"} onClick={() => go(x.go)} />;

export const Spark = ({ a }) => { const m = Math.max(1, ...a), n = Math.max(1, a.length - 1); return <svg className="k-spark" viewBox="0 0 80 26" preserveAspectRatio="none" aria-hidden="true"><path d={a.map((v, i) => `${i ? "L" : "M"}${((i / n) * 78 + 1).toFixed(1)} ${(24 - (v / m) * 21).toFixed(1)}`).join("")} /></svg>; };

/** Two running totals over the same number of days: this period (solid) and the one before (dashed). */
export function Lines({ now, was, from, label, unit }) {
  const ref = useRef(), [W, setW] = useState(320), [at, setAt] = useState(null);
  useEffect(() => { const o = new ResizeObserver(() => setW(Math.max(260, ref.current?.clientWidth || 320))); o.observe(ref.current); return () => o.disconnect(); }, []);
  const run = (l) => { let t = 0; return l.map((v) => (t += v)); }, a = run(now), b = run(was), n = a.length;
  const H = 200, L = 32, Rr = 10, T = 12, B = 26, top = Math.max(2, Math.ceil(Math.max(...a, ...b) / 2) * 2);
  const x = (i) => L + (i / Math.max(1, n - 1)) * (W - L - Rr), y = (v) => H - B - (v / top) * (H - T - B), path = (l) => l.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const move = (e) => { const r = ref.current.getBoundingClientRect(); setAt(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - L) / (W - L - Rr)) * (n - 1))))); };
  return <div className="k-chart" ref={ref} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: ${a[n - 1]} ${unit}, ${b[n - 1]} in the period before`}>
      {[0, top / 2, top].map((v) => <g key={v}><path className="gl" d={`M${L} ${y(v)}H${W - Rr}`} /><text x={L - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
      {[0, Math.floor((n - 1) / 2), n - 1].map((i, k) => <text key={k} x={x(i)} y={H - 6} textAnchor={["start", "middle", "end"][k]}>{shortDay(plus(from, i))}</text>)}
      <path className="was" d={path(b)} /><path className="now" d={path(a)} />
      {at != null && <><path className="gl" d={`M${x(at)} ${T}V${H - B}`} /><circle className="dot" cx={x(at)} cy={y(a[at])} r="5" /></>}
    </svg>
    {at != null && <div className="k-tip" style={x(at) > W / 2 ? { left: L } : { right: Rr }}><b>{shortDay(plus(from, at))}</b>{a[at]} {unit}<br />{b[at]} in the period before</div>}
  </div>;
}

/** How a profit was worked out, line by line. x: from biz.profit(). */
export const Breakup = ({ x, label = "Profit" }) => <>
  {x.L.map(([n, v, sub]) => <div key={n} className={"k-line" + (sub ? " total" : "")}><span>{n}</span><em>{neg(v)}</em></div>)}
  <div className="k-line total"><span>{x.v < 0 ? label.replace("Profit", "Loss").replace("profit", "loss") : label}</span><em className={x.v < 0 ? "bad" : ""}>{neg(x.v)}{x.m != null && ` · ${x.m}%`}</em></div>
</>;
