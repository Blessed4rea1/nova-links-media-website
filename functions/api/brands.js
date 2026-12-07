// POST /api/brands — brand / business enquiry
import { json, clean, EMAIL_RE, isUrl, readBody, spamChecks, notify, handleError, HttpError, sameOrigin } from "../../lib/utils.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    if (!sameOrigin(request)) throw new HttpError(403, "Forbidden.");
    const body = await readBody(request);

    const d = {
      company_name: clean(body.company_name, 120),
      contact_name: clean(body.contact_name, 120),
      email: clean(body.email, 160).toLowerCase(),
      phone: clean(body.phone, 40),
      website: clean(body.website, 300),
      industry: clean(body.industry, 80),
      budget_range: clean(body.budget_range, 40),
      goal: clean(body.goal, 80),
      timeline: clean(body.timeline, 40),
      message: clean(body.message, 3000),
      marketing_opt_in: body.marketing_opt_in === true ? 1 : 0,
    };

    const fields = {};
    if (!d.company_name) fields.company_name = "Please enter your company name.";
    if (!d.contact_name) fields.contact_name = "Please enter your name.";
    if (!EMAIL_RE.test(d.email)) fields.email = "Please enter a valid email address.";
    if (d.website && !isUrl(d.website)) fields.website = "Please enter a valid link.";
    if (!d.goal) fields.goal = "Please choose a goal.";
    if (!d.message) fields.message = "Please tell us a little about your campaign.";
    if (body.consent !== true) fields.consent = "Please agree to the privacy terms.";
    if (Object.keys(fields).length) throw new HttpError(422, "Please check the highlighted fields.", fields);

    const spam = await spamChecks({ request, env, body, table: "brands" });
    if (spam.silentlyDrop) return json({ ok: true, message: "Thanks — we'll be in touch." });

    const row = await env.DB.prepare(
      `INSERT INTO brands (company_name, contact_name, email, phone, website, industry, budget_range, goal,
         timeline, message, marketing_opt_in, consent_at, ip_hash, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, ?) RETURNING id`
    ).bind(
      d.company_name, d.contact_name, d.email, d.phone, d.website, d.industry, d.budget_range, d.goal,
      d.timeline, d.message, d.marketing_opt_in, spam.ipHash, clean(request.headers.get("user-agent"), 300)
    ).first();

    context.waitUntil(notify(env, `New brand enquiry: ${d.company_name}`, [
      `Company: ${d.company_name}`, `Contact: ${d.contact_name}`, `Email: ${d.email}`, d.phone && `Phone: ${d.phone}`,
      d.website && `Website: ${d.website}`, d.industry && `Industry: ${d.industry}`,
      d.budget_range && `Budget: ${d.budget_range}`, `Goal: ${d.goal}`, d.timeline && `Timeline: ${d.timeline}`,
      `\nMessage:\n${d.message}`,
    ]));

    return json({ ok: true, id: row?.id, message: "Thanks for reaching out. Our partnerships team will reply shortly." }, 201);
  } catch (err) {
    return handleError(err);
  }
}

export const onRequest = () => json({ ok: false, error: "Method not allowed." }, 405, { Allow: "POST" });
