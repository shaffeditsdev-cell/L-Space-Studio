// Small shared building blocks. They render the same markup and class names as the original HTML strings.
import { useEffect, useRef, useState } from "react";
import { ICON, iconFor } from "../lib/icons.js";
import { openDatePicker, dateLabel } from "./datePicker.js";

/* ---------- icons ---------- */
export const Ico = ({ n }) => (
  <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[n] || ICON.ruler} /></svg>
);
/** The original added icons to headings, chips and cards by reading their text. Same rules here. */
export function AutoIco({ text, def = null }) {
  const t = String(text ?? "");
  if (!t || t.length > 70 || /^good /i.test(t)) return null;
  const n = iconFor(t, def);
  return n ? <Ico n={n} /> : null;
}
const textOf = (c) => (Array.isArray(c) ? c.map(textOf).join("") : typeof c === "string" || typeof c === "number" ? String(c) : c?.props ? textOf(c.props.children) : "");

export const H2 = ({ children, text, ...p }) => <h2 {...p}><AutoIco text={text ?? textOf(children)} />{children}</h2>;
export const H3 = ({ children, text, ...p }) => <h3 {...p}><AutoIco text={text ?? textOf(children)} />{children}</h3>;
/** Chip button (inside .chips): icon from its text, no default. */
export const Chip = ({ children, text, on, ...p }) => <button className={on ? "on" : ""} {...p}><AutoIco text={text ?? textOf(children)} />{children}</button>;
/** Title of a .card.job: icon from its text, default "home". */
export const JobTitle = ({ children }) => <strong><AutoIco text={textOf(children)} def="home" />{children}</strong>;

export const Ring = ({ p }) => <span className="ring" style={{ "--p": p }}><span>{p}%</span></span>;

export function Seg({ value, options, onChange }) {
  return <div className="seg">{options.map(([v, t]) => <button key={v} className={value == v ? "on" : ""} onClick={() => onChange(v)}>{t}</button>)}</div>;
}

/* ---------- form fields ----------
   Inputs are uncontrolled and save on the native "change" event (on blur or Enter), like the original
   onchange handlers. That keeps typing smooth and lets the voice bar and date picker fill them. */
function useCommit(ref, value, onCommit) {
  const cb = useRef(onCommit);
  cb.current = onCommit;
  useEffect(() => {
    const el = ref.current;
    const h = () => cb.current && cb.current(el.value, el);
    el.addEventListener("change", h);
    return () => el.removeEventListener("change", h);
  }, []);
  useEffect(() => {
    const el = ref.current;
    const v = value ?? "";
    if (el && document.activeElement !== el && el.value !== String(v)) el.value = v;
  }, [value]);
}

export function In({ value, onCommit, type = "text", ...p }) {
  const ref = useRef();
  useCommit(ref, value, onCommit);
  return <input ref={ref} type={type} defaultValue={value ?? ""} {...p} />;
}
export function Area({ value, onCommit, ...p }) {
  const ref = useRef();
  useCommit(ref, value, onCommit);
  return <textarea ref={ref} defaultValue={value ?? ""} {...p} />;
}
/** Labelled input, the original fld(). Number fields are clamped at 0. */
export const Fld = ({ label, value, onCommit, type = "text", ...p }) => (
  <label>{label}<In type={type} value={value} onCommit={(v) => onCommit(type == "number" ? Math.max(0, +v) : v)} {...p} /></label>
);
export const AreaFld = ({ label, value, onCommit, rows }) => (
  <label>{label}<Area rows={rows} value={value} onCommit={onCommit} /></label>
);
export const Sel = ({ label, value, options, onChange, name }) => (
  <label>{label}<select name={name} value={value == null ? undefined : String(value)} onChange={(e) => onChange && onChange(e.target.value)}>
    {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
  </select></label>
);

/** Date field: hidden native date input plus the wheel picker button, as the original swap() produced. */
export function DateIn({ value, onCommit, name, required }) {
  const ref = useRef(), btn = useRef();
  const [label, setLabel] = useState(dateLabel(value));
  useCommit(ref, value, (v, el) => { setLabel(dateLabel(v)); onCommit && onCommit(v, el); });
  useEffect(() => { setLabel(dateLabel(ref.current.value)); }, [value]);
  return <>
    <input ref={ref} type="date" className="wd" tabIndex={-1} name={name} required={required} defaultValue={value ?? ""} onFocus={() => btn.current?.focus()} />
    <button ref={btn} type="button" className="datebtn" onClick={(e) => { e.preventDefault(); openDatePicker(ref.current, btn.current); }}>{label}</button>
  </>;
}
export const DateFld = ({ label, value, onCommit, name, required }) => (
  <label>{label}<DateIn value={value} onCommit={onCommit} name={name} required={required} /></label>
);
