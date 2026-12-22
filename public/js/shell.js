/**
 * OpenGate.EDU Modern Shell:
 * - Frosted Glass Navigation & Executive Footer
 * - Page Entry Curtain & Top Progress Bar
 * - Scroll-Triggered Typography/Card Reveals & Animated Counters
 * - Subtle 3D Pointer Tilt & Skeleton Shimmer Helpers
 * - Candidate Portal Dossier, Modals, Toasts & API Client
 */
(function (global) {
  "use strict";

  const STORAGE_SHORTLIST_KEY = "opengate_shortlist_v1";
  const STORAGE_RECORDS_KEY = "opengate_records_v1";

  const NAV_ITEMS = [
    { id: "home", label: "Home", href: "/" },
    { id: "destinations", label: "Destinations & Programs", href: "/destinations" },
    { id: "services", label: "Services & Visa", href: "/services" },
    { id: "success", label: "Student Success", href: "/success" },
    { id: "contact", label: "Contact", href: "/contact" },
  ];

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* -------------------------------------------------
     Loading Progress Bar & Page Entry Curtain
     ------------------------------------------------- */
  function ensureProgressBar() {
    let bar = document.getElementById("og-top-progress");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "og-top-progress";
      document.body.appendChild(bar);
    }
    return bar;
  }

  let activeRequests = 0;
  function startProgress() {
    const bar = ensureProgressBar();
    activeRequests += 1;
    bar.classList.add("is-active");
    bar.style.width = "38%";
    setTimeout(() => {
      if (activeRequests > 0) bar.style.width = "76%";
    }, 120);
  }

  function endProgress() {
    const bar = ensureProgressBar();
    activeRequests = Math.max(0, activeRequests - 1);
    if (activeRequests === 0) {
      bar.style.width = "100%";
      setTimeout(() => {
        bar.classList.remove("is-active");
        setTimeout(() => {
          if (activeRequests === 0) bar.style.width = "0%";
        }, 220);
      }, 180);
    }
  }

  function brandLogoImg(sizeClass = "w-12 h-12", padClass = "p-0.5", radiusClass = "rounded-xl") {
    return `
      <span class="inline-flex items-center justify-center bg-white ${radiusClass} ${padClass} ring-1 ring-slate-900/10 shadow-sm shrink-0 overflow-hidden">
        <img src="/assets/images/opengate-logo.jpg" alt="OpenGate Overseas Logo" class="${sizeClass} object-contain block" />
      </span>
    `;
  }

  function ensureScrollProgress() {
    let bar = document.getElementById("og-scroll-progress");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "og-scroll-progress";
      document.body.appendChild(bar);
    }
    return bar;
  }

  function initScrollEffects() {
    const bar = ensureScrollProgress();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let ticking = false;

    const update = () => {
      ticking = false;
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const docHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.max(0, Math.min(100, (scrollTop / docHeight) * 100));
      bar.style.width = `${pct.toFixed(2)}%`;

      if (!reduceMotion) {
        document.querySelectorAll("[data-parallax]").forEach((el) => {
          const speed = parseFloat(el.getAttribute("data-parallax") || "0.18");
          const rect = el.getBoundingClientRect();
          const viewportMid = window.innerHeight * 0.5;
          const offset = (rect.top + rect.height * 0.5 - viewportMid) * speed;
          el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
        });
      }
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    update();
  }

  function initCardSpotlight(root = document) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    root.querySelectorAll(".og-card-hover").forEach((card) => {
      if (card.dataset.spotBound) return;
      card.dataset.spotBound = "1";
      card.addEventListener("mousemove", (e) => {
        const rect = card.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        card.style.setProperty("--mx", `${x.toFixed(1)}%`);
        card.style.setProperty("--my", `${y.toFixed(1)}%`);
      });
    });
  }

  function initPageCurtain() {
    // Attach top route progress bar on internal page navigation (no artificial blocking curtain)
    document.addEventListener("click", (e) => {
      const link = e.target.closest("a[href]");
      if (!link) return;
      const href = link.getAttribute("href") || "";
      if (
        href.startsWith("/") &&
        !href.startsWith("/api/") &&
        !link.hasAttribute("download") &&
        link.target !== "_blank" &&
        !e.metaKey &&
        !e.ctrlKey
      ) {
        startProgress();
      }
    });
  }

  async function apiRequest(url, options) {
    startProgress();
    try {
      const opts = Object.assign(
        { headers: { "Content-Type": "application/json" } },
        options || {}
      );
      const res = await fetch(url, opts);
      const contentType = res.headers.get("Content-Type") || "";
      const data = contentType.includes("application/json")
        ? await res.json()
        : await res.text();
      if (!res.ok) {
        const msg = (data && data.error) || `Request failed (${res.status})`;
        throw new Error(msg);
      }
      return data;
    } finally {
      endProgress();
    }
  }

  function setButtonLoading(btn, isLoading, loadingText) {
    if (!btn) return;
    if (isLoading) {
      btn.dataset.origHtml = btn.innerHTML;
      btn.disabled = true;
      btn.classList.add("opacity-85", "cursor-wait");
      btn.innerHTML = `<span class="inline-flex items-center justify-center gap-2"><span class="og-spinner"></span><span>${escapeHtml(loadingText || "Processing...")}</span></span>`;
    } else {
      btn.disabled = false;
      btn.classList.remove("opacity-85", "cursor-wait");
      if (btn.dataset.origHtml) {
        btn.innerHTML = btn.dataset.origHtml;
        delete btn.dataset.origHtml;
      }
    }
  }

  function renderSkeletonCards(container, count = 4) {
    if (!container) return;
    container.innerHTML = Array.from({ length: count })
      .map(
        () => `
      <div class="og-card p-6 space-y-4">
        <div class="og-skeleton h-40 w-full rounded-xl"></div>
        <div class="flex justify-between gap-4">
          <div class="og-skeleton h-4 w-24"></div>
          <div class="og-skeleton h-4 w-16"></div>
        </div>
        <div class="og-skeleton h-6 w-3/4"></div>
        <div class="og-skeleton h-4 w-1/2"></div>
        <div class="pt-3 border-t border-slate-900/10 space-y-2">
          <div class="og-skeleton h-3 w-full"></div>
          <div class="og-skeleton h-3 w-5/6"></div>
        </div>
        <div class="flex gap-2 pt-2">
          <div class="og-skeleton h-10 flex-1 rounded-lg"></div>
          <div class="og-skeleton h-10 w-24 rounded-lg"></div>
        </div>
      </div>`
      )
      .join("");
  }

  /* -------------------------------------------------
     Scroll Reveals, Animated Counters & Subtle 3D Tilt
     ------------------------------------------------- */
  let revealObserver = null;
  function observeReveals(root = document) {
    const els = Array.from(root.querySelectorAll("[data-reveal]"));
    if (!els.length) return;

    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    if (!revealObserver) {
      revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const delay = parseInt(entry.target.getAttribute("data-delay") || "0", 10);
              setTimeout(() => entry.target.classList.add("is-visible"), delay);
              revealObserver.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: "0px 0px -30px 0px" }
      );
    }

    els.forEach((el) => {
      if (!el.classList.contains("is-visible")) {
        revealObserver.observe(el);
      }
    });
  }

  function animateCounters(root = document) {
    const els = Array.from(root.querySelectorAll("[data-count-to]"));
    if (!els.length) return;

    const runCounter = (el) => {
      if (el.dataset.counted) return;
      el.dataset.counted = "1";
      const target = parseFloat(el.getAttribute("data-count-to"));
      const prefix = el.getAttribute("data-prefix") || "";
      const suffix = el.getAttribute("data-suffix") || "";
      const decimals = parseInt(el.getAttribute("data-decimals") || "0", 10);
      const useComma = el.getAttribute("data-comma") !== "false";
      const duration = 1150;
      const start = performance.now();

      function frame(now) {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        const val = target * eased;
        let formatted = decimals > 0 ? val.toFixed(decimals) : Math.round(val).toString();
        if (useComma && decimals === 0) {
          formatted = parseInt(formatted, 10).toLocaleString();
        }
        el.textContent = `${prefix}${formatted}${suffix}`;
        if (t < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    };

    if (!("IntersectionObserver" in window)) {
      els.forEach(runCounter);
      return;
    }

    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            runCounter(entry.target);
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.2 }
    );
    els.forEach((el) => obs.observe(el));
  }

  function initTiltCards(root = document) {
    // Replaced gimmicky 3D wobble with refined subtle cursor sheen + lift
    initCardSpotlight(root);
  }

  /* -------------------------------------------------
     Storage, Toasts & Modals
     ------------------------------------------------- */
  function getShortlist() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_SHORTLIST_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveShortlist(items) {
    localStorage.setItem(STORAGE_SHORTLIST_KEY, JSON.stringify(items.slice(0, 4)));
    updateDossierBadges();
    window.dispatchEvent(new CustomEvent("opengate:shortlist-changed", { detail: items }));
  }

  function getRecentRecords() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_RECORDS_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveRecentRecord(record) {
    const list = getRecentRecords();
    list.unshift(Object.assign({ savedAt: new Date().toISOString() }, record));
    localStorage.setItem(STORAGE_RECORDS_KEY, JSON.stringify(list.slice(0, 8)));
    updateDossierBadges();
  }

  function ensureToastContainer() {
    let el = document.getElementById("og-toast-stack");
    if (!el) {
      el = document.createElement("div");
      el.id = "og-toast-stack";
      el.className = "fixed bottom-6 left-6 z-[65] flex flex-col gap-2 max-w-sm w-[calc(100%-3rem)] pointer-events-none";
      document.body.appendChild(el);
    }
    return el;
  }

  function showToast(message, tone = "info") {
    const stack = ensureToastContainer();
    const bgMap = {
      success: "bg-[#0b1f3a] text-white border border-emerald-400/40",
      error: "bg-[#c81e24] text-white border border-white/20",
      info: "bg-white text-slate-900 border border-slate-900/15",
    };
    const dotMap = {
      success: "bg-emerald-400",
      error: "bg-amber-300",
      info: "bg-[#1d4ed8]",
    };
    const toast = document.createElement("div");
    toast.className = `pointer-events-auto rounded-xl shadow-[0_16px_36px_-10px_rgba(15,23,42,0.35)] px-4 py-3 flex items-center justify-between gap-3 text-xs font-medium og-fade-up ${bgMap[tone] || bgMap.info}`;
    toast.innerHTML = `
      <div class="flex items-center gap-2.5">
        <span class="w-2 h-2 rounded-full shrink-0 ${dotMap[tone] || dotMap.info}"></span>
        <span class="leading-snug">${escapeHtml(message)}</span>
      </div>
      <button type="button" aria-label="Dismiss notification" class="shrink-0 opacity-70 hover:opacity-100 text-sm cursor-pointer">✕</button>
    `;
    toast.querySelector("button").addEventListener("click", () => toast.remove());
    stack.appendChild(toast);
    setTimeout(() => {
      if (toast.parentNode) toast.remove();
    }, 3200);
  }

  function openModal(title, htmlContent, opts = {}) {
    closeModal();
    const backdrop = document.createElement("div");
    backdrop.id = "og-modal-backdrop";
    backdrop.className =
      "fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto";

    const maxW = opts.maxWidth || "max-w-2xl";
    backdrop.innerHTML = `
      <div role="dialog" aria-modal="true" class="bg-white border border-slate-900/10 rounded-2xl shadow-[0_28px_70px_-15px_rgba(15,23,42,0.45)] w-full ${maxW} max-h-[90vh] flex flex-col my-auto overflow-hidden og-fade-up">
        <div class="bg-[#0b1f3a] text-white px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
          <div>
            ${opts.eyebrow ? `<div class="text-[11px] font-mono uppercase tracking-widest text-amber-300 font-medium mb-0.5">${escapeHtml(opts.eyebrow)}</div>` : ""}
            <h3 class="font-headline font-bold text-lg sm:text-xl tracking-tight">${escapeHtml(title)}</h3>
          </div>
          <button id="og-modal-close" type="button" aria-label="Close modal" class="w-9 h-9 rounded-lg bg-white/10 text-white hover:bg-[#c81e24] transition-colors flex items-center justify-center shrink-0 cursor-pointer">✕</button>
        </div>
        <div class="p-6 overflow-y-auto space-y-4 text-sm font-body text-slate-800">
          ${htmlContent}
        </div>
      </div>
    `;

    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });
    document.body.appendChild(backdrop);
    document.getElementById("og-modal-close").addEventListener("click", closeModal);
    document.addEventListener("keydown", escHandler);
  }

  function escHandler(e) {
    if (e.key === "Escape") closeModal();
  }

  function closeModal() {
    const existing = document.getElementById("og-modal-backdrop");
    if (existing) existing.remove();
    document.removeEventListener("keydown", escHandler);
  }

  /* -------------------------------------------------
     Brand Logo Helper, Frosted Header & Executive Footer
     ------------------------------------------------- */
  function renderHeader(activePage) {
    const header = document.getElementById("og-header");
    if (!header) return;

    const navHtml = NAV_ITEMS.map((item) => {
      const isActive = item.id === activePage;
      const cls = isActive
        ? "og-nav-link is-active px-3.5 py-2 text-xs font-label font-semibold text-[#0b1f3a] whitespace-nowrap"
        : "og-nav-link px-3.5 py-2 text-xs font-label font-medium text-slate-600 hover:text-[#0b1f3a] whitespace-nowrap";
      return `<a href="${item.href}" ${isActive ? 'aria-current="page"' : ""} class="${cls}">${item.label}</a>`;
    }).join("");

    const mobileNavHtml = NAV_ITEMS.map((item) => {
      const isActive = item.id === activePage;
      return `<a href="${item.href}" class="block px-4 py-3 font-label text-sm font-semibold rounded-xl border transition-colors ${
        isActive ? "bg-[#0b1f3a] text-white border-[#0b1f3a]" : "bg-white text-slate-900 border-slate-200 hover:border-[#0b1f3a]/30 hover:bg-slate-50"
      }">${item.label}</a>`;
    }).join("");

    header.className = "fixed top-0 w-full z-50 og-glass-nav";
    header.innerHTML = `
      <div class="h-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-3">
        <a href="/" class="flex items-center gap-3 shrink-0 group" aria-label="OpenGate Overseas Home">
          <div class="transition-transform duration-300 group-hover:scale-105">${brandLogoImg("w-12 h-12 sm:w-14 sm:h-14", "p-0.5", "rounded-xl")}</div>
          <span class="text-base sm:text-lg font-headline font-extrabold tracking-tight text-[#0b1f3a] block leading-none">OPENGATE <span class="text-[#c81e24]">OVERSEAS</span></span>
        </a>

        <nav aria-label="Primary" class="hidden lg:flex items-center gap-1">
          ${navHtml}
        </nav>

        <div class="flex items-center gap-2 sm:gap-3">
          <a href="/book" class="hidden sm:inline-flex items-center justify-center px-5 py-2.5 og-btn og-btn-crimson font-label text-xs font-semibold tracking-wide whitespace-nowrap">
            Book Consultation
          </a>

          <button id="og-mobile-menu-btn" type="button" aria-label="Toggle navigation menu" aria-expanded="false"
            class="lg:hidden w-10 h-10 bg-white border border-slate-900/12 rounded-xl flex items-center justify-center shadow-sm hover:bg-slate-50 cursor-pointer">
            <span class="material-symbols-outlined text-xl">menu</span>
          </button>
        </div>
      </div>

      <div id="og-mobile-drawer" class="hidden lg:hidden bg-[#f8f7f4] border-t border-slate-900/10 px-6 py-5 space-y-2.5 shadow-xl">
        ${mobileNavHtml}
        <a href="/book" class="block text-center px-4 py-3 og-btn og-btn-crimson font-label text-sm font-semibold">
          Book Free 1-on-1 Consultation →
        </a>
      </div>
    `;

    const menuBtn = document.getElementById("og-mobile-menu-btn");
    const drawer = document.getElementById("og-mobile-drawer");
    menuBtn.addEventListener("click", () => {
      const open = drawer.classList.toggle("hidden") === false;
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.querySelector("span").textContent = open ? "close" : "menu";
    });

    window.addEventListener(
      "scroll",
      () => {
        header.classList.toggle("is-scrolled", window.scrollY > 12);
      },
      { passive: true }
    );
  }

  function updateDossierBadges() {
    const badge = document.getElementById("og-header-badge");
    if (!badge) return;
    const total = getShortlist().length + getRecentRecords().length;
    badge.textContent = String(total);
  }

  function openCandidateDossierModal() {
    const shortlist = getShortlist();
    const records = getRecentRecords();

    const shortlistHtml = shortlist.length
      ? `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${shortlist
          .map(
            (p) => `
          <div class="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-start justify-between gap-2">
            <div>
              <span class="text-[10px] font-mono uppercase font-semibold text-[#c81e24]">${escapeHtml(p.country)}</span>
              <div class="font-headline font-bold text-xs text-slate-900 mt-0.5">${escapeHtml(p.name)}</div>
              <div class="text-[11px] font-mono text-slate-500 mt-0.5">${escapeHtml(p.cost)}</div>
            </div>
            <a href="/destinations" class="text-[11px] font-semibold text-[#1d4ed8] hover:underline">View</a>
          </div>`
          )
          .join("")}</div>`
      : `<p class="text-xs text-slate-600 bg-slate-50 p-4 rounded-xl border border-slate-200">No programs shortlisted yet. Explore <a href="/destinations" class="underline font-semibold text-[#1d4ed8]">Destinations &amp; Programs</a> to compare up to 4 degrees.</p>`;

    const recordsHtml = records.length
      ? `<div class="space-y-2.5">${records
          .map(
            (r) => `
          <div class="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span class="px-2 py-0.5 rounded-md bg-[#0b1f3a] text-white text-[10px] font-mono font-semibold mr-2">${escapeHtml(r.ref)}</span>
              <span class="font-headline font-bold text-xs text-slate-900">${escapeHtml(r.title)}</span>
              <div class="text-[11px] text-slate-500 mt-1">${escapeHtml(r.summary || "")}</div>
            </div>
            ${r.icsUrl ? `<a href="${escapeHtml(r.icsUrl)}" class="px-3 py-1.5 rounded-lg bg-amber-100 border border-amber-300 text-amber-950 text-[11px] font-semibold shrink-0 hover:bg-amber-200 transition-colors">Download .ICS</a>` : ""}
          </div>`
          )
          .join("")}</div>`
      : `<p class="text-xs text-slate-600 bg-slate-50 p-4 rounded-xl border border-slate-200">No bookings, applications, or diagnostic reports logged in this browser session yet.</p>`;

    openModal(
      "Candidate Portal Dossier",
      `
      <div class="space-y-5">
        <div>
          <div class="flex items-center justify-between mb-2">
            <h4 class="font-headline font-bold text-xs uppercase tracking-wider text-slate-500">Shortlisted Degrees (${shortlist.length}/4)</h4>
            <a href="/destinations" class="text-xs font-semibold text-[#c81e24] hover:underline">Open Explorer →</a>
          </div>
          ${shortlistHtml}
        </div>
        <div class="pt-4 border-t border-slate-200">
          <h4 class="font-headline font-bold text-xs uppercase tracking-wider text-slate-500 mb-2">Verified Submissions &amp; Bookings</h4>
          ${recordsHtml}
        </div>
        <div class="pt-2 flex flex-wrap gap-3 justify-end">
          <a href="/book" class="px-5 py-2.5 og-btn og-btn-crimson font-label text-xs font-semibold">Schedule Strategy Call →</a>
        </div>
      </div>
      `,
      { eyebrow: "LOCAL SESSION REGISTRY" }
    );
  }

  function renderFooter() {
    const footer = document.getElementById("og-footer");
    if (!footer) return;
    footer.className = "w-full og-band-dark text-slate-200 border-t border-white/10";
    footer.innerHTML = `
      <div class="max-w-7xl mx-auto px-6 lg:px-12 pt-16 pb-12">
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-14 border-b border-white/10">
          <div class="space-y-4">
            <a href="/" class="inline-flex items-center gap-3 group" aria-label="OpenGate Overseas Home">
              ${brandLogoImg("w-24 h-24", "p-2", "rounded-2xl")}
            </a>
            <p class="text-xs text-slate-400 leading-relaxed font-body">
              OpenGate Overseas Education Consultancy. Trusted guidance for <strong class="text-slate-200">Italy, Germany, Austria, Canada &amp; Europe</strong> university admissions and scholarships — extending worldwide.
            </p>
            <div class="pt-1 flex flex-wrap gap-2">
              <span class="inline-flex items-center gap-1.5 text-[11px] font-label px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-slate-300">
                Independent Advisory
              </span>
              <a href="/contact" class="inline-flex items-center text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#c81e24] text-white hover:bg-[#a5161b] transition-colors">Contact Us →</a>
            </div>
          </div>

          <div>
            <h3 class="text-xs font-label uppercase tracking-widest text-slate-400 font-semibold mb-4">Address &amp; Contact</h3>
            <div class="space-y-3 text-xs font-body text-slate-300 leading-relaxed">
              <div class="flex items-start gap-2.5">
                <span class="material-symbols-outlined text-base text-[#e05242] shrink-0 mt-0.5">location_on</span>
                <span>Via Filippo Corazza, 121<br/>Palermo - 90127, Italy</span>
              </div>
              <div class="flex items-center gap-2.5">
                <span class="material-symbols-outlined text-base text-[#e05242] shrink-0">mail</span>
                <a href="mailto:info@opengateoverseas.it" class="hover:text-white underline underline-offset-2 transition-colors">info@opengateoverseas.it</a>
              </div>
              <p class="text-[11px] text-slate-400 pt-1">
                In-person visits in Palermo &amp; online consultations worldwide.
              </p>
            </div>
          </div>

          <div>
            <h3 class="text-xs font-label uppercase tracking-widest text-slate-400 font-semibold mb-4">Services &amp; Pages</h3>
            <div class="grid grid-cols-2 gap-2 text-[11px] font-label font-semibold text-slate-200 mb-4">
              <div class="p-2.5 rounded-lg bg-white/5 border border-white/10 text-center">Admissions Help</div>
              <div class="p-2.5 rounded-lg bg-white/5 border border-white/10 text-center">Visa Preparation</div>
              <div class="p-2.5 rounded-lg bg-white/5 border border-white/10 text-center">Scholarships</div>
              <div class="p-2.5 rounded-lg bg-white/5 border border-white/10 text-center">Pre-Departure</div>
            </div>
            <div class="flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-medium text-slate-400">
              <a href="/destinations" class="hover:text-white transition-colors">Programs</a>
              <a href="/services" class="hover:text-white transition-colors">Visa Guide</a>
              <a href="/success" class="hover:text-white transition-colors">Student Stories</a>
              <a href="/book" class="hover:text-white transition-colors">Book a Call</a>
            </div>
          </div>

          <div>
            <h3 class="text-xs font-label uppercase tracking-widest text-slate-400 font-semibold mb-4">Admissions Newsletter</h3>
            <p class="text-xs text-slate-400 font-body mb-3 leading-relaxed">
              Get intake deadlines, scholarship updates, and student visa news directly by email.
            </p>
            <form id="og-newsletter-form" class="flex flex-col gap-2.5">
              <input id="og-newsletter-email" required type="email" placeholder="your.name@domain.com"
                class="w-full px-3.5 py-2.5 text-xs font-body rounded-xl bg-white/5 border border-white/15 text-white placeholder:text-slate-500 focus:bg-white/10 focus:border-white/40 focus:outline-none"/>
              <button type="submit"
                class="w-full py-2.5 og-btn og-btn-crimson font-label text-xs font-semibold tracking-wide cursor-pointer">
                Subscribe
              </button>
              <a href="mailto:info@opengateoverseas.it?subject=Newsletter%20Subscription%20%E2%80%94%20OpenGate%20Overseas"
                class="text-[11px] text-slate-400 hover:text-white transition-colors text-center">
                Or email directly: <span class="underline underline-offset-2 text-slate-200">info@opengateoverseas.it</span>
              </a>
              <div id="og-newsletter-status" class="text-[11px] font-medium hidden"></div>
            </form>
          </div>
        </div>

        <div class="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div>© 2025 OPENGATE OVERSEAS CONSULTANCY GROUP. ALL RIGHTS RESERVED.</div>
          <div class="flex items-center gap-6">
            <button type="button" data-legal="notice" class="hover:text-slate-200 underline cursor-pointer">Legal Notice</button>
            <button type="button" data-legal="privacy" class="hover:text-slate-200 underline cursor-pointer">Privacy Policy</button>
          </div>
        </div>
      </div>
    `;

    const form = document.getElementById("og-newsletter-form");
    const statusEl = document.getElementById("og-newsletter-status");
    const submitBtn = form.querySelector('button[type="submit"]');
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const emailInput = document.getElementById("og-newsletter-email");
      const email = emailInput.value.trim();
      const mailtoHref = `mailto:info@opengateoverseas.it?subject=${encodeURIComponent(
        "Newsletter Subscription — OpenGate Overseas"
      )}&body=${encodeURIComponent(
        `Hello OpenGate Overseas,\n\nPlease subscribe my email (${email}) to intake deadlines, scholarship updates, and student visa news.\n\nThank you!`
      )}`;
      setButtonLoading(submitBtn, true, "Subscribing...");
      try {
        const res = await apiRequest("/api/newsletter", {
          method: "POST",
          body: JSON.stringify({ email }),
        });
        statusEl.innerHTML = `${escapeHtml(res.message)} <a href="${mailtoHref}" class="underline text-white font-semibold ml-1">Open email to info@opengateoverseas.it →</a>`;
        statusEl.className = "text-[11px] font-medium text-emerald-300 bg-emerald-950/50 border border-emerald-500/30 rounded-lg px-3 py-2";
        showToast(res.message, "success");
        emailInput.value = "";
        window.location.href = mailtoHref;
      } catch (err) {
        statusEl.textContent = err.message;
        statusEl.className = "text-[11px] font-medium text-rose-300";
        showToast(err.message, "error");
      } finally {
        setButtonLoading(submitBtn, false);
      }
    });

    footer.querySelectorAll("[data-legal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const kind = btn.getAttribute("data-legal");
        if (kind === "notice") {
          openModal(
            "Legal & Advisory Notice",
            `<p>OpenGate Overseas Consultancy Group provides independent admissions strategy, application preparation, and student visa documentation guidance.</p>
             <p class="font-semibold text-slate-900">Applicant-Owned Portal Policy:</p>
             <p>All university recommendations are based on academic fit and stated program criteria. Students retain full ownership of all university application portal credentials.</p>`,
            { eyebrow: "GOVERNANCE" }
          );
        } else {
          openModal(
            "Data Privacy & Handling",
            `<p>Academic transcripts, passport copies, financial documentation, and test reports submitted during diagnostics are used solely for your consultation and never sold or shared with third-party marketing brokers.</p>
             <p>Candidates may request deletion of diagnostic records via <a href="/contact" class="underline font-semibold text-[#1d4ed8]">our regional contact desk</a>.</p>`,
            { eyebrow: "DATA PROTECTION" }
          );
        }
      });
    });
  }

  function initShell(activePage) {
    initPageCurtain();
    renderHeader(activePage);
    renderFooter();
    observeReveals(document);
    animateCounters(document);
    initCardSpotlight(document);
    initScrollEffects();
  }

  global.OpenGate = {
    initShell,
    apiRequest,
    setButtonLoading,
    renderSkeletonCards,
    observeReveals,
    animateCounters,
    initTiltCards,
    showToast,
    openModal,
    closeModal,
    escapeHtml,
    getShortlist,
    saveShortlist,
    getRecentRecords,
    saveRecentRecord,
  };
})(window);
