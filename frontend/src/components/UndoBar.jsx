// Bar shown after a delete: "Quotation deleted · Undo". Sits above the phone bottom bar.
import { useEffect } from "react";
import { useUndo, runUndo, dismissUndo, UNDO_MS } from "../lib/undo.js";
import { commit } from "../store/db.js";
import { toast } from "../lib/fx.js";

export function UndoBar() {
  const o = useUndo();
  // Ctrl+Z / Cmd+Z also undoes, unless typing in a field (the browser's own undo works there).
  useEffect(() => {
    const key = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() != "z" || e.shiftKey) return;
      if (e.target.closest?.("input,textarea,select,[contenteditable]")) return;
      if (runUndo()) { e.preventDefault(); commit(); toast("Restored"); }
    };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  }, []);
  if (!o) return null;
  return <div id="undo" role="status" key={o.id}>
    <span>{o.text}</span>
    <button className="undo-b" onClick={() => { if (runUndo()) { commit(); toast("Restored"); } }}>Undo</button>
    <button className="undo-x" aria-label="Dismiss" onClick={dismissUndo}>×</button>
    <i style={{ animationDuration: UNDO_MS + "ms" }} aria-hidden="true" />
  </div>;
}
