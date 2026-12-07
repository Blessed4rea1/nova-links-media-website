// Admin session tokens and login brute-force protection.
// A token is "<expiry-ms>.<hmac-hex>", signed with a key derived from ADMIN_PASSWORD
// (and SESSION_SECRET if set). Changing the password instantly invalidates every token.

import { sha256, safeEqual } from "./utils.js";

const TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MINUTES = 15;

async function hmacHex(env, message) {
  const secret = `${env.SESSION_SECRET || ""}|${env.ADMIN_PASSWORD}|nova-admin-v1`;
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function issueToken(env) {
  const exp = Date.now() + TOKEN_TTL_MS;
  return { token: `${exp}.${await hmacHex(env, `admin:${exp}`)}`, expiresAt: exp };
}

export async function verifyToken(env, token) {
  if (!token || typeof token !== "string") return false;
  const [expStr, sig] = token.split(".");
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || !sig || exp < Date.now()) return false;
  return safeEqual(sig, await hmacHex(env, `admin:${exp}`));
}

export function adminConfigured(env) {
  return typeof env.ADMIN_PASSWORD === "string" && env.ADMIN_PASSWORD.length >= 12;
}

async function ensureTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS admin_login_attempts (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       ip_hash TEXT NOT NULL,
       attempted_at TEXT NOT NULL DEFAULT (datetime('now')),
       success INTEGER NOT NULL DEFAULT 0
     )`
  ).run();
}

export async function ipHash(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  return sha256(`${env.IP_SALT || "nova-links-salt"}:${ip}`);
}

/** Returns minutes remaining on a lockout, or 0 if this IP may try to log in. */
export async function lockoutMinutes(env, hash) {
  await ensureTable(env);
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS n, MIN(attempted_at) AS first FROM admin_login_attempts
     WHERE ip_hash = ? AND success = 0 AND attempted_at > datetime('now', ?)`
  ).bind(hash, `-${LOCKOUT_MINUTES} minutes`).first();
  if (!row || row.n < MAX_FAILED_LOGINS) return 0;
  const first = new Date(row.first.replace(" ", "T") + "Z").getTime();
  return Math.max(1, Math.ceil((first + LOCKOUT_MINUTES * 60000 - Date.now()) / 60000));
}

export async function recordAttempt(env, hash, success) {
  await ensureTable(env);
  await env.DB.prepare(`INSERT INTO admin_login_attempts (ip_hash, success) VALUES (?, ?)`)
    .bind(hash, success ? 1 : 0).run();
  if (success) {
    await env.DB.prepare(`DELETE FROM admin_login_attempts WHERE ip_hash = ? AND success = 0`).bind(hash).run();
  }
  // housekeeping: keep 30 days of history
  await env.DB.prepare(`DELETE FROM admin_login_attempts WHERE attempted_at < datetime('now', '-30 days')`).run();
}
