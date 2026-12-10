// Named fields for sheet forms (the original inp() and opt()). Values are read with FormData on submit.
import { DateIn } from "./ui.jsx";

export function Inp({ n, l, t = "text", required = true, def, ...p }) {
  if (t == "date") return <label>{l}<DateIn name={n} value={def} required={required} /></label>;
  return <label>{l}<input name={n} type={t} required={required} defaultValue={def} {...p} /></label>;
}
export function Opt({ n, l, list, val }) {
  return <label>{l}<select name={n} defaultValue={val == null ? undefined : String(val)}>{list.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;
}
