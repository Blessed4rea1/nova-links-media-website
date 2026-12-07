// Protects everything under /api/admin/* — requires a valid, unexpired session token
// from /api/auth/login, and blocks cross-site requests that change data.
import { json, sameOrigin } from "../../../lib/utils.js";
import { verifyToken, adminConfigured } from "../../../lib/auth.js";

export async function onRequest(context) {
  const { request, env } = context;
  if (!adminConfigured(env)) {
    return json({ ok: false, error: "Admin is not configured. Set an ADMIN_PASSWORD secret (12+ characters) in Cloudflare." }, 503);
  }
  if (request.method !== "GET" && !sameOrigin(request)) {
    return json({ ok: false, error: "Forbidden." }, 403);
  }
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!(await verifyToken(env, token))) {
    return json({ ok: false, error: "Unauthorised." }, 401);
  }
  const res = await context.next();
  const out = new Response(res.body, res);
  out.headers.set("Cache-Control", "no-store");
  out.headers.set("X-Robots-Tag", "noindex, nofollow");
  return out;
}
