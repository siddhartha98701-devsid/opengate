(function () {
  "use strict";

  const { initShell, apiRequest, showToast, openModal, escapeHtml } = window.OpenGate;
  initShell("services");

  const PROTOCOLS = {
    "01": {
      title: "Stage 01: Profile Evaluation & University Shortlisting",
      sla: "Turnaround: 72 Hours",
      deliverables: [
        "10-point GPA, ECTS credit, and backlog tolerance conversion across target countries",
        "8-university calibrated shortlist split into 3 Ambitious, 3 Target, and 2 Safety options",
        "Faculty lab & grant alignment map for thesis Master's and PhD applicants",
      ],
    },
    "02": {
      title: "Stage 02: SOP, LOR & Essay Mentorship",
      sla: "Turnaround: 5–7 Days per Revision Cycle",
      deliverables: [
        "Zero-template narrative architecture led by Ivy League & Oxbridge alumni editors",
        "Technical appendix & portfolio curation for Computer Science, Architecture & Design",
        "Recommender briefing memos ensuring LORs reinforce distinct quantitative competencies",
      ],
    },
    "03": {
      title: "Stage 03: Scholarship & Funding Strategy",
      sla: "Turnaround: Parallel With Admissions",
      deliverables: [
        "Dedicated essay tracks for Italian DSU / ER.GO / Action 2, DAAD, Eiffel, Chevening, and Erasmus Mundus",
        "Cold-email research outreach scripts for US/Canadian RA & TA tuition waivers",
        "Education loan rate comparison & co-applicant solvency structuring",
      ],
    },
    "04": {
      title: "Stage 04: Consular Student Visa Protocol",
      sla: "Turnaround: 48-Hour Dossier Audit",
      deliverables: [
        "Complete Universitaly / CIMEA / DOV, German VIDEX & APS, Campus France, DS-160, CAS, and Subclass 500 validation",
        "Italian DSU ISEE Parificato audit, German Sperrkonto activation, 28-day UKVI fund check & Canadian GIC verification",
        "214(b) / GS / Study Plan risk mitigation before embassy lodgement",
      ],
    },
    "05": {
      title: "Stage 05: High-Pressure Mock Interviews",
      sla: "Unlimited Rounds Prior to Visa Slot",
      deliverables: [
        "90-second rapid-fire questioning simulating real US F-1 & UKVI credibility interviews",
        "Recorded scorecard grading tone, financial clarity, and post-study return intent",
        "Oxbridge academic viva & MBA Kira Talent video assessment simulations",
      ],
    },
    "06": {
      title: "Stage 06: Pre-Departure & Forex Concierge",
      sla: "Active 45 Days Prior to Travel",
      deliverables: [
        "Verified student housing contracts (PBSA & university halls) with zero broker markup",
        "Multi-currency forex wire & card setup + statutory health insurance (TK, OSHC, IHS)",
        "City registration (Anmeldung / BRP / SIN) checklist & alumni arrival buddy match",
      ],
    },
  };

  document.querySelectorAll("#protocol-grid [data-protocol]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const code = btn.getAttribute("data-protocol");
      const p = PROTOCOLS[code];
      if (!p) return;
      openModal(
        p.title,
        `
        <div class="space-y-4">
          <div class="px-3 py-1 rounded-full bg-amber-100 text-amber-950 font-mono text-xs font-semibold inline-block">${escapeHtml(p.sla)}</div>
          <div>
            <h4 class="font-headline font-bold text-xs uppercase tracking-wider text-slate-500 mb-2">Verified Deliverables</h4>
            <ul class="space-y-2 text-xs">
              ${p.deliverables
                .map(
                  (d) =>
                    `<li class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5"><span class="w-2 h-2 rounded-full bg-[#c81e24] mt-1 shrink-0"></span><span class="text-slate-700">${escapeHtml(d)}</span></li>`
                )
                .join("")}
            </ul>
          </div>
          <div class="flex justify-end gap-3 pt-2">
            <a href="/book" class="px-5 py-2.5 og-btn og-btn-crimson font-label text-xs font-semibold">Initiate Protocol →</a>
          </div>
        </div>
        `,
        { eyebrow: `EXECUTION PROTOCOL // STAGE ${code}` }
      );
    });
  });

  // Interactive Visa Pipeline Clearance Tracker
  const countrySelect = document.getElementById("country-selector");
  const trackerStepsEl = document.getElementById("tracker-steps");
  const detailTitleEl = document.getElementById("detail-title");
  const detailDescEl = document.getElementById("detail-desc");
  const detailDocsEl = document.getElementById("detail-docs");
  const downloadPdfEl = document.getElementById("download-checklist-pdf");
  const windowLabelEl = document.getElementById("tracker-window-label");

  let currentChecklist = null;
  let activeStepNum = 3;

  async function loadChecklist(countryCode) {
    trackerStepsEl.innerHTML = Array.from({ length: 5 })
      .map(
        () => `
      <div class="rounded-xl border border-slate-200 p-4 space-y-3 bg-white">
        <div class="og-skeleton h-5 w-16 rounded-full"></div>
        <div class="og-skeleton h-4 w-3/4"></div>
        <div class="og-skeleton h-3 w-full"></div>
      </div>`
      )
      .join("");
    try {
      const res = await apiRequest(`/api/visa-checklists/${encodeURIComponent(countryCode)}`);
      currentChecklist = res.checklist;
      windowLabelEl.textContent = `Processing Window: ${currentChecklist.processing_window}`;
      downloadPdfEl.href = `/api/visa-checklists/${encodeURIComponent(countryCode)}/pdf`;
      renderSteps();
      selectStep(activeStepNum);
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  function renderSteps() {
    if (!currentChecklist) return;
    const icons = ["verified", "description", "account_balance", "fingerprint", "military_tech"];
    trackerStepsEl.innerHTML = currentChecklist.steps
      .map((s, idx) => {
        const isSelected = s.step === activeStepNum;
        const isCleared = s.status.includes("CLEARED");
        const cardStyle = isSelected
          ? "bg-white border-2 border-[#c81e24] shadow-[0_12px_28px_-10px_rgba(201,59,43,0.28)] -translate-y-0.5"
          : isCleared
          ? "bg-emerald-50/40 border border-emerald-200 hover:border-emerald-300"
          : "bg-slate-50/70 border border-slate-200 hover:border-slate-300";
        const badgeStyle = isSelected
          ? "bg-[#c81e24] text-white"
          : isCleared
          ? "bg-emerald-100 text-emerald-900"
          : "bg-slate-200/80 text-slate-700";

        return `
        <button type="button" data-step-num="${s.step}"
          class="text-left rounded-xl p-4 relative cursor-pointer transition-all ${cardStyle}">
          <div class="flex items-center justify-between mb-3">
            <span class="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full ${badgeStyle}">Step 0${s.step}</span>
            <span class="material-symbols-outlined ${isSelected ? "text-[#c81e24]" : "text-slate-700"} text-xl">${icons[idx] || "check"}</span>
          </div>
          <h4 class="text-sm font-headline font-bold text-slate-950 mb-1">${escapeHtml(s.label)}</h4>
          <p class="text-[11px] text-slate-600 mb-3 leading-relaxed">${escapeHtml(s.summary)}</p>
          <div class="text-[10px] font-mono font-semibold ${isCleared ? "text-emerald-700" : isSelected ? "text-[#c81e24]" : "text-slate-500"}">${escapeHtml(s.status)}</div>
        </button>`;
      })
      .join("");

    trackerStepsEl.querySelectorAll("[data-step-num]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeStepNum = parseInt(btn.getAttribute("data-step-num"), 10);
        renderSteps();
        selectStep(activeStepNum);
      });
    });
  }

  function selectStep(stepNum) {
    if (!currentChecklist) return;
    const step = currentChecklist.steps.find((s) => s.step === stepNum) || currentChecklist.steps[0];
    detailTitleEl.textContent = step.detail_title;
    detailDescEl.textContent = step.detail_desc;
    detailDocsEl.innerHTML = (step.docs || [])
      .map(
        (d) =>
          `<li class="p-3 rounded-xl bg-white border border-slate-200 flex items-start gap-2 text-slate-700"><span class="material-symbols-outlined text-sm text-[#c81e24] shrink-0 mt-0.5">check_box</span><span>${escapeHtml(d)}</span></li>`
      )
      .join("");
  }

  countrySelect?.addEventListener("change", () => {
    loadChecklist(countrySelect.value);
  });

  loadChecklist(countrySelect?.value || "it");
})();
