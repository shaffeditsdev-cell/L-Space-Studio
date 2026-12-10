// Small JSON-file persistence: the whole file is kept in memory and written atomically
// (write to a temp file, then rename) so a crash never leaves a half-written file.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data"));
fs.mkdirSync(DATA_DIR, { recursive: true });

export function jsonFile(name, fallback) {
  const file = path.join(DATA_DIR, name);
  let value;
  try { value = JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (e) {
    if (e.code !== "ENOENT") throw new Error(`Could not read ${file}: ${e.message}`);
    value = typeof fallback === "function" ? fallback() : fallback;
  }
  let writing = Promise.resolve();
  return {
    get: () => value,
    /** Replaces the value and queues a write. Writes run one at a time, in order. */
    set(next) {
      value = next;
      const snapshot = JSON.stringify(value);
      writing = writing.then(async () => {
        const tmp = file + "." + process.pid + ".tmp";
        await fs.promises.writeFile(tmp, snapshot, { mode: 0o600 });
        await fs.promises.rename(tmp, file);
      }).catch((e) => console.error(`Could not save ${file}:`, e));
      return writing;
    },
    save() { return this.set(value); },
  };
}
