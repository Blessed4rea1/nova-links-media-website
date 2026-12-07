// Nova Links Media — admin dashboard
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  sessionStorage.removeItem("nova_admin"); // old format (stored the password) – no longer used
  let token = "";
  try {
    const saved = JSON.parse(sessionStorage.getItem("nova_admin_session") || "null");
    if (saved && saved.expiresAt > Date.now()) token = saved.token;
  } catch (e) { /* ignore */ }
  let type = "creators";
  let rows = [];
  let current = null;

  const VIEWS = {
    creators: {
      cols: [["created_at", "Joined"], ["status", "Status"], ["full_name", "Name"], ["email", "Email"], ["primary_platform", "Platform"], ["handle", "Handle"], ["followers_range", "Followers"], ["country", "Country"]],
      title: (r) => r.full_name,
      detail: [["full_name","Name"],["email","Email"],["phone","Phone"],["country","Country"],["primary_platform","Platform"],["handle","Handle"],["profile_url","Profile"],["followers_range","Followers"],["niche","Niche"],["other_platforms","Other platforms"],["message","Message"],["marketing_opt_in","Marketing opt-in"],["created_at","Joined"],["updated_at","Last updated"]],
    },
    brands: {
      cols: [["created_at", "Received"], ["status", "Status"], ["company_name", "Company"], ["contact_name", "Contact"], ["email", "Email"], ["budget_range", "Budget"], ["goal", "Goal"], ["timeline", "Timeline"]],
      title: (r) => r.company_name,
      detail: [["company_name","Company"],["contact_name","Contact"],["email","Email"],["phone","Phone"],["website","Website"],["industry","Industry"],["budget_range","Budget"],["goal","Goal"],["timeline","Timeline"],["message","Message"],["marketing_opt_in","Marketing opt-in"],["created_at","Received"],["updated_at","Last updated"]],
    },
  };

  async function api(path, opts = {}) {
    const res = await fetch(path, { ...opts, headers: { Authorization: "Bearer " + token, ...(opts.body ? { "Content-Type": "application/json" } : {}) } });
    if (res.status === 401) { logout(); throw new Error("Session expired. Please sign in again."); }
    if (path.includes("format=csv")) { if (!res.ok) throw new Error("Export failed."); return res; }
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) throw new Error(json.error || "Request failed.");
    return json;
  }

  const fmtDate = (s) => s ? new Date(s.replace(" ", "T") + "Z").toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

  function el(tag, text, cls) { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }

  function render() {
    const v = VIEWS[type];
    const thead = $("thead"), tbody = $("tbody");
    thead.replaceChildren(); tbody.replaceChildren();
    const tr = el("tr"); v.cols.forEach(([, label]) => tr.append(el("th", label))); thead.append(tr);
    if (!rows.length) { const r = el("tr"); const td = el("td", "No records yet.", "empty"); td.colSpan = v.cols.length; r.append(td); tbody.append(r); return; }
    rows.forEach((row) => {
      const r = el("tr");
      v.cols.forEach(([key]) => {
        const td = el("td");
        if (key === "status") td.append(el("span", row.status.replace("_", " "), "pill " + row.status));
        else td.textContent = key === "created_at" ? fmtDate(row[key]) : (row[key] ?? "");
        r.append(td);
      });
      r.addEventListener("click", () => openDrawer(row));
      tbody.append(r);
    });
  }

  async function load() {
    const params = new URLSearchParams({ q: $("search").value.trim(), status: $("statusFilter").value });
    try {
      const data = await api(`/api/admin/${type}?${params}`);
      rows = data.rows;
      $("sTotal").textContent = data.stats.total;
      $("sWeek").textContent = data.stats.last7days;
      $("sNew").textContent = data.stats.byStatus.new || 0;
      $("sActive").textContent = data.stats.byStatus.active || 0;
      render();
    } catch (e) { alertMsg(e.message); }
  }

  function alertMsg(msg) { console.warn(msg); const s = $("loginStatus"); s.textContent = msg; s.className = "form-status show bad"; }

  function openDrawer(row) {
    current = row;
    const v = VIEWS[type];
    $("dTitle").textContent = v.title(row);
    const dl = $("dBody"); dl.replaceChildren();
    v.detail.forEach(([k, label]) => {
      let val = row[k];
      if (val === "" || val == null) return;
      if (k === "marketing_opt_in") val = val ? "Yes" : "No";
      if (k.endsWith("_at")) val = fmtDate(val);
      dl.append(el("dt", label));
      const dd = el("dd");
      if (k === "email") { const a = el("a", val); a.href = "mailto:" + val; dd.append(a); }
      else if ((k === "profile_url" || k === "website") && /^https?:\/\//.test(val)) { const a = el("a", val); a.href = val; a.target = "_blank"; a.rel = "noopener noreferrer"; dd.append(a); }
      else dd.textContent = val;
      dl.append(dd);
    });
    $("dStatus").value = row.status;
    $("dNotes").value = row.notes || "";
    $("dStatusMsg").className = "form-status";
    $("drawer").classList.add("open"); $("drawerBg").classList.add("open");
    $("drawer").setAttribute("aria-hidden", "false");
  }
  function closeDrawer() { $("drawer").classList.remove("open"); $("drawerBg").classList.remove("open"); $("drawer").setAttribute("aria-hidden", "true"); }

  $("dClose").onclick = closeDrawer; $("drawerBg").onclick = closeDrawer;
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); });

  $("dSave").onclick = async () => {
    const msg = $("dStatusMsg");
    try {
      await api(`/api/admin/${type}?id=${current.id}`, { method: "PATCH", body: JSON.stringify({ status: $("dStatus").value, notes: $("dNotes").value }) });
      msg.textContent = "Saved."; msg.className = "form-status show ok"; load();
    } catch (e) { msg.textContent = e.message; msg.className = "form-status show bad"; }
  };
  $("dDelete").onclick = async () => {
    const msg = $("dStatusMsg");
    const name = VIEWS[type].title(current);
    const typed = window.prompt(`This permanently deletes ${name}. Type DELETE to confirm.`);
    if (typed !== "DELETE") return;
    try { await api(`/api/admin/${type}?id=${current.id}`, { method: "DELETE" }); closeDrawer(); load(); }
    catch (e) { msg.textContent = e.message; msg.className = "form-status show bad"; }
  };

  $("exportCsv").onclick = async () => {
    try {
      const params = new URLSearchParams({ q: $("search").value.trim(), status: $("statusFilter").value, format: "csv" });
      const res = await api(`/api/admin/${type}?${params}`);
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `nova-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click(); URL.revokeObjectURL(a.href);
    } catch (e) { window.alert(e.message); }
  };

  document.querySelectorAll(".toolbar .tab").forEach((t) => t.addEventListener("click", () => {
    document.querySelectorAll(".toolbar .tab").forEach((x) => x.setAttribute("aria-selected", String(x === t)));
    type = t.dataset.type;
    $("search").placeholder = type === "creators" ? "Search name, email, handle…" : "Search company, contact, email…";
    load();
  }));
  let timer; $("search").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(load, 300); });
  $("statusFilter").addEventListener("change", load);

  function showApp() { $("login").hidden = true; $("app").hidden = false; load(); }
  function logout() { token = ""; sessionStorage.removeItem("nova_admin_session"); $("app").hidden = true; $("login").hidden = false; }
  $("logout").onclick = logout;

  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const s = $("loginStatus"); s.className = "form-status";
    const btn = e.submitter || $("loginForm").querySelector("button");
    btn.disabled = true;
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: $("pw").value }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || "Sign-in failed.");
      token = data.token;
      sessionStorage.setItem("nova_admin_session", JSON.stringify({ token: data.token, expiresAt: data.expiresAt }));
      $("pw").value = ""; s.className = "form-status"; showApp();
    } catch (err) { s.textContent = err.message; s.className = "form-status show bad"; $("login").hidden = false; }
    finally { btn.disabled = false; }
  });

  if (token) showApp();
})();
