(function () {
  "use strict";

  const {
    initShell,
    apiRequest,
    setButtonLoading,
    observeReveals,
    initTiltCards,
    showToast,
    openModal,
    escapeHtml,
    saveRecentRecord,
  } = window.OpenGate;

  initShell("home");

  // 1. Hero Book Free Assessment scroll
  document.getElementById("hero-book-btn")?.addEventListener("click", () => {
    const target = document.getElementById("quick-assessment");
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => document.getElementById("qa-name")?.focus(), 420);
    }
  });

  // 4. Quick Profile Appraisal Submission
  const qaForm = document.getElementById("quick-appraisal-form");
  const qaResult = document.getElementById("qa-result");
  if (qaForm) {
    qaForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const full_name = document.getElementById("qa-name").value.trim();
      const email = document.getElementById("qa-email").value.trim();
      const target_country = document.getElementById("qa-country").value;
      const study_level = document.getElementById("qa-level").value;
      const btn = qaForm.querySelector('button[type="submit"]');

      setButtonLoading(btn, true, "Dispatching to Desk...");
      try {
        const res = await apiRequest("/api/assessments", {
          method: "POST",
          body: JSON.stringify({
            source_form: "quick_appraisal",
            full_name,
            email,
            target_country,
            study_level,
            gpa_raw: "3.5",
            english_score: "IELTS 7.0",
          }),
        });
        saveRecentRecord({
          ref: res.reference_code,
          title: `Appraisal: ${target_country} (${study_level})`,
          summary: `${full_name} • Index ${res.report.eligibility_score}/100`,
        });
        qaResult.classList.remove("hidden");
        qaResult.innerHTML = `
          <div class="flex items-center justify-between border-b border-slate-200 pb-2">
            <span class="font-headline font-bold text-slate-950">Slot Claimed</span>
            <span class="px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 font-mono font-semibold">${escapeHtml(res.reference_code)}</span>
          </div>
          <p class="text-slate-600 leading-relaxed">
            Assigned to senior ${escapeHtml(target_country)} desk. Preliminary fit index: <strong>${res.report.eligibility_score}/100</strong>.
          </p>
          <a href="/book?country=${encodeURIComponent(target_country)}&name=${encodeURIComponent(full_name)}&email=${encodeURIComponent(email)}"
            class="block text-center py-2.5 og-btn og-btn-crimson font-label font-semibold">
            Pick Your 45-Min Time Slot →
          </a>
        `;
        showToast(`Profile appraisal logged (${res.reference_code}).`, "success");
      } catch (err) {
        showToast(err.message, "error");
      } finally {
        setButtonLoading(btn, false);
      }
    });
  }

  // 5. Load Strategic Destinations Grid (with skeleton placeholders)
  async function loadDestinations() {
    const grid = document.getElementById("destinations-grid");
    if (!grid) return;

    grid.innerHTML = Array.from({ length: 6 })
      .map(
        () => `
      <div class="og-card p-6 space-y-4">
        <div class="flex justify-between"><div class="og-skeleton h-6 w-36"></div><div class="og-skeleton h-5 w-16 rounded-full"></div></div>
        <div class="space-y-2.5 pt-2">
          <div class="og-skeleton h-3 w-full"></div>
          <div class="og-skeleton h-3 w-5/6"></div>
          <div class="og-skeleton h-3 w-4/6"></div>
        </div>
        <div class="og-skeleton h-9 w-full rounded-xl"></div>
      </div>`
      )
      .join("");

    try {
      const data = await apiRequest("/api/destinations");
      const items = (data.destinations || []).slice(0, 6);
      const badgeToneMap = {
        secondary: "bg-rose-50 text-[#c81e24] border border-rose-200",
        "primary-fixed": "bg-amber-50 text-amber-900 border border-amber-200",
        "surface-container-high": "bg-slate-100 text-slate-800 border border-slate-200",
        "tertiary-fixed": "bg-blue-50 text-[#1d4ed8] border border-blue-200",
      };

      grid.innerHTML = items
        .map(
          (d, idx) => `
        <div data-reveal data-delay="${idx * 65}" data-tilt class="og-card og-card-hover flex flex-col justify-between overflow-hidden">
          <div class="p-6">
            <div class="flex items-center justify-between border-b border-slate-900/10 pb-4 mb-4">
              <div class="flex items-center gap-3">
                <span class="w-9 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center font-mono font-bold text-xs text-slate-800">${escapeHtml(d.short_code)}</span>
                <h3 class="font-headline font-bold text-xl text-slate-950">${escapeHtml(d.name)}</h3>
              </div>
              <span class="px-2.5 py-0.5 rounded-full ${badgeToneMap[d.badge_tone] || "bg-slate-100 text-slate-800"} font-mono text-[10px] font-semibold uppercase">${escapeHtml(d.badge)}</span>
            </div>
            <div class="space-y-2.5 text-xs">
              <div class="flex justify-between py-1.5 border-b border-slate-100 gap-2">
                <span class="text-slate-500">Avg Tuition / Yr</span>
                <span class="font-mono font-semibold text-slate-950 text-right">${escapeHtml(d.avg_tuition)}</span>
              </div>
              <div class="flex justify-between py-1.5 border-b border-slate-100 gap-2">
                <span class="text-slate-500">Post-Study Work</span>
                <span class="font-mono font-semibold text-[#c81e24] text-right">${escapeHtml(d.post_study_visa)}</span>
              </div>
              <div class="flex justify-between py-1.5 border-b border-slate-100 gap-2">
                <span class="text-slate-500">Key Intakes</span>
                <span class="font-mono font-semibold text-slate-900 text-right">${escapeHtml(d.key_intakes)}</span>
              </div>
              <div class="flex justify-between py-1.5 gap-2">
                <span class="text-slate-500">${escapeHtml(d.key_requirement_label)}</span>
                <span class="font-mono font-semibold text-slate-900 text-right">${escapeHtml(d.key_requirement_value)}</span>
              </div>
            </div>
          </div>
          <div class="px-6 py-4 bg-slate-50/80 border-t border-slate-900/10 flex items-center justify-between gap-2">
            <button type="button" data-dest-brief="${escapeHtml(d.code)}" class="text-xs font-medium text-slate-600 hover:text-[#c81e24] transition-colors cursor-pointer text-left leading-snug">
              ${escapeHtml(d.partner_count)} • Details
            </button>
            <a href="/destinations?country=${encodeURIComponent(d.code)}" class="px-3.5 py-2 og-btn og-btn-primary font-label text-xs font-semibold whitespace-nowrap shrink-0">
              Explore Intakes →
            </a>
          </div>
        </div>
      `
        )
        .join("");

      observeReveals(grid);
      initTiltCards(grid);

      grid.querySelectorAll("[data-dest-brief]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const code = btn.getAttribute("data-dest-brief");
          const d = items.find((x) => x.code === code);
          if (!d) return;
          openModal(
            `${d.name} — Strategic Brief`,
            `
            <p class="leading-relaxed text-slate-600">${escapeHtml(d.overview)}</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
              <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <span class="text-[10px] uppercase text-slate-500 block mb-0.5">Annual Tuition Band</span>
                <strong class="text-slate-900">${escapeHtml(d.avg_tuition)}</strong>
              </div>
              <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <span class="text-[10px] uppercase text-slate-500 block mb-0.5">Living Cost Benchmark</span>
                <strong class="text-slate-900">${escapeHtml(d.living_cost_yr)}</strong>
              </div>
              <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <span class="text-[10px] uppercase text-slate-500 block mb-0.5">Visa Speed</span>
                <strong class="text-slate-900">${escapeHtml(d.visa_speed)}</strong>
              </div>
              <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <span class="text-[10px] uppercase text-slate-500 block mb-0.5">Lead Coordination Hub</span>
                <strong class="text-slate-900">${escapeHtml(d.embassy_hub)}</strong>
              </div>
            </div>
            <div class="flex flex-wrap gap-3 justify-end pt-2">
              <a href="/services" class="px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-200 font-label text-xs font-semibold hover:bg-slate-200">Visa Checklist</a>
              <a href="/destinations?country=${encodeURIComponent(d.code)}" class="px-4 py-2.5 og-btn og-btn-crimson font-label text-xs font-semibold">Browse ${escapeHtml(d.name)} Degrees →</a>
            </div>
            `,
            { eyebrow: `${d.short_code} — Country Overview` }
          );
        });
      });
    } catch (err) {
      showToast("Could not load destinations matrix.", "error");
    }
  }
  loadDestinations();

  // 6. Premier Partner Consortium Modal
  const PARTNER_DATA = {
    polimi: {
      name: "Politecnico di Milano (PoliMi)",
      region: "Italy — Technical University",
      benchmark: "3.0+ GPA / 75%+ | IELTS 6.0 | English MSc | DSU & Gold Merit Aid",
      window: "Early Bird: Jan–Mar | Standard: Apr–May | Universitaly Filing",
      country: "Italy",
    },
    tum: {
      name: "Technical University of Munich (TUM)",
      region: "Germany — TU9 University",
      benchmark: "ECTS Match | APS Verified | €6,000/sem Non-EU MSc (€0 EU)",
      window: "Winter Intake: May 31 | Summer Intake: Nov 30",
      country: "Germany",
    },
    tuwien: {
      name: "TU Wien (Vienna University of Technology)",
      region: "Austria — Public Technical University",
      benchmark: "3.0+ GPA | IELTS 6.5 | English MSc | €752.92/sem incl. ÖH",
      window: "Winter Intake: Mar–Jul | Summer Intake: Oct–Jan",
      country: "Austria",
    },
    toronto: {
      name: "University of Toronto",
      region: "Canada — U15 Research University",
      benchmark: "3.4+ GPA | GMAT 680+ for Rotman MBA | 3-Year PGWP Eligible",
      window: "Fall Priority: Jan–Apr",
      country: "Canada",
    },
    unibo: {
      name: "University of Bologna (UniBo)",
      region: "Italy — Public Research University",
      benchmark: "3.0+ GPA | IELTS 6.0 | English AI / CS / Mgmt | ER.GO + Action 2",
      window: "Multi-Round Intakes: Jan–May | DSU / ER.GO Scholarship Summer",
      country: "Italy",
    },
    tudelft: {
      name: "Delft University of Technology (TU Delft)",
      region: "Netherlands — Engineering University",
      benchmark: "3.4+ GPA | IELTS 7.0 | Justus & Louise Excellence Scholarship",
      window: "Scholarship Deadline: Dec 1 | Non-EU Regular: Jan 15",
      country: "Netherlands",
    },
    oxford: {
      name: "University of Oxford",
      region: "UK — Russell Group",
      benchmark: "3.8+ GPA or 40+ IB | IELTS 7.5 | TSA / LNAT / MAT required for UG",
      window: "UCAS Deadline: Oct 15 | Graduate Rounds: Dec–Jan",
      country: "UK",
    },
  };

  document.querySelectorAll("#partner-grid [data-partner]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = PARTNER_DATA[btn.getAttribute("data-partner")];
      if (!p) return;
      openModal(
        p.name,
        `
        <div class="space-y-3">
          <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <span class="text-[10px] font-mono uppercase font-semibold text-[#c81e24] block">Entry &amp; Screening Benchmark</span>
            <p class="font-medium text-xs text-slate-800 mt-1">${escapeHtml(p.benchmark)}</p>
          </div>
          <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <span class="text-[10px] font-mono uppercase font-semibold text-slate-500 block">Primary Application Cycle</span>
            <p class="font-medium text-xs text-slate-800 mt-1">${escapeHtml(p.window)}</p>
          </div>
          <div class="flex justify-end gap-3 pt-2">
            <a href="/destinations?country=${encodeURIComponent(p.country)}" class="px-4 py-2.5 og-btn og-btn-primary font-label text-xs font-semibold">View ${escapeHtml(p.country)} Programs</a>
            <a href="/book?country=${encodeURIComponent(p.country)}" class="px-4 py-2.5 og-btn og-btn-crimson font-label text-xs font-semibold">Target This University →</a>
          </div>
        </div>
        `,
        { eyebrow: p.region }
      );
    });
  });

  // 7. Interactive Student Chronicles Slideshow
  const FEATURED_CHRONICLE_IDS = [
    "arjun-nair-polimi",
    "meera-desai-unibo",
    "karthik-reddy-tum",
    "nikhil-sharma-tuwien",
    "priya-nambiar-toronto",
    "aditi-kulkarni-tudelft",
    "isha-verma-oxford",
  ];

  const HEADLINES_MAP = {
    "arjun-nair-polimi": ['DSU fee waiver and €7,200/yr stipend at ', 'Politecnico di Milano', '.'],
    "meera-desai-unibo": ['€11,000/yr Action 2 grant at the ', 'University of Bologna', '.'],
    "karthik-reddy-tum": ['APS cleared and admitted to ', 'TU Munich', ' for M.Sc. Informatics.'],
    "nikhil-sharma-tuwien": ['Studying CS in English at ', 'TU Wien', ' for €752.92 a semester.'],
    "priya-nambiar-toronto": ['MBA admit with CAD $35,000 award at ', 'Rotman, Toronto', '.'],
    "aditi-kulkarni-tudelft": ['From Bengaluru to M.Sc. CS at ', 'TU Delft', '.'],
    "isha-verma-oxford": ['From DU Economics to a bursary at ', 'Oxford', '.'],
  };

  async function initChronicleSlideshow() {
    const wrap = document.getElementById("chronicle-slideshow");
    const stage = document.getElementById("chronicle-stage");
    const tabsEl = document.getElementById("chronicle-tabs");
    const counterEl = document.getElementById("chronicle-counter");
    const prevBtn = document.getElementById("chronicle-prev");
    const nextBtn = document.getElementById("chronicle-next");
    const toggleBtn = document.getElementById("chronicle-toggle");
    const toggleIcon = document.getElementById("chronicle-toggle-icon");
    if (!wrap || !stage || !tabsEl) return;

    let slides = [];
    try {
      const res = await apiRequest("/api/cases");
      const all = res.cases || [];
      FEATURED_CHRONICLE_IDS.forEach((id) => {
        const found = all.find((c) => c.id === id);
        if (found) slides.push(found);
      });
      if (!slides.length) slides = all.slice(0, 7);
    } catch {
      return;
    }
    if (!slides.length) return;

    let activeIdx = 0;
    let isPaused = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let isHovered = false;
    let timer = null;

    function openCaseDetail(c) {
      openModal(
        `${c.student_name} — ${c.university}`,
        `
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-xl p-3.5">
            <span class="font-label text-xs font-bold text-amber-950">${escapeHtml(c.degree_name)}</span>
            <span class="font-mono text-xs font-semibold text-amber-900">${escapeHtml(c.ref_code)}</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <span class="text-[10px] font-label uppercase text-slate-500 block font-semibold">Starting Profile</span>
              <p class="mt-1 text-slate-700">${escapeHtml(c.audit_before)}</p>
            </div>
            <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <span class="text-[10px] font-label uppercase text-[#c81e24] block font-semibold">How OpenGate Helped</span>
              <p class="mt-1 text-slate-700">${escapeHtml(c.audit_pivot)}</p>
            </div>
            <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <span class="text-[10px] font-label uppercase text-emerald-700 block font-semibold">Outcome</span>
              <p class="mt-1 font-semibold text-slate-900">${escapeHtml(c.audit_outcome)}</p>
            </div>
          </div>
          <div class="flex flex-wrap justify-between items-center gap-3 pt-2 border-t border-slate-200">
            <span class="text-xs font-label text-slate-500">Advisor: ${escapeHtml(c.mentor)}</span>
            <div class="flex gap-2">
              <a href="/api/cases/${encodeURIComponent(c.id)}/pdf" class="px-4 py-2 rounded-xl bg-slate-100 border border-slate-200 font-label text-xs font-semibold hover:bg-slate-200">Download Case PDF</a>
              <a href="/book?country=${encodeURIComponent(c.destination)}" class="px-4 py-2 og-btn og-btn-crimson font-label text-xs font-semibold">Plan Similar Path →</a>
            </div>
          </div>
        </div>
        `,
        { eyebrow: `${c.dest_label} — Student Case Study` }
      );
    }

    function renderTabs() {
      tabsEl.innerHTML = slides
        .map((c, idx) => {
          const isActive = idx === activeIdx;
          const shortName = c.student_name.split(" ")[0];
          const countryMap = { europe: "Netherlands", uk: "UK", usa: "USA" };
          const countryName =
            countryMap[c.destination] ||
            c.destination.charAt(0).toUpperCase() + c.destination.slice(1);
          return `
            <button type="button" role="tab" aria-selected="${isActive}" data-slide-idx="${idx}"
              class="og-chronicle-tab px-3.5 py-2 rounded-xl border text-xs font-label cursor-pointer ${
                isActive
                  ? "is-active bg-[#0b1f3a] text-white border-[#0b1f3a] shadow-sm font-semibold"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:border-[#0b1f3a]/30 hover:bg-white"
              }">
              <span>${escapeHtml(shortName)}</span>
              <span class="opacity-65 ml-1">· ${escapeHtml(countryName)}</span>
              ${isActive ? '<span class="og-tab-bar"></span>' : ""}
            </button>
          `;
        })
        .join("");

      tabsEl.querySelectorAll("[data-slide-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          goTo(parseInt(btn.getAttribute("data-slide-idx"), 10));
        });
      });
    }

    function renderSlideContent(c) {
      const [prefix, accent, suffix] = HEADLINES_MAP[c.id] || [
        `${c.scholarship_badge} at `,
        c.university,
        ".",
      ];
      stage.innerHTML = `
        <div class="lg:col-span-5 relative">
          <div class="og-card og-card-hover p-3 overflow-hidden">
            <div class="relative rounded-xl overflow-hidden">
              <img class="w-full h-80 object-cover object-top" src="${escapeHtml(c.image_path)}" alt="${escapeHtml(c.student_name)} — ${escapeHtml(c.university)}" />
              <div class="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#0b1f3a]/85 backdrop-blur-sm text-white font-label text-[10px] font-semibold uppercase tracking-wide">
                ${escapeHtml(c.dest_label)}
              </div>
            </div>
            <div class="p-4 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <span class="font-headline font-bold text-sm text-[#0b1f3a] block truncate">${escapeHtml(c.student_name)}</span>
                <span class="text-xs font-label text-[#c81e24] font-semibold block truncate">${escapeHtml(c.test_metric)}</span>
              </div>
              <span class="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 font-label text-[10px] font-semibold shrink-0 uppercase">
                Admitted · ${escapeHtml(c.univ_abbr)}
              </span>
            </div>
          </div>
        </div>

        <div class="lg:col-span-7 space-y-6">
          <span class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-950 font-label text-xs font-semibold">
            ${escapeHtml(c.previous_bg)}
          </span>
          <h3 class="text-3xl sm:text-4xl font-headline font-extrabold tracking-tight text-[#0b1f3a] leading-tight">
            “${escapeHtml(prefix)}<span class="og-serif-accent text-[#c81e24]">${escapeHtml(accent)}</span>${escapeHtml(suffix)}”
          </h3>
          <p class="text-sm sm:text-base text-slate-600 leading-relaxed">
            “${escapeHtml(c.quote)}”
          </p>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 og-card p-4 bg-slate-50/70">
            <div>
              <span class="block text-[11px] font-label uppercase text-slate-500 font-medium">Admitted To</span>
              <span class="font-headline font-bold text-sm text-[#0b1f3a]">${escapeHtml(c.university)}</span>
            </div>
            <div>
              <span class="block text-[11px] font-label uppercase text-slate-500 font-medium">Funding / Rate</span>
              <span class="font-headline font-bold text-sm text-[#c81e24]">${escapeHtml(c.scholarship_badge)}</span>
            </div>
            <div>
              <span class="block text-[11px] font-label uppercase text-slate-500 font-medium">Visa Turnaround</span>
              <span class="font-headline font-bold text-sm text-[#0b1f3a]">${escapeHtml(c.visa_turnaround)}</span>
            </div>
          </div>
          <div class="pt-1 flex flex-wrap items-center gap-5">
            <button type="button" id="open-active-case-btn" class="og-arrow-link inline-flex items-center gap-1.5 text-xs font-label font-semibold text-[#0b1f3a] hover:text-[#c81e24] transition-colors cursor-pointer">
              <span>Read Full Case Study</span>
              <span class="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
            <span class="text-slate-300">•</span>
            <a href="/success" class="inline-flex items-center gap-1.5 text-xs font-label font-semibold text-[#1d4ed8] hover:underline transition-colors">
              <span>View All 13 Student Stories</span>
              <span class="material-symbols-outlined text-sm">open_in_new</span>
            </a>
          </div>
        </div>
      `;

      document.getElementById("open-active-case-btn")?.addEventListener("click", () => openCaseDetail(c));
      initTiltCards(stage);
      if (counterEl) counterEl.textContent = `${activeIdx + 1} / ${slides.length}`;
    }

    function scheduleNext() {
      clearTimeout(timer);
      wrap.classList.toggle("og-chronicle-paused", isPaused || isHovered);
      if (isPaused || isHovered) return;
      timer = setTimeout(() => goTo((activeIdx + 1) % slides.length), 6000);
    }

    function goTo(nextIdx) {
      const target = (nextIdx + slides.length) % slides.length;
      if (target === activeIdx && stage.children.length > 0) {
        scheduleNext();
        return;
      }
      stage.classList.add("is-leaving");
      setTimeout(() => {
        activeIdx = target;
        renderSlideContent(slides[activeIdx]);
        renderTabs();
        stage.classList.remove("is-leaving");
        stage.classList.add("is-entering");
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            stage.classList.remove("is-entering");
          });
        });
        scheduleNext();
      }, 220);
    }

    prevBtn?.addEventListener("click", () => goTo(activeIdx - 1));
    nextBtn?.addEventListener("click", () => goTo(activeIdx + 1));
    toggleBtn?.addEventListener("click", () => {
      isPaused = !isPaused;
      if (toggleIcon) toggleIcon.textContent = isPaused ? "play_arrow" : "pause";
      toggleBtn.setAttribute("aria-label", isPaused ? "Resume slideshow" : "Pause slideshow");
      scheduleNext();
    });

    wrap.addEventListener("mouseenter", () => {
      isHovered = true;
      scheduleNext();
    });
    wrap.addEventListener("mouseleave", () => {
      isHovered = false;
      scheduleNext();
    });

    renderSlideContent(slides[0]);
    renderTabs();
    scheduleNext();
  }
  initChronicleSlideshow();

  // 8. Interactive Eligibility Index Audit
  const elForm = document.getElementById("eligibility-form");
  const elReport = document.getElementById("el-report");
  if (elForm) {
    elForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const full_name = document.getElementById("el-name").value.trim();
      const gpa_raw = document.getElementById("el-gpa").value.trim();
      const english_score = document.getElementById("el-english").value.trim() || "IELTS 7.0";
      const study_level = document.getElementById("el-level").value;
      const target_country = document.getElementById("el-country").value;
      const btn = elForm.querySelector('button[type="submit"]');

      setButtonLoading(btn, true, "Computing Compatibility Index...");
      try {
        const res = await apiRequest("/api/assessments", {
          method: "POST",
          body: JSON.stringify({
            source_form: "eligibility_index",
            full_name,
            gpa_raw,
            english_score,
            study_level,
            target_country,
          }),
        });
        const r = res.report;
        saveRecentRecord({
          ref: res.reference_code,
          title: `Eligibility Index: ${target_country} (${study_level})`,
          summary: `${full_name} • Score ${r.eligibility_score}/100 • ${r.scholarship_band}`,
        });

        elReport.classList.remove("hidden");
        elReport.innerHTML = `
          <div class="og-fade-up space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span class="text-[10px] font-mono uppercase font-semibold text-[#c81e24] block">Audit Ref: ${escapeHtml(res.reference_code)}</span>
                <div class="text-xl font-headline font-extrabold text-slate-950">Eligibility Score: ${r.eligibility_score}/100</div>
              </div>
              <span class="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 font-mono text-[10px] font-semibold">${escapeHtml(r.visa_readiness)}</span>
            </div>
            <div class="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
              <div class="h-full rounded-full bg-gradient-to-r from-[#c81e24] to-[#1d4ed8] transition-all duration-700" style="width:${r.eligibility_score}%"></div>
            </div>
            <p class="text-xs text-slate-600">${escapeHtml(r.advisory_note)}</p>
            <div class="text-[11px] font-medium text-slate-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
              Grant Outlook: <strong>${escapeHtml(r.scholarship_band)}</strong>
            </div>
            <div class="space-y-1.5">
              <div class="text-[10px] font-mono uppercase font-semibold text-slate-500">Top Matched Programs</div>
              ${r.matched_programs
                .slice(0, 3)
                .map(
                  (m) => `
                <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                  <div class="min-w-0">
                    <div class="font-headline font-bold text-slate-900 truncate">${escapeHtml(m.university)}</div>
                    <div class="text-[11px] text-slate-500 truncate">${escapeHtml(m.degree_title)} • ${escapeHtml(m.tuition_display)}</div>
                  </div>
                  <div class="shrink-0 text-right">
                    <span class="px-2 py-0.5 rounded-full font-mono text-[10px] font-semibold ${
                      m.tier === "Safety"
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : m.tier === "Target"
                        ? "bg-blue-50 text-[#1d4ed8] border border-blue-200"
                        : "bg-rose-50 text-[#c81e24] border border-rose-200"
                    }">${escapeHtml(m.tier)} • ${m.match_probability}%</span>
                  </div>
                </div>`
                )
                .join("")}
            </div>
            <a href="/book?country=${encodeURIComponent(r.resolved_country === "ALL" ? target_country : r.resolved_country)}&degree=${encodeURIComponent(study_level)}&gpa=${encodeURIComponent(gpa_raw)}&name=${encodeURIComponent(full_name)}"
              class="block text-center py-3 og-btn og-btn-primary font-label text-xs font-semibold">
              Lock 1-on-1 Review With This Audit →
            </a>
          </div>
        `;
        showToast(`Eligibility Index generated (${res.reference_code}).`, "success");
      } catch (err) {
        showToast(err.message, "error");
      } finally {
        setButtonLoading(btn, false);
      }
    });
  }
})();
