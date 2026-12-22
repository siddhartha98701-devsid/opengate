(function () {
  "use strict";

  const { initShell, apiRequest, setButtonLoading, showToast, escapeHtml, saveRecentRecord } = window.OpenGate;
  initShell("book");

  const step1 = document.getElementById("step-1");
  const step2 = document.getElementById("step-2");
  const step3 = document.getElementById("step-3");
  const bar = document.getElementById("step-progress-bar");
  const labels = [
    document.getElementById("step-label-1"),
    document.getElementById("step-label-2"),
    document.getElementById("step-label-3"),
  ];

  function goToStep(step) {
    [step1, step2, step3].forEach((el, idx) => {
      el.classList.toggle("hidden", idx + 1 !== step);
      if (idx + 1 === step) {
        el.classList.add("og-fade-up");
      }
    });
    labels.forEach((lbl, idx) => {
      const circle = lbl.querySelector("span");
      if (idx + 1 === step) {
        lbl.classList.add("text-slate-950");
        lbl.classList.remove("text-slate-400");
        circle.className = "w-6 h-6 rounded-full bg-[#0b1f3a] text-white flex items-center justify-center text-[11px] font-mono";
      } else {
        lbl.classList.remove("text-slate-950");
        lbl.classList.add("text-slate-400");
        circle.className = "w-6 h-6 rounded-full bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center text-[11px] font-mono";
      }
    });
    const widths = { 1: "w-1/3", 2: "w-2/3", 3: "w-full" };
    bar.className = `h-full rounded-full bg-gradient-to-r from-[#c81e24] to-[#1d4ed8] transition-all duration-300 ${widths[step] || "w-1/3"}`;
  }

  labels.forEach((lbl) => {
    lbl.addEventListener("click", () => {
      if (!document.getElementById("booking-success-card").classList.contains("hidden")) return;
      goToStep(parseInt(lbl.getAttribute("data-goto"), 10));
    });
  });

  document.getElementById("to-step-2")?.addEventListener("click", () => goToStep(2));
  document.getElementById("back-to-1")?.addEventListener("click", () => goToStep(1));
  document.getElementById("to-step-3")?.addEventListener("click", () => goToStep(3));
  document.getElementById("back-to-2")?.addEventListener("click", () => goToStep(2));

  // Populate real upcoming dates & timezone
  const dateSelector = document.getElementById("date-selector");
  const tzBadge = document.getElementById("tz-badge");
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tzBadge && tz) tzBadge.textContent = `Time Zone: ${tz}`;
  } catch {}

  const dateLabels = ["TODAY", "TOMORROW", "DAY +2", "DAY +3"];
  const now = new Date();
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const weekdays = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

  if (dateSelector) {
    dateSelector.innerHTML = [0, 1, 2, 3]
      .map((offset) => {
        const d = new Date(now.getTime() + offset * 86400000);
        const topLabel = offset < 2 ? dateLabels[offset] : weekdays[d.getDay()];
        const bottomLabel = `${months[d.getMonth()]} ${d.getDate()}`;
        const active = offset === 0;
        return `
        <button type="button" data-date-value="${topLabel} • ${bottomLabel}"
          class="date-chip ${active ? "active bg-[#0b1f3a] text-white border-[#0b1f3a]" : "bg-slate-50 text-slate-800 border-slate-200 hover:border-slate-400"} p-2.5 rounded-xl border text-center cursor-pointer transition-all">
          <span class="block text-[10px] font-mono uppercase opacity-75">${topLabel}</span>
          <span class="block font-headline font-bold text-sm">${bottomLabel}</span>
        </button>`;
      })
      .join("");
  }

  // Interactive chips
  const destChips = document.querySelectorAll("#destination-selector .dest-chip");
  function setDestChipState(chip, active) {
    chip.classList.toggle("active", active);
    if (active) {
      chip.classList.add("bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
      chip.classList.remove("bg-slate-50", "text-slate-800", "border-slate-200");
      chip.querySelector("span:last-child").textContent = "✓";
      chip.querySelector("span:last-child").classList.remove("opacity-0");
    } else {
      chip.classList.remove("bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
      chip.classList.add("bg-slate-50", "text-slate-800", "border-slate-200");
      chip.querySelector("span:last-child").textContent = "+";
      chip.querySelector("span:last-child").classList.add("opacity-0");
    }
  }

  destChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      setDestChipState(chip, !chip.classList.contains("active"));
    });
  });

  // Prefill from URL params
  const params = new URLSearchParams(window.location.search);
  const preCountry = (params.get("country") || "").toLowerCase();
  if (preCountry) {
    destChips.forEach((c) => {
      const val = (c.getAttribute("data-country") || "").toLowerCase();
      setDestChipState(c, val.includes(preCountry));
    });
  }
  if (params.get("degree")) document.getElementById("cand-degree").value = params.get("degree");
  if (params.get("gpa")) document.getElementById("cand-gpa").value = params.get("gpa");
  if (params.get("name")) document.getElementById("cand-name").value = params.get("name");
  if (params.get("email")) document.getElementById("cand-email").value = params.get("email");

  // Single-select Intake
  const intakeChips = document.querySelectorAll("#intake-selector .intake-chip");
  intakeChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      intakeChips.forEach((c) => {
        c.classList.remove("active", "bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
        c.classList.add("bg-slate-50", "text-slate-800", "border-slate-200");
      });
      chip.classList.add("active", "bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
      chip.classList.remove("bg-slate-50", "text-slate-800", "border-slate-200");
    });
  });

  // Multi-select Tests
  const testChips = document.querySelectorAll("#test-selector .test-chip");
  testChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const label = chip.textContent.trim();
      if (label === "None Yet") {
        testChips.forEach((c) => {
          c.classList.remove("active", "bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
          c.classList.add("bg-slate-50", "text-slate-800", "border-slate-200");
        });
        chip.classList.add("active", "bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
        chip.classList.remove("bg-slate-50", "text-slate-800", "border-slate-200");
      } else {
        testChips.forEach((c) => {
          if (c.textContent.trim() === "None Yet") {
            c.classList.remove("active", "bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
            c.classList.add("bg-slate-50", "text-slate-800", "border-slate-200");
          }
        });
        chip.classList.toggle("active");
        if (chip.classList.contains("active")) {
          chip.classList.add("bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
          chip.classList.remove("bg-slate-50", "text-slate-800", "border-slate-200");
        } else {
          chip.classList.remove("bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
          chip.classList.add("bg-slate-50", "text-slate-800", "border-slate-200");
        }
      }
    });
  });

  // Date & Time Selection
  document.querySelectorAll("#date-selector .date-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("#date-selector .date-chip").forEach((c) => {
        c.classList.remove("active", "bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
        c.classList.add("bg-slate-50", "text-slate-800", "border-slate-200");
      });
      chip.classList.add("active", "bg-[#0b1f3a]", "text-white", "border-[#0b1f3a]");
      chip.classList.remove("bg-slate-50", "text-slate-800", "border-slate-200");
    });
  });

  document.querySelectorAll("#time-selector .time-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("#time-selector .time-chip").forEach((c) => {
        c.classList.remove("active", "bg-rose-50", "text-[#c81e24]", "border-[#c81e24]");
        c.classList.add("bg-slate-50", "text-slate-800", "border-slate-200");
      });
      chip.classList.add("active", "bg-rose-50", "text-[#c81e24]", "border-[#c81e24]");
      chip.classList.remove("bg-slate-50", "text-slate-800", "border-slate-200");
    });
  });

  // Advisor card selection synced with Step 3 dropdown
  const counselorSelect = document.getElementById("cand-counselor");
  const advisorCards = document.querySelectorAll("#advisor-card-list .advisor-card");

  function syncAdvisorCards(selectedName) {
    advisorCards.forEach((card) => {
      const isSelected = card.getAttribute("data-advisor") === selectedName;
      card.classList.toggle("border-[#c81e24]", isSelected);
      card.classList.toggle("bg-rose-50/60", isSelected);
      card.classList.toggle("ring-1", isSelected);
      card.classList.toggle("ring-[#c81e24]/30", isSelected);
      card.classList.toggle("border-slate-200", !isSelected);
      card.classList.toggle("bg-slate-50", !isSelected);
      const badge = card.querySelector(".advisor-badge");
      if (badge) {
        badge.textContent = isSelected ? "Selected ✓" : "Available";
        badge.className = isSelected
          ? "advisor-badge text-[10px] font-label font-semibold text-white bg-[#c81e24] border border-[#c81e24] px-2 py-0.5 rounded-full shrink-0"
          : "advisor-badge text-[10px] font-label font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full shrink-0";
      }
    });
  }

  advisorCards.forEach((card) => {
    card.addEventListener("click", () => {
      const name = card.getAttribute("data-advisor");
      if (counselorSelect && name) {
        counselorSelect.value = name;
        syncAdvisorCards(name);
        showToast(`${name} selected for your consultation.`, "info");
      }
    });
  });

  counselorSelect?.addEventListener("change", () => {
    syncAdvisorCards(counselorSelect.value);
  });

  // Submit Consultation Booking
  const confirmBtn = document.getElementById("confirm-booking-btn");
  const successCard = document.getElementById("booking-success-card");

  confirmBtn?.addEventListener("click", async () => {
    const full_name = document.getElementById("cand-name").value.trim();
    const email = document.getElementById("cand-email").value.trim();
    const phone = document.getElementById("cand-phone").value.trim();

    if (!full_name || !email || !phone) {
      showToast("Please fill out your full name, valid email, and direct phone number.", "error");
      return;
    }

    const countries = Array.from(document.querySelectorAll("#destination-selector .dest-chip.active")).map(
      (c) => c.getAttribute("data-country") || c.querySelector("span").textContent.trim()
    );
    const intake =
      document.querySelector("#intake-selector .intake-chip.active")?.textContent.trim() || "Fall 2027";
    const counseling_mode =
      document.querySelector('input[name="counseling-mode"]:checked')?.value || "Virtual (Zoom / Google Meet)";
    const education_level = document.getElementById("cand-edu").value;
    const target_degree = document.getElementById("cand-degree").value.trim() || "Masters";
    const gpa_raw = document.getElementById("cand-gpa").value.trim() || "Pending";
    const test_statuses = Array.from(document.querySelectorAll("#test-selector .test-chip.active")).map((c) =>
      c.textContent.trim()
    );
    const preferred_date =
      document.querySelector("#date-selector .date-chip.active")?.getAttribute("data-date-value") || "TODAY";
    const preferred_time =
      document.querySelector("#time-selector .time-chip.active")?.textContent.trim() || "03:30 PM";
    const counselor_name = counselorSelect?.value || "First Available Advisor";

    setButtonLoading(confirmBtn, true, "Locking Strategy Slot...");

    try {
      const res = await apiRequest("/api/consultations", {
        method: "POST",
        body: JSON.stringify({
          countries: countries.length ? countries : ["Italy"],
          intake,
          counseling_mode,
          education_level,
          target_degree,
          gpa_raw,
          test_statuses: test_statuses.length ? test_statuses : ["None Yet"],
          preferred_date,
          preferred_time,
          counselor_name,
          full_name,
          email,
          country_dial: document.getElementById("cand-dial").value,
          phone,
          city: document.getElementById("cand-city").value.trim(),
        }),
      });

      saveRecentRecord({
        ref: res.confirmation_code,
        title: `Consultation: ${res.countries}`,
        summary: `${res.preferred_date} @ ${res.preferred_time} • ${res.counselor_name}`,
        icsUrl: res.ics_url,
      });

      step3.classList.add("hidden");
      successCard.classList.remove("hidden");
      successCard.innerHTML = `
        <div class="og-fade-up space-y-6">
          <div class="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 mx-auto flex items-center justify-center shadow-sm">
            <span class="material-symbols-outlined text-4xl text-emerald-700 font-bold">check</span>
          </div>
          <div class="space-y-2">
            <span class="px-3 py-1 rounded-full bg-amber-100 border border-amber-300 text-[11px] font-mono font-semibold tracking-widest text-amber-950">
              CONFIRMATION #${escapeHtml(res.confirmation_code)}
            </span>
            <h3 class="font-headline font-extrabold text-2xl sm:text-3xl tracking-tight text-slate-950">
              Strategy Session Confirmed
            </h3>
            <p class="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
              Your consultation slot is confirmed. Download your calendar invite below to add it to Google Calendar, Apple Calendar, or Outlook.
            </p>
          </div>
          <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 max-w-md mx-auto text-left text-xs space-y-2">
            <div class="flex justify-between gap-2"><span class="text-slate-500">Assigned Specialist</span><strong class="text-slate-950">${escapeHtml(res.counselor_name)}</strong></div>
            <div class="flex justify-between gap-2"><span class="text-slate-500">Target Regions</span><strong class="text-slate-950">${escapeHtml(res.countries)}</strong></div>
            <div class="flex justify-between gap-2"><span class="text-slate-500">Date &amp; Time</span><strong class="text-slate-950 font-mono">${escapeHtml(res.preferred_date)} • ${escapeHtml(res.preferred_time)}</strong></div>
            <div class="flex justify-between gap-2"><span class="text-slate-500">Format</span><strong class="text-[#c81e24]">${escapeHtml(res.counseling_mode)}</strong></div>
          </div>
          <div class="pt-2 flex flex-col sm:flex-row gap-3 justify-center items-center">
            <a href="${escapeHtml(res.ics_url)}" class="px-5 py-3 og-btn og-btn-crimson font-label text-xs font-semibold flex items-center gap-2">
              <span class="material-symbols-outlined text-base">calendar_add_on</span> Download Calendar Invite (.ICS)
            </a>
            <button id="book-another-btn" type="button" class="px-5 py-3 og-btn og-btn-primary font-label text-xs font-semibold cursor-pointer">
              Book Another Session
            </button>
          </div>
        </div>
      `;
      document.getElementById("book-another-btn").addEventListener("click", () => window.location.reload());
      successCard.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setButtonLoading(confirmBtn, false);
    }
  });
})();
