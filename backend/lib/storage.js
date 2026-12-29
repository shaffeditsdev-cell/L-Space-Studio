// Where the backend keeps its data.
//
//   Supabase (when SUPABASE_URL and SUPABASE_SECRET_KEY are set):
//     documents (accounts, sessions, studio data, shares, announcements) -> table public.lspace_documents
//     files (shared designs, bill photos)                                -> private Storage buckets
//   Amazon S3 (when S3_BUCKET is set): one private bucket
//     documents -> docs/<name>      files -> shared/<name>, uploads/<name>
//     Turn on bucket versioning so every save is kept (free history and backups).
//     Credentials come from the standard AWS chain: the instance's attached access, or AWS_ACCESS_KEY_ID /
//     AWS_SECRET_ACCESS_KEY in .env. Region from AWS_REGION (default ap-south-1, Mumbai).
//   Local (otherwise): JSON files in backend/data and files on disk, as before.
//
// Documents are loaded into memory once at start-up (initStorage) and written through on every change,
// so request handling stays synchronous and fast. Run ONE backend instance per database.
// The table has row-level security on and no policies: only the secret key (server side) can reach it.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand, ListObjectsV2Command, ListObjectVersionsCommand, HeadBucketCommand } from "@aws-sdk/client-s3";

const here = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(here, "..", "data"));
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(here, "..", "uploads"));
const TABLE = "lspace_documents";
// documents: PDFs the admin attaches to leads, projects, designs, schedules, billing, money and people (lib/documents.js).
const BUCKETS = { shared: path.join(DATA_DIR, "shared"), uploads: UPLOAD_DIR, documents: path.join(DATA_DIR, "documents"), daily: path.join(DATA_DIR, "daily") };
// daily: photos and videos of the day's work (lib/daily.js).

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const S3_BUCKET = process.env.S3_BUCKET || "";
export const mode = S3_BUCKET ? "s3" : url && key ? "supabase" : "local";
const sb = mode === "supabase" ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
// S3_ENDPOINT is only for testing against a local S3-compatible server; leave it unset on AWS.
const s3 = mode === "s3"
  ? new S3Client({ region: process.env.AWS_REGION || "ap-south-1", ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT, forcePathStyle: true } : {}) })
  : null;
const DOC_PREFIX = "docs/";
const isMissing = (e) => e?.name === "NoSuchKey" || e?.name === "NotFound" || e?.$metadata?.httpStatusCode === 404;

if (mode === "local") for (const d of [DATA_DIR, ...Object.values(BUCKETS)]) fs.mkdirSync(d, { recursive: true });

/* ---------- documents ---------- */
const cache = new Map();
let ready = mode === "local";

export function docGet(name) {
  if (!ready) throw new Error(`Storage used before initStorage(): ${name}`);
  if (cache.has(name)) return cache.get(name);
  if (mode === "local") {
    try { const v = JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8")); cache.set(name, v); return v; }
    catch (e) { if (e.code !== "ENOENT") throw new Error(`Could not read ${name}: ${e.message}`); }
  }
  return undefined;
}

const queues = new Map();
/** Saves a document. Writes of the same document run one at a time, in order; failures are retried. */
export function docSet(name, value) {
  cache.set(name, value);
  const snapshot = JSON.stringify(value);
  const next = (queues.get(name) || Promise.resolve()).then(() => writeDoc(name, snapshot)).catch((e) => console.error(`Could not save ${name}:`, e.message || e));
  queues.set(name, next);
  return next;
}

async function writeDoc(name, snapshot) {
  if (mode === "local") {
    const file = path.join(DATA_DIR, name), tmp = file + "." + process.pid + ".tmp";
    await fs.promises.writeFile(tmp, snapshot, { mode: 0o600 });
    await fs.promises.rename(tmp, file);
    return;
  }
  if (mode === "s3") {
    for (let attempt = 1; ; attempt++) {
      try {
        await s3.send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: DOC_PREFIX + name, Body: snapshot, ContentType: "application/json" }));
        return;
      } catch (e) {
        if (attempt >= 4) throw e;
        await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
      }
    }
  }
  for (let attempt = 1; ; attempt++) {
    const { error } = await sb.from(TABLE).upsert({ key: name, value: JSON.parse(snapshot), updated_at: new Date().toISOString() });
    if (!error) return;
    if (attempt >= 4) throw new Error(error.message);
    await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
  }
}

