// Nova Links Media — front-end behaviour
(() => {
  "use strict";

  // ---- Sticky nav + mobile menu ----
  const nav = document.getElementById("nav");
  const toggle = document.getElementById("navToggle");
  const links = document.getElementById("navLinks");
  const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 30);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const setMenu = (open) => {
    links.classList.toggle("open", open);
    toggle.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
  };
  toggle.addEventListener("click", () => setMenu(!links.classList.contains("open")));
  links.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setMenu(false)));

  // ---- Reveal on scroll ----
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

  // ---- Cursor spotlight in hero ----
  const hero = document.querySelector(".hero");
  if (hero && window.matchMedia("(pointer: fine)").matches) {
    hero.addEventListener("pointermove", (e) => {
      const r = hero.getBoundingClientRect();
      hero.style.setProperty("--mx", `${e.clientX - r.left}px`);
      hero.style.setProperty("--my", `${e.clientY - r.top}px`);
    });
  }

  // ---- Tabs ----
  const tabs = document.querySelectorAll(".tab");
  const selectTab = (name) => {
    tabs.forEach((t) => {
      const on = t.id === `tab-${name}`;
      t.setAttribute("aria-selected", String(on));
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    });
  };
  tabs.forEach((t) => t.addEventListener("click", () => selectTab(t.id.replace("tab-", ""))));
  document.querySelectorAll("[data-tab]").forEach((a) =>
    a.addEventListener("click", () => selectTab(a.dataset.tab))
  );
  if (location.hash === "#brand") selectTab("brand");

  // ---- Forms ----
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const startedAt = Date.now();

  const setError = (input, msg) => {
    const field = input.closest(".field");
    if (!field) return;
    field.classList.toggle("invalid", Boolean(msg));
    const err = field.querySelector(".err");
    if (err) err.textContent = msg || "";
  };

  const validate = (form) => {
    let firstBad = null;
    form.querySelectorAll("input, select, textarea").forEach((el) => {
      if (el.closest(".hp") || el.name === "niche") return;
      let msg = "";
      const v = el.type === "checkbox" ? el.checked : el.value.trim();
      if (el.required && !v) msg = el.type === "checkbox" ? "Please tick this box to continue." : "This field is required.";
      else if (el.type === "email" && v && !EMAIL_RE.test(v)) msg = "Please enter a valid email address.";
      else if (el.type === "url" && v && !/^https?:\/\/\S+\.\S+/.test(v)) msg = "Please enter a full link starting with https://";
      if (el.type !== "checkbox" || el.required) setError(el, msg);
      if (msg && !firstBad) firstBad = el;
    });
    if (firstBad) firstBad.focus();
    return !firstBad;
  };

  document.querySelectorAll(".signup-form").forEach((form) => {
    form.addEventListener("input", (e) => {
      if (e.target.closest(".field.invalid")) setError(e.target, "");
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const status = form.querySelector(".form-status");
      status.className = "form-status";
      if (!validate(form)) return;

      const fd = new FormData(form);
      const data = {};
      for (const [k, v] of fd.entries()) {
        if (k === "niche") continue;
        data[k] = typeof v === "string" ? v.trim() : v;
      }
      data.niche = fd.getAll("niche").join(", ");
      data.consent = form.querySelector('[name="consent"]').checked;
      data.marketing_opt_in = form.querySelector('[name="marketing_opt_in"]')?.checked || false;
      data.elapsed_ms = Date.now() - startedAt;

      const btn = form.querySelector('button[type="submit"]');
      const label = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Sending…";

      try {
        const res = await fetch(form.dataset.endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.ok) {
          if (json.fields) {
            Object.entries(json.fields).forEach(([name, msg]) => {
              const el = form.querySelector(`[name="${name}"]`);
              if (el) setError(el, msg);
            });
          }
          throw new Error(json.error || "Something went wrong. Please try again.");
        }
        const name = (data.full_name || data.contact_name || "").split(" ")[0];
        form.innerHTML = `
          <div class="success-card">
            <div class="big">✓</div>
            <h3></h3>
            <p class="form-intro"></p>
          </div>`;
        form.querySelector("h3").textContent = name ? `Thank you, ${name}!` : "Thank you!";
        form.querySelector("p").textContent = json.message || "We've received your details and will be in touch soon.";
      } catch (err) {
        status.textContent = err.message === "Failed to fetch"
          ? "We couldn't reach the server. Please check your connection, or email partnerships@novalinksmedia.com."
          : err.message;
        status.classList.add("show", "bad");
        btn.disabled = false;
        btn.textContent = label;
      }
    });
  });

  const y = document.getElementById("year");
  if (y) y.textContent = new Date().getFullYear();
})();
