// Password hashing with scrypt (built into Node, memory-hard, salted per password).
// Stored format: scrypt$N$r$p$saltB64$hashB64, so the cost can be raised later without breaking old hashes.
import crypto from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(crypto.scrypt);
const N = 2 ** 15, R = 8, P = 1, KEYLEN = 64;
const MAXMEM = 128 * N * R * 2;

export const MIN_PASSWORD = 10;

export function passwordProblem(pw) {
  if (typeof pw !== "string" || pw.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters`;
  if (pw.length > 200) return "Password is too long";
  return null;
}

export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(pw, salt, KEYLEN, { N, r: R, p: P, maxmem: MAXMEM });
  return ["scrypt", N, R, P, salt.toString("base64"), hash.toString("base64")].join("$");
}

export async function verifyPassword(pw, stored) {
  if (typeof pw !== "string" || typeof stored !== "string") return false;
  const [kind, n, r, p, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const want = Buffer.from(hash, "base64");
  const got = await scrypt(pw, Buffer.from(salt, "base64"), want.length, { N: +n, r: +r, p: +p, maxmem: 128 * +n * +r * 2 });
  return crypto.timingSafeEqual(got, want);
}

// A real hash to compare against when the email is unknown, so response time does not reveal which emails exist.
let dummy = null;
export async function burnTime(pw) {
  dummy ||= await hashPassword(crypto.randomBytes(12).toString("hex"));
  await verifyPassword(String(pw || ""), dummy);
}
