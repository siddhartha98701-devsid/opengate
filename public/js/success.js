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
    escapeHtml,
    saveRecentRecord,
  } = window.OpenGate;

  initShell("success");

  let currentDest = "all";
  let currentDeg = "all";
  const storiesGrid = document.getElementById("stories-grid");
  const casesEmpty = document.getElementById("cases-empty");
  const countBadge = document.getElementById("cases-count-badge");

  async function loadCases() {
    renderSkeletonCards(storiesGrid, 6);
    try {
      const qs = new URLSearchParams({ destination: currentDest, degree: currentDeg }).toString();
      const res = await apiRequest(`/api/cases?${qs}`);
      const items = res.cases || [];
      renderCases(items);
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  function renderCases(items) {
    countBadge.innerHTML = `<span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> ${items.length} Student Stor${items.length === 1 ? "y" : "ies"}`;
    casesEmpty.classList.toggle("hidden", items.length > 0);

    storiesGrid.innerHTML = items
      .map(
        (c, idx) => `
      <article data-reveal data-delay="${Math.min(idx, 5) * 55}" data-tilt class="success-card og-card og-card-hover flex flex-col justify-between overflow-hidden">
        <div class="p-6 space-y-5">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-mono font-semibold">
              <span class="material-symbols-outlined text-xs">verified</span> Verified Admit
            </span>
            <span class="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">${escapeHtml(c.dest_label)}</span>
          </div>

          <div class="flex items-start gap-4">
            <img class="w-16 h-16 rounded-xl object-cover ring-1 ring-slate-900/15 shadow-sm shrink-0" src="${escapeHtml(c.image_path)}" alt="${escapeHtml(c.student_name)}" />
            <div class="min-w-0">
              <h3 class="text-lg font-headline font-bold text-slate-950 truncate">${escapeHtml(c.student_name)}</h3>
              <p class="text-xs text-slate-600 font-medium">${escapeHtml(c.previous_bg)}</p>
              <p class="text-[11px] font-mono text-slate-500 mt-1">${escapeHtml(c.test_metric)}</p>
            </div>
          </div>

          <div class="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <span class="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-semibold block">Admitted University</span>
              <span class="text-sm font-headline font-bold text-slate-950 block truncate">${escapeHtml(c.university)}</span>
              <span class="text-xs text-slate-600 block truncate">${escapeHtml(c.degree_name)}</span>
            </div>
            <div class="w-10 h-10 rounded-xl bg-[#0b1f3a] text-white font-headline font-bold text-xs flex items-center justify-center shrink-0">
              ${escapeHtml(c.univ_abbr)}
            </div>
          </div>

          <div class="w-full rounded-xl bg-rose-50 border border-rose-200 text-[#c81e24] px-3.5 py-2 font-label text-xs font-bold">
            ${escapeHtml(c.scholarship_badge)}
          </div>

          <div class="text-xs text-slate-700 leading-relaxed pl-3.5 border-l-2 border-[#c81e24]">
            “${escapeHtml(c.quote)}”
          </div>

          <div class="bg-slate-50 rounded-xl border border-slate-200 p-2.5 text-[11px] font-mono text-slate-500 flex items-center gap-2">
            <span class="material-symbols-outlined text-sm text-[#c81e24] shrink-0">mark_email_read</span>
            <span class="truncate">Ref: ${escapeHtml(c.ref_code)}</span>
          </div>
        </div>

        <div class="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between text-xs font-label font-semibold">
          <span class="text-slate-500">Mentor: ${escapeHtml(c.mentor)}</span>
          <button type="button" data-audit-id="${escapeHtml(c.id)}" class="text-[#c81e24] hover:underline flex items-center gap-1 cursor-pointer">
            Full Audit Case <span class="material-symbols-outlined text-sm">arrow_forward</span>
          </button>
        </div>
      </article>`
      )
      .join("");

    observeReveals(storiesGrid);
    initTiltCards(storiesGrid);

    storiesGrid.querySelectorAll("[data-audit-id]").forEach((btn) => {
      btn.addEventListener("click", () => openCaseModal(btn.getAttribute("data-audit-id")));
    });
  }

  async function openCaseModal(caseId) {
    try {
      const res = await apiRequest(`/api/cases/${encodeURIComponent(caseId)}`);
      const c = res.case;
      openModal(
        `${c.student_name} — ${c.university}`,
        `
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-xl bg-amber-50 border border-amber-200">
            <span class="font-label text-xs font-bold text-amber-950">${escapeHtml(c.degree_name)} • ${escapeHtml(c.scholarship_badge)}</span>
            <span class="font-mono text-xs font-semibold text-amber-900">${escapeHtml(c.ref_code)}</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <span class="text-[10px] font-mono uppercase font-semibold text-slate-500 block">Baseline Profile</span>
              <p class="mt-1 text-slate-700">${escapeHtml(c.audit_before)}</p>
            </div>
            <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <span class="text-[10px] font-mono uppercase font-semibold text-[#c81e24] block">OpenGate Pivot</span>
              <p class="mt-1 text-slate-700">${escapeHtml(c.audit_pivot)}</p>
            </div>
            <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <span class="text-[10px] font-mono uppercase font-semibold text-emerald-700 block">Verified Outcome</span>
              <p class="mt-1 font-semibold text-slate-900">${escapeHtml(c.audit_outcome)}</p>
            </div>
          </div>
          <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-wrap justify-between gap-2 font-mono">
            <span>Lead Mentor: <strong>${escapeHtml(c.mentor)}</strong></span>
            <span>Visa Turnaround: <strong>${escapeHtml(c.visa_turnaround)}</strong></span>
          </div>
          <div class="flex flex-wrap justify-end gap-2 pt-2">
            <a href="/api/cases/${encodeURIComponent(c.id)}/pdf" class="px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-200 font-label text-xs font-semibold hover:bg-slate-200">Download Audit PDF</a>
            <a href="/book" class="px-5 py-2.5 og-btn og-btn-crimson font-label text-xs font-semibold">Book Similar Strategy →</a>
          </div>
        </div>
        `,
        { eyebrow: `Student Case Study — ${c.dest_label}` }
      );
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  // Destination & Degree filter buttons
  const destButtons = document.querySelectorAll("#destination-filters .dest-btn");
  const degButtons = document.querySelectorAll("#degree-filters .deg-btn");

  function setButtonGroup(buttons, activeBtn) {
    buttons.forEach((b) => {
      b.classList.remove("bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
      b.classList.add("bg-white", "text-slate-700", "border-slate-200");
    });
    activeBtn.classList.add("bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
    activeBtn.classList.remove("bg-white", "text-slate-700", "border-slate-200");
  }

  destButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      setButtonGroup(destButtons, btn);
      currentDest = btn.getAttribute("data-dest");
      loadCases();
    });
  });

  degButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      setButtonGroup(degButtons, btn);
      currentDeg = btn.getAttribute("data-deg");
      loadCases();
    });
  });

  document.getElementById("reset-cases-btn")?.addEventListener("click", () => {
    currentDest = "all";
    currentDeg = "all";
    setButtonGroup(destButtons, destButtons[0]);
    setButtonGroup(degButtons, degButtons[0]);
    loadCases();
  });

  // Video Debrief Transcript Modal
  document.getElementById("play-video-debrief")?.addEventListener("click", () => {
    openModal(
      "Video Highlight — Rahul Verma (Lucknow · Columbia University)",
      `
      <div class="space-y-3 text-xs">
        <div class="p-3.5 rounded-xl bg-[#0b1f3a] text-white font-label">[00:00 – 02:10] Earlier draft: 12 college clubs listed on one crowded resume.</div>
        <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <strong>[02:11 – 04:45] What changed:</strong> "They told me honestly to drop half the club bullets and write clearly about my open-source project and real performance numbers."
        </div>
        <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <strong>[04:46 – 07:42] Result:</strong> "Columbia admitted me for M.S. Data Science, and I was later selected for a Teaching Assistantship."
        </div>
        <div class="flex justify-end gap-2 pt-2">
          <a href="/api/cases/rahul-verma-columbia/pdf" class="px-4 py-2.5 og-btn og-btn-crimson font-label font-semibold">Download Notes PDF</a>
        </div>
      </div>
      `,
      { eyebrow: "Student Interview • 07:42" }
    );
  });

  // Audio Tape Player
  let audioPlaying = false;
  let audioInterval = null;
  let audioSeconds = 4 * 60 + 18;
  const audioBtn = document.getElementById("audio-play-btn");
  const audioIcon = document.getElementById("audio-play-icon");
  const audioTimer = document.getElementById("audio-timer");
  const audioEq = document.getElementById("audio-eq");

  function fmtTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
  }

  audioBtn?.addEventListener("click", () => {
    audioPlaying = !audioPlaying;
    audioIcon.textContent = audioPlaying ? "pause" : "play_arrow";
    audioEq.classList.toggle("og-eq-playing", audioPlaying);
    if (audioPlaying) {
      audioInterval = setInterval(() => {
        audioSeconds += 1;
        if (audioSeconds > 18 * 60 + 22) audioSeconds = 0;
        audioTimer.textContent = `${fmtTime(audioSeconds)} / 18:22`;
      }, 1000);
      showToast("Playing Siddharth Iyer interview excerpt (ETH Zürich).", "info");
    } else {
      clearInterval(audioInterval);
    }
  });

  document.getElementById("open-audio-transcript-btn")?.addEventListener("click", () => {
    openModal(
      "Interview Notes — Siddharth Iyer (Indore · ETH Zürich)",
      `
      <div class="space-y-3 text-xs">
        <p class="p-3.5 rounded-xl bg-slate-50 border border-slate-200"><strong>00:42 — Cantonal Approval:</strong> "Swiss student visas take time because Zürich's cantonal office has to clear your file first. Knowing that 6–8 week wait ahead of time saved me a lot of stress."</p>
        <p class="p-3.5 rounded-xl bg-slate-50 border border-slate-200"><strong>04:18 — Funding Proof:</strong> "We put the full CHF 21,000 in one clean approved bank statement instead of mixing multiple family accounts."</p>
        <p class="p-3.5 rounded-xl bg-slate-50 border border-slate-200"><strong>12:05 — Portfolio:</strong> "ETH had strict size and layout rules for the architecture portfolio, and we checked every page twice before sending it."</p>
      </div>
      `,
      { eyebrow: "Audio Interview Notes" }
    );
  });

  // 2024 Admit Wall Audit Log Modal
  document.getElementById("open-audit-log-btn")?.addEventListener("click", () => {
    openModal(
      "2024 Institutional Placement Audit Log",
      `
      <div class="overflow-x-auto rounded-xl border border-slate-200">
        <table class="w-full text-xs border-collapse">
          <thead class="bg-[#0b1f3a] text-white font-label">
            <tr><th class="p-3 text-left">Institution</th><th class="p-3 text-left">Region</th><th class="p-3 text-right">2024 Admits</th><th class="p-3 text-right">Scholarships</th></tr>
          </thead>
          <tbody class="divide-y divide-slate-200 bg-white">
            <tr><td class="p-3 font-semibold">Politecnico di Milano (PoliMi)</td><td class="p-3">Italy</td><td class="p-3 text-right font-mono">38</td><td class="p-3 text-right font-mono">DSU Waiver + €7.2k/yr</td></tr>
            <tr><td class="p-3 font-semibold">Technical University of Munich</td><td class="p-3">Germany</td><td class="p-3 text-right font-mono">31</td><td class="p-3 text-right font-mono">Tuition-Free + DAAD</td></tr>
            <tr><td class="p-3 font-semibold">University of Bologna (UniBo)</td><td class="p-3">Italy</td><td class="p-3 text-right font-mono">29</td><td class="p-3 text-right font-mono">ER.GO / Action 2</td></tr>
            <tr><td class="p-3 font-semibold">Delft University of Technology</td><td class="p-3">Netherlands</td><td class="p-3 text-right font-mono">24</td><td class="p-3 text-right font-mono">Justus &amp; Louise Aid</td></tr>
            <tr><td class="p-3 font-semibold">University of Melbourne</td><td class="p-3">Australia</td><td class="p-3 text-right font-mono">58</td><td class="p-3 text-right font-mono">$1.8M</td></tr>
            <tr><td class="p-3 font-semibold">University of Toronto</td><td class="p-3">Canada</td><td class="p-3 text-right font-mono">44</td><td class="p-3 text-right font-mono">$1.4M</td></tr>
            <tr><td class="p-3 font-semibold">University of Sydney</td><td class="p-3">Australia</td><td class="p-3 text-right font-mono">41</td><td class="p-3 text-right font-mono">$920K</td></tr>
            <tr><td class="p-3 font-semibold">UCL London</td><td class="p-3">UK</td><td class="p-3 text-right font-mono">29</td><td class="p-3 text-right font-mono">£410K</td></tr>
            <tr><td class="p-3 font-semibold">Columbia University</td><td class="p-3">USA</td><td class="p-3 text-right font-mono">22</td><td class="p-3 text-right font-mono">$1.1M</td></tr>
            <tr><td class="p-3 font-semibold">Carnegie Mellon University</td><td class="p-3">USA</td><td class="p-3 text-right font-mono">19</td><td class="p-3 text-right font-mono">$1.6M</td></tr>
            <tr><td class="p-3 font-semibold">Imperial College London</td><td class="p-3">UK</td><td class="p-3 text-right font-mono">16</td><td class="p-3 text-right font-mono">£340K</td></tr>
            <tr><td class="p-3 font-semibold">University of Oxford</td><td class="p-3">UK</td><td class="p-3 text-right font-mono">14</td><td class="p-3 text-right font-mono">£520K</td></tr>
            <tr><td class="p-3 font-semibold">Harvard University</td><td class="p-3">USA</td><td class="p-3 text-right font-mono">08</td><td class="p-3 text-right font-mono">$890K</td></tr>
          </tbody>
        </table>
      </div>
      `,
      { eyebrow: "AUDITED COHORT REGISTRY // #SUC-9942" }
    );
  });

  // Quick Odds Check Diagnostic Form
  const oddsForm = document.getElementById("odds-form");
  const oddsResult = document.getElementById("odds-result");
  oddsForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const gpa_raw = document.getElementById("odds-gpa").value.trim();
    const target_country = document.getElementById("odds-country").value;
    const study_level = document.getElementById("odds-degree").value;
    const test_status = document.querySelector('input[name="test-status"]:checked')?.value || "Taken GRE/GMAT";
    const btn = oddsForm.querySelector('button[type="submit"]');

    setButtonLoading(btn, true, "Evaluating Cohort Fit...");
    try {
      const res = await apiRequest("/api/assessments", {
        method: "POST",
        body: JSON.stringify({
          source_form: "success_odds_check",
          full_name: "Success Page Candidate",
          gpa_raw,
          english_score: "IELTS 7.5",
          study_level,
          target_country,
          test_status,
        }),
      });
      const r = res.report;
      saveRecentRecord({
        ref: res.reference_code,
        title: `Odds Audit: ${target_country} (${study_level})`,
        summary: `Score ${r.eligibility_score}/100 • ${r.scholarship_band}`,
      });
      oddsResult.classList.remove("hidden");
      oddsResult.innerHTML = `
        <div class="og-fade-up space-y-2.5">
          <div class="flex items-center justify-between font-bold text-slate-950">
            <span>Feasibility Index: ${r.eligibility_score}/100</span>
            <span class="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 font-mono text-[10px]">${escapeHtml(res.reference_code)}</span>
          </div>
          <div class="text-slate-600">${escapeHtml(r.scholarship_band)}</div>
          <div class="space-y-1.5">
            ${r.matched_programs
              .slice(0, 2)
              .map(
                (m) =>
                  `<div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-between"><strong>${escapeHtml(m.university)}</strong><span class="font-mono text-[#c81e24]">${m.match_probability}% (${escapeHtml(m.tier)})</span></div>`
              )
              .join("")}
          </div>
          <a href="/book?country=${encodeURIComponent(target_country)}&degree=${encodeURIComponent(study_level)}&gpa=${encodeURIComponent(gpa_raw)}"
            class="block text-center py-2.5 og-btn og-btn-primary font-label font-semibold">
            Book 1-on-1 Review With Results →
          </a>
        </div>
      `;
      showToast(`Feasibility odds computed (${res.reference_code}).`, "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setButtonLoading(btn, false);
    }
  });

  loadCases();
})();
