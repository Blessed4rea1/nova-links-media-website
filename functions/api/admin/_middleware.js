// Protects everything under /api/admin/* with the ADMIN_PASSWORD secret.
import { json, safeEqual } from "../../../lib/utils.js";

export async function onRequest(context) {
  const { request, env } = context;
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12) {
    return json({ ok: false, error: "Admin is not configured. Set an ADMIN_PASSWORD secret (12+ characters) in Cloudflare." }, 503);
  }
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token || !safeEqual(token, env.ADMIN_PASSWORD)) {
    await new Promise((r) => setTimeout(r, 400)); // slow down guessing
    return json({ ok: false, error: "Unauthorised." }, 401);
  }
  return context.next();
}