/** Waits for every pending write (used on shutdown). */
export const flushWrites = () => Promise.all([...queues.values()]);

/* ---------- files ---------- */
const safe = (name) => { if (!/^[\w.-]{1,120}$/.test(name)) throw new Error("Bad file name"); return name; };

export async function blobPut(bucket, name, buf, mime) {
  if (mode === "local") return fs.promises.writeFile(path.join(BUCKETS[bucket], safe(name)), buf, { mode: 0o600 });
  if (mode === "s3") {
    if (!BUCKETS[bucket]) throw new Error("Unknown bucket");
    await s3.send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: `${bucket}/${safe(name)}`, Body: buf, ContentType: mime }));
    return;
  }
  const { error } = await sb.storage.from(bucket).upload(safe(name), buf, { contentType: mime, upsert: true });
  if (error) throw new Error("Could not store the file: " + error.message);
}

/** Stores a file that is already on this machine's disk, without reading it all into memory (long videos). */
export async function blobPutFile(bucket, name, from, mime, size) {
  if (mode === "local") return fs.promises.copyFile(from, path.join(BUCKETS[bucket], safe(name)));
  if (mode === "s3") {
    if (!BUCKETS[bucket]) throw new Error("Unknown bucket");
    const hash = crypto.createHash("sha256");
    for await (const c of fs.createReadStream(from)) hash.update(c);
    const ChecksumSHA256 = hash.digest("base64"); // S3 refuses the file if anything changed on the way
    for (let attempt = 1; ; attempt++) {
      try {
        await s3.send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: `${bucket}/${safe(name)}`, Body: fs.createReadStream(from), ContentLength: size, ContentType: mime, ChecksumSHA256 }));
        return;
      } catch (e) {
        if (attempt >= 3) throw e;
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      }
    }
  }
  return blobPut(bucket, name, await fs.promises.readFile(from), mime);
}

/** A readable stream of the file, or of one part of it ({ start, end }, both included). null if it does not exist. */
export async function blobStream(bucket, name, range) {
  if (mode === "local") {
    const f = path.join(BUCKETS[bucket], safe(name));
    return fs.existsSync(f) ? fs.createReadStream(f, range || {}) : null;
  }
  if (mode === "s3") {
    if (!BUCKETS[bucket]) throw new Error("Unknown bucket");
    try { return (await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: `${bucket}/${safe(name)}`, ...(range ? { Range: `bytes=${range.start}-${range.end}` } : {}) }))).Body; }
    catch (e) { if (isMissing(e)) return null; throw e; }
  }
  const buf = await blobGet(bucket, name);
  return buf && Readable.from([range ? buf.subarray(range.start, range.end + 1) : buf]);
}

/** The file's bytes, or null if it does not exist. */
export async function blobGet(bucket, name) {
  if (mode === "local") {
    try { return await fs.promises.readFile(path.join(BUCKETS[bucket], safe(name))); }
    catch (e) { if (e.code === "ENOENT") return null; throw e; }
  }
  if (mode === "s3") {
    if (!BUCKETS[bucket]) throw new Error("Unknown bucket");
    try {
      const r = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: `${bucket}/${safe(name)}` }));
      return Buffer.from(await r.Body.transformToByteArray());
    } catch (e) { if (isMissing(e)) return null; throw e; }
  }
  const { data, error } = await sb.storage.from(bucket).download(safe(name));
  if (error) { if (/not.?found|404|400/i.test(error.message + (error.statusCode || "") + (error.status || ""))) return null; throw new Error(error.message); }
  return Buffer.from(await data.arrayBuffer());
}

export async function blobRemove(bucket, name) {
  if (mode === "local") return fs.promises.rm(path.join(BUCKETS[bucket], safe(name)), { force: true });
  if (mode === "s3") {
    if (!BUCKETS[bucket]) throw new Error("Unknown bucket");
    await s3.send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: `${bucket}/${safe(name)}` }));
    return;
  }
  const { error } = await sb.storage.from(bucket).remove([safe(name)]);
  if (error) throw new Error(error.message);
}

/** Deletes a file and every older version the bucket keeps of it, so its space is really free. Only for daily work:
 *  the versions of docs/ are the backups of the business data and must stay. Returns false when only the plain delete worked. */
