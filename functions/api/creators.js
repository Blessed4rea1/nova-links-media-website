// POST /api/creators — creator sign-up
import { json, clean, EMAIL_RE, isUrl, readBody, spamChecks, notify, handleError, HttpError, sameOrigin } from "../../lib/utils.js";

const PLATFORMS = ["Instagram", "TikTok", "YouTube", "Snapchat", "Twitch", "X (Twitter)", "LinkedIn", "Pinterest", "Other"];
const FOLLOWERS = ["Under 1K", "1K – 10K", "10K – 50K", "50K – 100K", "100K – 500K", "500K – 1M", "1M+"];

export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    if (!sameOrigin(request)) throw new HttpError(403, "Forbidden.");
    const body = await readBody(request);

    const d = {
      full_name: clean(body.full_name, 120),
      email: clean(body.email, 160).toLowerCase(),
      phone: clean(body.phone, 40),
      country: clean(body.country, 80),
      primary_platform: clean(body.primary_platform, 40),
      handle: clean(body.handle, 80),
      profile_url: clean(body.profile_url, 300),
      followers_range: clean(body.followers_range, 40),
      niche: clean(body.niche, 300),
      other_platforms: clean(body.other_platforms, 300),
      message: clean(body.message, 2000),
      marketing_opt_in: body.marketing_opt_in === true ? 1 : 0,
    };

    const fields = {};
    if (!d.full_name) fields.full_name = "Please enter your name.";
    if (!EMAIL_RE.test(d.email)) fields.email = "Please enter a valid email address.";
    if (!d.country) fields.country = "Please enter your country.";
    if (!PLATFORMS.includes(d.primary_platform)) fields.primary_platform = "Please choose a platform.";
    if (!d.handle) fields.handle = "Please enter your handle.";
    if (d.profile_url && !isUrl(d.profile_url)) fields.profile_url = "Please enter a valid link.";
    if (!FOLLOWERS.includes(d.followers_range)) fields.followers_range = "Please choose a range.";
    if (body.consent !== true) fields.consent = "Please agree to the privacy terms.";
    if (Object.keys(fields).length) throw new HttpError(422, "Please check the highlighted fields.", fields);

    const spam = await spamChecks({ request, env, body, table: "creators" });
    if (spam.silentlyDrop) return json({ ok: true, message: "Thanks — we'll be in touch." });

    const existing = await env.DB.prepare("SELECT id FROM creators WHERE email = ?").bind(d.email).first();

    // Upsert on email: a creator who signs up again just updates their details.
    const result = await env.DB.prepare(
      `INSERT INTO creators (full_name, email, phone, country, primary_platform, handle, profile_url,
         followers_range, niche, other_platforms, message, marketing_opt_in, consent_at, ip_hash, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, ?)
       ON CONFLICT(email) DO UPDATE SET
         full_name = excluded.full_name, phone = excluded.phone, country = excluded.country,
         primary_platform = excluded.primary_platform, handle = excluded.handle, profile_url = excluded.profile_url,
         followers_range = excluded.followers_range, niche = excluded.niche, other_platforms = excluded.other_platforms,
         message = excluded.message, marketing_opt_in = excluded.marketing_opt_in, consent_at = excluded.consent_at,
         ip_hash = excluded.ip_hash, user_agent = excluded.user_agent, updated_at = datetime('now')
       RETURNING id`
    ).bind(
      d.full_name, d.email, d.phone, d.country, d.primary_platform, d.handle, d.profile_url,
      d.followers_range, d.niche, d.other_platforms, d.message, d.marketing_opt_in,
      spam.ipHash, clean(request.headers.get("user-agent"), 300)
    ).first();

    context.waitUntil(notify(env, `New creator sign-up: ${d.full_name} (${d.primary_platform})`, [
      `Name: ${d.full_name}`, `Email: ${d.email}`, d.phone && `Phone: ${d.phone}`, `Country: ${d.country}`,
      `Platform: ${d.primary_platform} — ${d.handle}`, `Followers: ${d.followers_range}`,
      d.niche && `Niche: ${d.niche}`, d.profile_url && `Profile: ${d.profile_url}`,
      d.message && `\nMessage:\n${d.message}`,
    ]));

    return json({
      ok: true,
      id: result?.id,
      message: !existing
        ? "Welcome to the Nova Links creator network. We'll be in touch when there's an opportunity that fits you."
        : "You're already in our network — we've updated your details.",
    }, 201);
  } catch (err) {
    return handleError(err);
  }
}

export const onRequest = () => json({ ok: false, error: "Method not allowed." }, 405, { Allow: "POST" });
