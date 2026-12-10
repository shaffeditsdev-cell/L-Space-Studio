// One named JSON document, kept in memory and saved through lib/storage.js (Supabase or local files).
// The value is read on first use, after initStorage() has loaded everything at start-up.
import { docGet, docSet } from "./storage.js";
export { DATA_DIR } from "./storage.js";

export function jsonFile(name, fallback) {
  let value, loaded = false;
  const load = () => {
    if (!loaded) {
      const v = docGet(name);
      value = v !== undefined ? v : typeof fallback === "function" ? fallback() : fallback;
      loaded = true;
    }
    return value;
  };
  return {
    get: load,
    /** Replaces the value and queues a save. Saves run one at a time, in order. */
    set(next) { value = next; loaded = true; return docSet(name, value); },
    save() { return docSet(name, load()); },
  };
}