export async function blobPurge(bucket, name) {
  if (bucket !== "daily") throw new Error("Only daily work files can be purged");
  if (mode !== "s3") { await blobRemove(bucket, name); return true; }
  const Key = `${bucket}/${safe(name)}`;
  try {
    const l = await s3.send(new ListObjectVersionsCommand({ Bucket: S3_BUCKET, Prefix: Key }));
    const all = [...(l.Versions || []), ...(l.DeleteMarkers || [])].filter((v) => v.Key === Key && v.VersionId); // Prefix also finds longer names
    if (!all.length) throw new Error("no versions listed");
    for (const v of all) await s3.send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key, VersionId: v.VersionId }));
    return true;
  } catch (e) {
    console.error(`Could not delete every version of ${Key}:`, e.name || "", e.message);
    await blobRemove(bucket, name);
    return false;
  }
}

/* ---------- start-up ---------- */
export async function initStorage() {
  if (mode === "local") { ready = true; return; }
  if (mode === "s3") return initS3();

  const { data, error } = await sb.from(TABLE).select("key,value");
  if (error) {
    const missing = /does not exist|schema cache|relation/i.test(error.message);
    throw new Error(missing
      ? `Supabase table "${TABLE}" not found. Open your Supabase project > SQL Editor and run backend/supabase/schema.sql once, then restart.`
      : `Could not reach Supabase: ${error.message}. Check SUPABASE_URL and SUPABASE_SECRET_KEY in backend/.env.`);
  }
  for (const b of Object.keys(BUCKETS)) {
    const { error: e } = await sb.storage.createBucket(b, { public: false });
    if (e && !/already exists|duplicate/i.test(e.message)) throw new Error(`Could not create Storage bucket "${b}": ${e.message}`);
  }
  for (const row of data) cache.set(row.key, row.value);
  ready = true;
  if (!data.length) await migrateLocal();
}

async function initS3() {
  try { await s3.send(new HeadBucketCommand({ Bucket: S3_BUCKET })); }
  catch (e) {
    const code = e?.$metadata?.httpStatusCode;
    throw new Error(code === 404
      ? `S3 bucket "${S3_BUCKET}" not found. Create it (private, region ${process.env.AWS_REGION || "ap-south-1"}) or fix S3_BUCKET in backend/.env.`
      : `Could not reach S3 bucket "${S3_BUCKET}": ${e.name || e.message}. Check this server's AWS access and AWS_REGION.`);
  }
  const keys = [];
  let token;
  do {
    const r = await s3.send(new ListObjectsV2Command({ Bucket: S3_BUCKET, Prefix: DOC_PREFIX, ContinuationToken: token }));
    for (const o of r.Contents || []) keys.push(o.Key);
    token = r.IsTruncated ? r.NextContinuationToken : undefined;
  } while (token);
  for (const k of keys) {
    const r = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: k }));
    cache.set(k.slice(DOC_PREFIX.length), JSON.parse(await r.Body.transformToString()));
  }
  ready = true;
  if (!keys.length) await migrateLocal();
}

/** First Supabase start with an empty table: copy what this machine already has in backend/data and uploads. */
async function migrateLocal() {
  const docs = fs.existsSync(DATA_DIR) ? fs.readdirSync(DATA_DIR).filter((f) => f.endsWith(".json")) : [];
  let files = 0;
  for (const f of docs) {
    try { await writeDoc(f, fs.readFileSync(path.join(DATA_DIR, f), "utf8")); cache.set(f, JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), "utf8"))); }
    catch (e) { console.error(`Could not copy ${f} to ${mode}:`, e.message); }
  }
  for (const [bucket, dir] of Object.entries(BUCKETS)) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (f.startsWith(".")) continue;
      const ext = f.split(".").pop(), mime = { pdf: "application/pdf", jpg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", "3gp": "video/3gpp" }[ext];
      if (!mime) continue;
      try { await blobPut(bucket, f, fs.readFileSync(path.join(dir, f)), mime); files++; } catch (e) { console.error(`Could not copy ${f}:`, e.message); }
    }
  }
  if (docs.length || files) console.log(`Copied ${docs.length} data file(s) and ${files} file(s) from this machine to ${mode === "s3" ? "S3" : "Supabase"}. The local copies were left in place.`);
}
