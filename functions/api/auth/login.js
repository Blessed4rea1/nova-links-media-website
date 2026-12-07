// POST /api/auth/login  { password }  →  { ok, token, expiresAt }
// Locks an IP out for 15 minutes after 5 wrong passwords.
import { json, readBody, safeEqual, handleError, HttpError, clean, sameOrigin } from "../../../lib/utils.js";
import { issueToken, adminConfigured, ipHash, lockoutMinutes, recordAttempt, MAX_FAILED_LOGINS } from "../../../lib/auth.js";

export async function onRequestPost({ request, env }) {
  try {
    if (!sameOrigin(request)) throw new HttpError(403, "Forbidden.");
    if (!adminConfigured(env)) {
      return json({ ok: false, error: "Admin is not configured. Set an ADMIN_PASSWORD secret (12+ characters) in Cloudflare." }, 503);
    }
    const hash = await ipHash(request, env);
    const wait = await lockoutMinutes(env, hash);
    if (wait) {
      return json({ ok: false, error: `Too many failed attempts. Try again in ${wait} minute${wait === 1 ? "" : "s"}.` }, 429);
    }
    const body = await readBody(request, 2000);
    const password = clean(body.password, 500);
    const good = password.length > 0 && safeEqual(password, env.ADMIN_PASSWORD);
    await recordAttempt(env, hash, good);
    if (!good) {
      await new Promise((r) => setTimeout(r, 600));
      const left = MAX_FAILED_LOGINS - (await countRecentFailures(env, hash));
      return json({ ok: false, error: left > 0 ? `Incorrect password. ${left} attempt${left === 1 ? "" : "s"} left.` : "Too many failed attempts. Try again in 15 minutes." }, 401);
    }
    const { token, expiresAt } = await issueToken(env);
    return json({ ok: true, token, expiresAt });
  } catch (err) {
    return handleError(err);
  }
}

async function countRecentFailures(env, hash) {
  const r = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM admin_login_attempts WHERE ip_hash = ? AND success = 0 AND attempted_at > datetime('now','-15 minutes')`
  ).bind(hash).first();
  return r?.n || 0;
}

export const onRequest = () => json({ ok: false, error: "Method not allowed." }, 405, { Allow: "POST" });
