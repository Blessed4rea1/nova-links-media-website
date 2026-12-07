// /api/admin/creators  and  /api/admin/brands
//   GET    ?q=search&status=new&format=csv   → list (JSON or CSV download)
//   PATCH  ?id=123   body { status, notes }   → update status / notes
//   DELETE ?id=123                            → permanently delete (data-erasure requests)
import { json, clean, readBody, handleError, HttpError } from "../../../lib/utils.js";

const TABLES = {
  creators: {
    search: ["full_name", "email", "handle", "country", "niche", "primary_platform"],
    columns: ["id", "created_at", "updated_at", "status", "full_name", "email", "phone", "country", "primary_platform",
      "handle", "profile_url", "followers_range", "niche", "other_platforms", "message", "marketing_opt_in", "notes"],
  },
  brands: {
    search: ["company_name", "contact_name", "email", "industry", "goal"],
    columns: ["id", "created_at", "updated_at", "status", "company_name", "contact_name", "email", "phone", "website",
      "industry", "budget_range", "goal", "timeline", "message", "marketing_opt_in", "notes"],
  },
};
const STATUSES = ["new", "contacted", "in_progress", "active", "archived"];

const tableFor = (params) => {
  const t = TABLES[params.type];
  if (!t) throw new HttpError(404, "Unknown type.");
  return { name: params.type, ...t };
};

const csvCell = (v) => {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // guard against spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function onRequestGet({ request, env, params }) {
  try {
    const t = tableFor(params);
    const url = new URL(request.url);
    const q = clean(url.searchParams.get("q"), 100);
    const status = clean(url.searchParams.get("status"), 20);

    const where = [];
    const binds = [];
    if (q) {
      where.push("(" + t.search.map((c) => `${c} LIKE ?`).join(" OR ") + ")");
      t.search.forEach(() => binds.push(`%${q}%`));
    }
    if (STATUSES.includes(status)) { where.push("status = ?"); binds.push(status); }

    const sql = `SELECT ${t.columns.join(", ")} FROM ${t.name}
                 ${where.length ? "WHERE " + where.join(" AND ") : ""}
                 ORDER BY updated_at DESC LIMIT 5000`;
    const { results } = await env.DB.prepare(sql).bind(...binds).all();

    if (url.searchParams.get("format") === "csv") {
      const csv = [t.columns.join(","), ...results.map((r) => t.columns.map((c) => csvCell(r[c])).join(","))].join("\r\n");
      const date = new Date().toISOString().slice(0, 10);
      return new Response("﻿" + csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="nova-${t.name}-${date}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const counts = await env.DB.prepare(
      `SELECT status, COUNT(*) AS n FROM ${t.name} GROUP BY status`
    ).all();
    const week = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM ${t.name} WHERE created_at > datetime('now', '-7 days')`
    ).first();

    return json({
      ok: true,
      rows: results,
      stats: {
        total: counts.results.reduce((a, r) => a + r.n, 0),
        last7days: week.n,
        byStatus: Object.fromEntries(counts.results.map((r) => [r.status, r.n])),
      },
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestPatch({ request, env, params }) {
  try {
    const t = tableFor(params);
    const id = Number(new URL(request.url).searchParams.get("id"));
    if (!Number.isInteger(id) || id < 1) throw new HttpError(400, "Missing id.");
    const body = await readBody(request);
    const status = clean(body.status, 20);
    if (!STATUSES.includes(status)) throw new HttpError(422, "Invalid status.");
    const notes = clean(body.notes, 5000);
    const res = await env.DB.prepare(
      `UPDATE ${t.name} SET status = ?, notes = ?, updated_at = datetime('now') WHERE id = ?`
    ).bind(status, notes, id).run();
    if (!res.meta.changes) throw new HttpError(404, "Not found.");
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}

export async function onRequestDelete({ request, env, params }) {
  try {
    const t = tableFor(params);
    const id = Number(new URL(request.url).searchParams.get("id"));
    if (!Number.isInteger(id) || id < 1) throw new HttpError(400, "Missing id.");
    const res = await env.DB.prepare(`DELETE FROM ${t.name} WHERE id = ?`).bind(id).run();
    if (!res.meta.changes) throw new HttpError(404, "Not found.");
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
