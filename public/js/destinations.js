(function () {
  "use strict";

  const {
    initShell,
    apiRequest,
    setButtonLoading,
    renderSkeletonCards,
    observeReveals,
    initTiltCards,
    showToast,
    openModal,
    closeModal,
    escapeHtml,
    getShortlist,
    saveShortlist,
    saveRecentRecord,
  } = window.OpenGate;

  initShell("destinations");

  const searchInput = document.getElementById("searchInput");
  const checkboxes = Array.from(document.querySelectorAll('input[name="country"]'));
  const levelBtns = Array.from(document.querySelectorAll(".level-btn"));
  const disciplineSelect = document.getElementById("disciplineSelect");
  const intakeRadios = Array.from(document.querySelectorAll('input[name="intake"]'));
  const budgetRange = document.getElementById("budgetRange");
  const budgetValue = document.getElementById("budgetValue");
  const sortSelect = document.getElementById("sortSelect");
  const filterTags = Array.from(document.querySelectorAll(".filter-tag"));
  const cardsGrid = document.getElementById("cardsGrid");
  const resultsCount = document.getElementById("resultsCount");
  const noResultsState = document.getElementById("noResultsState");
  const activeFilterBadge = document.getElementById("activeFilterBadge");
  const compareDrawer = document.getElementById("compareDrawer");

  const PAGE_SIZE = 24;
  let currentLevel = "ALL";
  let activeTags = new Set();
  let allProgramsCache = [];
  let lastFilteredItems = [];
  let visibleCount = PAGE_SIZE;
  const loadMoreWrap = document.getElementById("loadMoreWrap");
  const loadMoreBtn = document.getElementById("loadMoreBtn");
  const loadMoreMeta = document.getElementById("loadMoreMeta");

  const params = new URLSearchParams(window.location.search);
  const initialCountry = params.get("country");
  if (initialCountry) {
    checkboxes.forEach((cb) => {
      if (cb.value.toLowerCase() === initialCountry.toLowerCase()) cb.checked = true;
    });
  }
  if (params.get("q") && searchInput) {
    searchInput.value = params.get("q");
  }

  function buildQueryString() {
    const qs = new URLSearchParams();
    const q = (searchInput.value || "").trim();
    if (q) qs.set("q", q);
    const countries = checkboxes.filter((cb) => cb.checked).map((cb) => cb.value);
    if (countries.length) qs.set("country", countries.join(","));
    if (currentLevel !== "ALL") qs.set("level", currentLevel);
    if (disciplineSelect.value) qs.set("field", disciplineSelect.value);
    const intake = intakeRadios.find((r) => r.checked)?.value || "all";
    if (intake !== "all") qs.set("intake", intake);
    const maxCost = parseInt(budgetRange.value, 10);
    if (maxCost < 70000) qs.set("max_cost", String(maxCost));
    if (activeTags.size) qs.set("tags", Array.from(activeTags).join(","));
    qs.set("sort", sortSelect.value || "rank");
    return qs.toString();
  }

  function updateFilterBadge() {
    const countries = checkboxes.filter((cb) => cb.checked).map((cb) => cb.value);
    const maxBudget = parseInt(budgetRange.value, 10);
    const countryLbl = countries.length ? countries.join(", ") : "All Countries";
    const budgetLbl = maxBudget >= 70000 ? "Any Budget" : `Under $${Math.round(maxBudget / 1000)}k`;
    activeFilterBadge.textContent = `${countryLbl} • ${currentLevel} • ${budgetLbl}`;
  }

  async function fetchAndRenderPrograms(showSkeleton = true) {
    updateFilterBadge();
    resultsCount.textContent = "Querying Registry...";
    if (showSkeleton) {
      noResultsState.classList.add("hidden");
      renderSkeletonCards(cardsGrid, 4);
    }
    try {
      const qs = buildQueryString();
      const res = await apiRequest(`/api/programs?${qs}`);
      const items = res.programs || [];
      items.forEach((p) => {
        if (!allProgramsCache.some((c) => c.id === p.id)) allProgramsCache.push(p);
      });
      lastFilteredItems = items;
      if (showSkeleton) visibleCount = PAGE_SIZE;
      renderCards(items);
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  function renderCards(items) {
    const shortlist = getShortlist();
    const shown = items.slice(0, visibleCount);
    if (items.length > shown.length) {
      resultsCount.textContent = `Showing ${shown.length} of ${items.length} Curated Programs`;
    } else {
      resultsCount.textContent = `Showing ${items.length} Curated Program${items.length === 1 ? "" : "s"}`;
    }
    noResultsState.classList.toggle("hidden", items.length > 0);
    if (loadMoreWrap && loadMoreBtn && loadMoreMeta) {
      const remaining = items.length - shown.length;
      loadMoreWrap.classList.toggle("hidden", remaining <= 0);
      if (remaining > 0) {
        const nextBatch = Math.min(PAGE_SIZE, remaining);
        loadMoreBtn.textContent = `Load ${nextBatch} More Program${nextBatch === 1 ? "" : "s"} →`;
        loadMoreMeta.textContent = `${shown.length} of ${items.length} displayed`;
      }
    }

    const badgeTone = {
      "primary-fixed": "bg-amber-100 text-amber-950 border border-amber-300",
      secondary: "bg-[#c81e24] text-white",
      "tertiary-fixed": "bg-blue-100 text-blue-900 border border-blue-200",
      "surface-container-highest": "bg-white/95 text-slate-900 border border-slate-200",
    };

    cardsGrid.innerHTML = shown
      .map((p, idx) => {
        const isSaved = shortlist.some((s) => s.id === p.id);
        return `
        <article data-reveal data-delay="${Math.min(idx, 5) * 55}" data-tilt class="program-card og-card og-card-hover flex flex-col justify-between overflow-hidden group">
          <div>
            <div class="relative h-44 overflow-hidden border-b border-slate-900/10 cursor-pointer" data-detail-id="${escapeHtml(p.id)}">
              <img class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" src="${escapeHtml(p.image_path)}" alt="${escapeHtml(p.university)} campus" />
              <div class="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent"></div>
              <div class="absolute top-3 left-3 bg-[#0b1f3a]/85 backdrop-blur-sm text-white text-[10px] font-mono font-semibold px-2.5 py-1 rounded-full">
                ${escapeHtml(p.rank_badge)}
              </div>
              <div class="absolute top-3 right-3 ${badgeTone[p.highlight_tone] || "bg-amber-100 text-amber-950"} text-[10px] font-mono font-semibold px-2.5 py-1 rounded-full shadow-sm">
                ${escapeHtml(p.highlight_badge)}
              </div>
              <div class="absolute bottom-3 left-3 text-white text-xs font-label font-semibold flex items-center gap-1.5">
                <span class="w-1.5 h-1.5 rounded-full bg-amber-300"></span>
                ${escapeHtml(p.city)}
              </div>
            </div>

            <div class="p-5">
              <div class="flex items-center justify-between gap-2 mb-1.5">
                <span class="text-[11px] font-mono uppercase text-[#c81e24] font-semibold tracking-wider">${escapeHtml(p.department)}</span>
                <span class="text-[11px] font-mono text-slate-500">${escapeHtml(p.intake_label)}</span>
              </div>
              <h3 data-detail-id="${escapeHtml(p.id)}" class="text-lg font-headline font-bold tracking-tight text-slate-950 leading-snug hover:text-[#c81e24] transition-colors cursor-pointer">
                ${escapeHtml(p.degree_title)}
              </h3>
              <p class="text-xs font-medium text-slate-500 mt-1">${escapeHtml(p.university)}</p>

              <div class="mt-4 pt-3 border-t border-slate-100 space-y-2 text-xs">
                <div class="flex justify-between items-center gap-2">
                  <span class="text-slate-500">Tuition</span>
                  <span class="font-mono font-bold text-slate-950">${escapeHtml(p.tuition_display)}</span>
                </div>
                <div class="flex justify-between items-center gap-2">
                  <span class="text-slate-500">Work Right / Policy</span>
                  <span class="font-medium text-slate-800">${escapeHtml(p.work_right)}</span>
                </div>
                <div class="flex justify-between items-center gap-2">
                  <span class="text-slate-500">Deadline</span>
                  <span class="bg-rose-50 text-[#c81e24] border border-rose-200 px-2 py-0.5 rounded-full font-mono font-semibold text-[10px]">${escapeHtml(p.deadline_label)}</span>
                </div>
              </div>

              <div class="mt-4 flex flex-wrap gap-1.5">
                ${(p.feature_badges || [])
                  .map(
                    (b, i) =>
                      `<span class="text-[10px] font-medium px-2.5 py-0.5 rounded-full ${
                        i === 1 ? "bg-blue-50 text-[#1d4ed8] border border-blue-200" : "bg-slate-100 text-slate-700"
                      }">${escapeHtml(b)}</span>`
                  )
                  .join("")}
              </div>
            </div>
          </div>

          <div class="p-5 pt-0 mt-2 flex items-center gap-2">
            <button type="button" data-shortlist-id="${escapeHtml(p.id)}"
              class="shortlist-btn flex-1 py-2.5 px-3 rounded-xl ${
                isSaved ? "bg-amber-100 text-amber-950 border border-amber-300" : "bg-slate-100 text-slate-800 border border-slate-200"
              } font-label text-xs font-semibold hover:bg-[#0b1f3a] hover:text-white transition-colors text-center cursor-pointer">
              ${isSaved ? "✓ In Shortlist" : "+ Shortlist"}
            </button>
            <button type="button" data-detail-id="${escapeHtml(p.id)}"
              class="py-2.5 px-3 rounded-xl bg-white border border-slate-200 font-label text-xs font-semibold hover:border-slate-400 transition-colors cursor-pointer">
              Brief
            </button>
            <button type="button" data-apply-id="${escapeHtml(p.id)}"
              class="py-2.5 px-4 og-btn og-btn-crimson font-label text-xs font-semibold cursor-pointer">
              Apply
            </button>
          </div>
        </article>`;
      })
      .join("");

    observeReveals(cardsGrid);
    initTiltCards(cardsGrid);

    cardsGrid.querySelectorAll("[data-shortlist-id]").forEach((btn) => {
      btn.addEventListener("click", () => toggleShortlist(btn.getAttribute("data-shortlist-id")));
    });
    cardsGrid.querySelectorAll("[data-detail-id]").forEach((el) => {
      el.addEventListener("click", () => openProgramBrief(el.getAttribute("data-detail-id")));
    });
    cardsGrid.querySelectorAll("[data-apply-id]").forEach((btn) => {
      btn.addEventListener("click", () => openApplyModal(btn.getAttribute("data-apply-id")));
    });
  }

  function findProgram(id) {
    return allProgramsCache.find((p) => p.id === id);
  }

  function toggleShortlist(progId) {
    const p = findProgram(progId);
    if (!p) return;
    let list = getShortlist();
    const exists = list.findIndex((item) => item.id === progId);
    if (exists > -1) {
      list.splice(exists, 1);
      saveShortlist(list);
      showToast(`Removed ${p.degree_title} from shortlist.`, "info");
    } else {
      if (list.length >= 4) {
        showToast("Shortlist comparison cap is 4 programs. Remove one first.", "error");
        compareDrawer.classList.remove("translate-y-full");
        return;
      }
      list.push({
        id: p.id,
        name: `${p.university} — ${p.degree_title}`,
        shortName: p.degree_title,
        university: p.university,
        country: p.country,
        cost: p.tuition_display,
        livingCost: `$${(p.living_cost_usd || 0).toLocaleString()} / yr`,
        rank: p.rank_badge,
        workRight: p.work_right,
        testPolicy: p.test_policy,
        deadline: p.deadline_label,
        minGpa: `${p.min_gpa} / 4.0`,
        minIelts: `IELTS ${p.min_ielts}`,
      });
      saveShortlist(list);
      compareDrawer.classList.remove("translate-y-full");
      showToast(`Added ${p.university} to comparison dossier.`, "success");
    }
    updateShortlistUI();
    fetchAndRenderPrograms(false);
  }

  function updateShortlistUI() {
    const shortlisted = getShortlist();
    document.getElementById("floatingCount").textContent = String(shortlisted.length);
    document.getElementById("shortlistCountHeader").textContent = String(shortlisted.length);
    document.getElementById("drawerBadge").textContent = `${shortlisted.length}/4 Selected`;
    document.getElementById("shortlistBar").style.width = `${(shortlisted.length / 4) * 100}%`;
    const floatingTrigger = document.getElementById("floatingDrawerTrigger");
    if (floatingTrigger) {
      floatingTrigger.classList.toggle("hidden", shortlisted.length === 0);
    }

    const container = document.getElementById("shortlistContainer");
    container.innerHTML = "";
    for (let i = 0; i < 4; i++) {
      const item = shortlisted[i];
      if (item) {
        const div = document.createElement("div");
        div.className = "p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between";
        div.innerHTML = `
          <div>
            <div class="flex justify-between items-start gap-2">
              <span class="text-[10px] font-mono font-semibold text-[#c81e24] uppercase">${escapeHtml(item.country)}</span>
              <button type="button" data-remove-id="${escapeHtml(item.id)}" class="text-xs text-slate-400 font-bold hover:text-[#c81e24] cursor-pointer">✕</button>
            </div>
            <h5 class="text-xs font-headline font-bold text-slate-950 mt-1 line-clamp-1">${escapeHtml(item.name)}</h5>
            <span class="text-[11px] font-mono font-semibold text-slate-700 block mt-1">${escapeHtml(item.cost)}</span>
          </div>
          <span class="mt-2 text-[10px] font-mono text-slate-500">${escapeHtml(item.rank)}</span>
        `;
        container.appendChild(div);
      } else {
        const empty = document.createElement("div");
        empty.className = "p-3 rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-xs font-label text-slate-400";
        empty.textContent = `Slot ${i + 1}: Available`;
        container.appendChild(empty);
      }
    }

    container.querySelectorAll("[data-remove-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-remove-id");
        const next = getShortlist().filter((s) => s.id !== id);
        saveShortlist(next);
        updateShortlistUI();
        fetchAndRenderPrograms(false);
      });
    });
  }

  async function openProgramBrief(progId) {
    try {
      const res = await apiRequest(`/api/programs/${encodeURIComponent(progId)}`);
      const p = res.program;
      openModal(
        `${p.university} — ${p.degree_title}`,
        `
        <div class="space-y-4">
          <div class="flex flex-wrap gap-2">
            <span class="px-2.5 py-0.5 rounded-full bg-[#0b1f3a] text-white text-[11px] font-mono font-semibold">${escapeHtml(p.rank_badge)}</span>
            <span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-950 text-[11px] font-mono font-semibold">${escapeHtml(p.city)}</span>
            <span class="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 text-[11px] font-mono font-semibold">Tier: ${escapeHtml(p.acceptance_tier)}</span>
          </div>
          <p class="leading-relaxed text-xs sm:text-sm text-slate-600">${escapeHtml(p.curriculum_summary)}</p>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200"><span class="text-[10px] uppercase text-slate-500 block">Annual Tuition</span><strong>${escapeHtml(p.tuition_display)}</strong></div>
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200"><span class="text-[10px] uppercase text-slate-500 block">Est. Living / Yr</span><strong>$${p.living_cost_usd.toLocaleString()} USD</strong></div>
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200"><span class="text-[10px] uppercase text-slate-500 block">Work Authorization</span><strong>${escapeHtml(p.work_right)}</strong></div>
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200"><span class="text-[10px] uppercase text-slate-500 block">Min GPA Baseline</span><strong>${p.min_gpa} / 4.0</strong></div>
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200"><span class="text-[10px] uppercase text-slate-500 block">English Floor</span><strong>IELTS ${p.min_ielts}</strong></div>
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200"><span class="text-[10px] uppercase text-slate-500 block">Test Policy</span><strong>${escapeHtml(p.test_policy)}</strong></div>
          </div>
          <div class="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
            <strong class="font-mono uppercase text-[10px] block mb-0.5">Scholarship &amp; Grant Outlook</strong>
            ${escapeHtml(p.scholarship_note)}
          </div>
          <div class="flex flex-wrap justify-end gap-2 pt-2">
            <button type="button" id="modal-add-shortlist" class="px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-200 font-label text-xs font-semibold hover:bg-slate-200 cursor-pointer">+ Toggle Shortlist</button>
            <button type="button" id="modal-apply-btn" class="px-5 py-2.5 og-btn og-btn-crimson font-label text-xs font-semibold cursor-pointer">Start Direct Application →</button>
          </div>
        </div>
        `,
        { eyebrow: `${p.department} // ${p.intake_label}` }
      );
      document.getElementById("modal-add-shortlist").addEventListener("click", () => toggleShortlist(p.id));
      document.getElementById("modal-apply-btn").addEventListener("click", () => {
        closeModal();
        openApplyModal(p.id);
      });
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  function openApplyModal(progId) {
    const p = findProgram(progId);
    const items = p ? [p] : getShortlist();
    if (!items.length) return;
    const names = items.map((x) => `${x.university} — ${x.degree_title || x.shortName}`);
    const ids = items.map((x) => x.id);

    openModal(
      p ? `Apply: ${p.university}` : "Joint Shortlist Application",
      `
      <form id="direct-apply-form" class="space-y-4">
        <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
          <span class="font-mono uppercase text-[10px] text-[#c81e24] font-semibold block">Selected Target(s)</span>
          <ul class="mt-1 space-y-1 font-semibold text-slate-900">
            ${names.map((n) => `<li>• ${escapeHtml(n)}</li>`).join("")}
          </ul>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-[11px] font-label font-semibold text-slate-600 mb-1">Candidate Full Name *</label>
            <input id="app-name" required type="text" placeholder="Full Name" class="w-full px-3 py-2.5 text-xs rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#1d4ed8] focus:outline-none" />
          </div>
          <div>
            <label class="block text-[11px] font-label font-semibold text-slate-600 mb-1">Official Email *</label>
            <input id="app-email" required type="email" placeholder="name@domain.com" class="w-full px-3 py-2.5 text-xs rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#1d4ed8] focus:outline-none" />
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-[11px] font-label font-semibold text-slate-600 mb-1">Direct Phone</label>
            <input id="app-phone" type="tel" placeholder="+1 / +44 / +91..." class="w-full px-3 py-2.5 text-xs rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#1d4ed8] focus:outline-none" />
          </div>
          <div>
            <label class="block text-[11px] font-label font-semibold text-slate-600 mb-1">Current GPA / %</label>
            <input id="app-gpa" type="text" placeholder="e.g. 3.6 / 4.0" class="w-full px-3 py-2.5 text-xs rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#1d4ed8] focus:outline-none" />
          </div>
          <div>
            <label class="block text-[11px] font-label font-semibold text-slate-600 mb-1">Target Intake</label>
            <select id="app-intake" class="w-full px-3 py-2.5 text-xs rounded-xl bg-slate-50 border border-slate-200 font-medium">
              <option>Fall 2027</option>
              <option>Spring 2027</option>
              <option>Fall 2028</option>
            </select>
          </div>
        </div>
        <div>
          <label class="block text-[11px] font-label font-semibold text-slate-600 mb-1">Academic Background / Scholarship Notes</label>
          <textarea id="app-note" rows="3" placeholder="Brief summary of degree, work/research experience, or scholarship focus..." class="w-full px-3 py-2.5 text-xs rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#1d4ed8] focus:outline-none"></textarea>
        </div>
        <button type="submit" class="w-full py-3 og-btn og-btn-crimson font-label text-xs font-semibold cursor-pointer">
          Submit Application Inquiry →
        </button>
      </form>
      <div id="app-success" class="hidden space-y-3 text-center py-4"></div>
      `,
      { eyebrow: "Direct Application" }
    );

    const form = document.getElementById("direct-apply-form");
    const submitBtn = form.querySelector('button[type="submit"]');
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      setButtonLoading(submitBtn, true, "Submitting Dossier...");
      try {
        const res = await apiRequest("/api/applications", {
          method: "POST",
          body: JSON.stringify({
            program_ids: ids,
            program_names: names,
            full_name: document.getElementById("app-name").value.trim(),
            email: document.getElementById("app-email").value.trim(),
            phone: document.getElementById("app-phone").value.trim(),
            gpa_raw: document.getElementById("app-gpa").value.trim(),
            intake: document.getElementById("app-intake").value,
            statement_note: document.getElementById("app-note").value.trim(),
          }),
        });
        saveRecentRecord({
          ref: res.application_ref,
          title: `Application: ${names[0]}`,
          summary: `${names.length} program(s) • Direct Desk Review`,
        });
        form.classList.add("hidden");
        const box = document.getElementById("app-success");
        box.classList.remove("hidden");
        box.innerHTML = `
          <div class="inline-block px-3 py-1 rounded-full bg-amber-100 border border-amber-300 font-mono font-semibold text-xs">${escapeHtml(res.application_ref)}</div>
          <h4 class="font-headline font-bold text-xl text-[#0b1f3a]">Application Saved</h4>
          <p class="text-xs text-slate-600">${escapeHtml(res.message)}</p>
          <a href="/book?country=${encodeURIComponent(items[0].country)}" class="inline-block px-5 py-2.5 og-btn og-btn-primary font-label text-xs font-semibold">Book Advisor Review →</a>
        `;
        showToast(res.message, "success");
      } catch (err) {
        showToast(err.message, "error");
      } finally {
        setButtonLoading(submitBtn, false);
      }
    });
  }

  document.getElementById("launchCompareBtn")?.addEventListener("click", () => {
    const shortlisted = getShortlist();
    if (!shortlisted.length) {
      showToast("Add at least 1 program to compare.", "error");
      return;
    }
    const headers = shortlisted
      .map(
        (s) => `
      <th class="p-3.5 border-b border-l border-white/10 bg-[#0b1f3a] text-white text-left min-w-[165px]">
        <div class="text-[10px] text-amber-300 font-mono uppercase">${escapeHtml(s.country)}</div>
        <div class="text-xs font-headline font-bold mt-0.5">${escapeHtml(s.university || s.name)}</div>
        <div class="text-[11px] font-normal text-slate-400">${escapeHtml(s.shortName || "")}</div>
      </th>`
      )
      .join("");

    const rows = [
      ["World Ranking", (s) => s.rank || "Tier 1"],
      ["Annual Tuition", (s) => s.cost],
      ["Est. Living Cost", (s) => s.livingCost || "Country Standard"],
      ["Post-Study Work", (s) => s.workRight || "Verified PSW"],
      ["Test Policy", (s) => s.testPolicy || "Standard"],
      ["Min GPA / English", (s) => `${s.minGpa || "3.2"} • ${s.minIelts || "IELTS 6.5"}`],
      ["Intake Deadline", (s) => s.deadline || "Fall 2027"],
    ]
      .map(
        ([label, fn]) => `
      <tr class="border-b border-slate-200 last:border-b-0">
        <td class="p-3.5 bg-slate-50 font-label text-xs font-semibold text-slate-700 border-r border-slate-200">${escapeHtml(label)}</td>
        ${shortlisted.map((s) => `<td class="p-3.5 text-xs border-r border-slate-100 last:border-r-0 bg-white font-medium text-slate-900">${escapeHtml(fn(s))}</td>`).join("")}
      </tr>`
      )
      .join("");

    openModal(
      "Side-by-Side Degree Evaluation Matrix",
      `
      <div class="overflow-x-auto rounded-xl border border-slate-200">
        <table class="w-full border-collapse">
          <thead><tr><th class="p-3.5 bg-slate-100 border-b border-slate-200 text-left text-xs font-label font-semibold text-slate-700">Metric</th>${headers}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="flex flex-wrap justify-end gap-3 pt-2">
        <button type="button" id="compare-apply-all" class="px-5 py-2.5 og-btn og-btn-crimson font-label text-xs font-semibold cursor-pointer">
          Apply to Shortlisted (${shortlisted.length}) →
        </button>
      </div>
      `,
      { eyebrow: "Program Comparison", maxWidth: "max-w-4xl" }
    );

    document.getElementById("compare-apply-all").addEventListener("click", () => {
      closeModal();
      openApplyModal(null);
    });
  });

  // Office contact card is now static single-address (Palermo, Italy)

  // Wire Filters & Drawer Triggers
  let searchTimer = null;
  searchInput?.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => fetchAndRenderPrograms(true), 180);
  });
  checkboxes.forEach((cb) => cb.addEventListener("change", () => fetchAndRenderPrograms(true)));
  disciplineSelect?.addEventListener("change", () => fetchAndRenderPrograms(true));
  intakeRadios.forEach((r) => r.addEventListener("change", () => fetchAndRenderPrograms(true)));
  sortSelect?.addEventListener("change", () => fetchAndRenderPrograms(true));

  budgetRange?.addEventListener("input", () => {
    const val = parseInt(budgetRange.value, 10);
    budgetValue.textContent = val >= 70000 ? "$65,000+ / yr" : `$${val.toLocaleString()} / yr`;
  });
  budgetRange?.addEventListener("change", () => fetchAndRenderPrograms(true));

  levelBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      levelBtns.forEach((b) => {
        b.classList.remove("bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
        b.classList.add("bg-white", "border-slate-200");
      });
      btn.classList.add("bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
      btn.classList.remove("bg-white", "border-slate-200");
      currentLevel = btn.getAttribute("data-level");
      fetchAndRenderPrograms(true);
    });
  });

  filterTags.forEach((btn) => {
    btn.addEventListener("click", () => {
      const tag = btn.getAttribute("data-tag");
      if (activeTags.has(tag)) {
        activeTags.delete(tag);
        btn.classList.remove("bg-[#0b1f3a]", "text-white");
        btn.classList.add("bg-white");
      } else {
        activeTags.add(tag);
        btn.classList.add("bg-[#0b1f3a]", "text-white");
        btn.classList.remove("bg-white");
      }
      fetchAndRenderPrograms(true);
    });
  });

  function resetAll() {
    if (searchInput) searchInput.value = "";
    checkboxes.forEach((cb) => (cb.checked = false));
    if (disciplineSelect) disciplineSelect.value = "";
    intakeRadios.forEach((r) => (r.checked = r.value === "all"));
    if (budgetRange) budgetRange.value = "70000";
    if (budgetValue) budgetValue.textContent = "$65,000+ / yr";
    if (sortSelect) sortSelect.value = "rank";
    activeTags.clear();
    filterTags.forEach((b) => {
      b.classList.remove("bg-[#0b1f3a]", "text-white");
      b.classList.add("bg-white");
    });
    currentLevel = "ALL";
    levelBtns.forEach((b, i) => {
      if (i === 0) {
        b.classList.add("bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
        b.classList.remove("bg-white", "border-slate-200");
      } else {
        b.classList.remove("bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
        b.classList.add("bg-white", "border-slate-200");
      }
    });
    fetchAndRenderPrograms(true);
  }

  document.getElementById("resetAllFilters")?.addEventListener("click", resetAll);
  document.getElementById("resetFormBtn")?.addEventListener("click", resetAll);
  document.getElementById("clearStateBtn")?.addEventListener("click", resetAll);

  document.getElementById("floatingDrawerTrigger")?.addEventListener("click", () => {
    compareDrawer.classList.toggle("translate-y-full");
  });
  document.getElementById("openDrawerHeaderBtn")?.addEventListener("click", () => {
    compareDrawer.classList.toggle("translate-y-full");
  });
  document.getElementById("closeDrawerBtn")?.addEventListener("click", () => {
    compareDrawer.classList.add("translate-y-full");
  });
  document.getElementById("clearShortlistBtn")?.addEventListener("click", () => {
    saveShortlist([]);
    updateShortlistUI();
    fetchAndRenderPrograms(false);
  });

  loadMoreBtn?.addEventListener("click", () => {
    visibleCount += PAGE_SIZE;
    renderCards(lastFilteredItems);
  });

  updateShortlistUI();
  fetchAndRenderPrograms(true);
})();
