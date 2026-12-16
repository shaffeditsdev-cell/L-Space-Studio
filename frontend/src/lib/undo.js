// "Deleted · Undo" bar. Each delete hands over a function that puts the item back.
// Only the latest delete can be undone, for a few seconds (a new delete replaces the offer).
import { useSyncExternalStore } from "react";

let offer = null, timer = null;
const subs = new Set(), notify = () => subs.forEach((f) => f());
export const UNDO_MS = 10000;

export function offerUndo(text, restore) {
  clearTimeout(timer);
  offer = { text, restore, id: Date.now() };
  timer = setTimeout(dismissUndo, UNDO_MS);
  notify();
}
export function dismissUndo() { clearTimeout(timer); offer = null; notify(); }
/** Runs the restore once; returns false when the offer has expired. */
export function runUndo() { const o = offer; dismissUndo(); if (!o) return false; o.restore(); return true; }
export const useUndo = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => offer);
