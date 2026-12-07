// Shared helpers for Cloudflare Pages Functions (not a route — lives outside /functions)

export const json = (data, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders },
  });

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Trim, strip control characters and cap length. Returns "" for non-strings. */
export const clean = (value, max = 200) =>
  typeof value === "string" ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max) : "";

export const isUrl = (v) => {
  try { const u = new URL(v); return u.protocol === "https:" || u.protocol === "http:"; } catch { return false; }
};

export async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time string comparison (for the admin password). */
export function safeEqual(a, b) {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) diff |= (ea[i] || 0) ^ (eb[i] || 0);
  return diff === 0;
}

/** Read the JSON body safely (limits size). */
export async function readBody(request, maxBytes = 20_000) {
  const type = request.headers.get("content-type") || "";
  if (!type.includes("application/json")) throw new HttpError(415, "Expected JSON.");
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, "Submission too large.");
  try { return JSON.parse(text); } catch { throw new HttpError(400, "Invalid JSON."); }
}

export class HttpError extends Error {
  constructor(status, message, fields) { super(message); this.status = status; this.fields = fields; }
}

/**
 * Basic anti-spam: honeypot, too-fast submissions, and a per-IP rate limit
 * (max 5 submissions per table per 10 minutes, based on a salted IP hash).
 */
export async function spamChecks({ request, env, body, table }) {
  if (clean(body.company_website)) return { silentlyDrop: true };          // honeypot filled → bot
  if (Number(body.elapsed_ms) > 0 && Number(body.elapsed_ms) < 2500) return { silentlyDrop: true }; // filled in <2.5s

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const ipHash = await sha256(`${env.IP_SALT || "nova-links-salt"}:${ip}`);
  const { n } = await env.DB
    .prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ip_hash = ? AND updated_at > datetime('now', '-10 minutes')`)
    .bind(ipHash).first();
  if (n >= 5) throw new HttpError(429, "Too many submissions. Please try again in a few minutes.");
  return { ipHash };
}

/** Optional: email notification via Resend (https://resend.com) if RESEND_API_KEY is set. */
export async function notify(env, subject, lines) {
  if (!env.RESEND_API_KEY || !env.NOTIFY_EMAIL) return;
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env.NOTIFY_FROM || "Nova Links Media <noreply@novalinksmedia.com>",
        to: env.NOTIFY_EMAIL.split(",").map((s) => s.trim()),
        subject,
        text: lines.filter(Boolean).join("\n"),
      }),
    });
  } catch (e) {
    console.error("notify failed", e);
  }
}

export function handleError(err) {
  if (err instanceof HttpError) return json({ ok: false, error: err.message, fields: err.fields }, err.status);
  console.error(err);
  return json({ ok: false, error: "Something went wrong on our side. Please try again or email partnerships@novalinksmedia.com." }, 500);
}

/**
 * True if the request comes from this website (or has no Origin header, e.g. same-origin GET).
 * Blocks other websites from submitting forms or calling the admin API in a visitor's browser.
 */
export function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) {
    const site = request.headers.get("Sec-Fetch-Site");
    return !site || site === "same-origin" || site === "none";
  }
  try { return new URL(origin).host === new URL(request.url).host; } catch { return false; }
}
