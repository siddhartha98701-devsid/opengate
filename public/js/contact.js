(function () {
  "use strict";

  const { initShell, apiRequest, setButtonLoading, observeReveals, showToast, escapeHtml, saveRecentRecord } = window.OpenGate;
  initShell("contact");

  const HUBS = [
    {
      id: "palermo",
      city: "Palermo",
      tag: "HEAD OFFICE",
      color: "bg-[#c81e24] text-white",
      address: "Via Filippo Corazza, 121, Palermo - 90127, Italy",
      email: "info@opengateoverseas.it",
      hours: "Mon–Sat • Online & In-Person Appointments",
      specialty: "Italy, Germany, Austria, Canada, Europe & Global Admissions",
    },
  ];

  const FAQS = [
    {
      q: "Why does OpenGate Overseas specialize in Italy, Germany & Europe?",
      a: "Public universities in Italy, Germany, and Austria offer globally ranked English-taught degrees starting from €0–€3,943/yr (with select institutions like TUM charging non-EU tuition) plus DSU, DAAD, and OeAD scholarships. We extend seamlessly to Canada, the UK, USA, Australia, and Singapore.",
    },
    {
      q: "Do you handle Universitaly, CIMEA/DOV, and DSU ISEE Parificato for Italy?",
      a: "Yes. Our Milan desk manages your complete Italian dossier — university shortlisting, Universitaly pre-enrollment, apostille/sworn translations, CIMEA comparability or DOV, DSU scholarship income conversion, and Type D visa filing.",
    },
    {
      q: "Do you handle German Sperrkonto (Blocked Account) and APS coordination?",
      a: "Yes. Our Berlin desk integrates directly with recognized German federal banking providers for €11,904 blocked accounts, TK/Barmer statutory health insurance, Uni-Assist VPDs, and expedited APS document checks.",
    },
    {
      q: "Does OpenGate steer students toward commission-paying colleges?",
      a: "No. Our advisory agreement explicitly prohibits commission-biased shortlisting. Candidates retain 100% ownership of every application email and university portal login.",
    },
  ];

  const hubsGrid = document.getElementById("hubs-grid");
  const hubSelect = document.getElementById("ct-hub");
  const catSelect = document.getElementById("ct-category");
  const hubPill = document.getElementById("selected-hub-pill");

  let selectedHubCity = "Palermo";
  const params = new URLSearchParams(window.location.search);
  const hubParam = (params.get("hub") || "").toLowerCase();
  const matchedHub = HUBS.find((h) => h.id === hubParam || h.city.toLowerCase() === hubParam);
  if (matchedHub) selectedHubCity = matchedHub.city;
  if (params.get("category") && catSelect) {
    const catVal = params.get("category");
    Array.from(catSelect.options).forEach((opt) => {
      if (opt.value.toLowerCase().includes(catVal.toLowerCase())) opt.selected = true;
    });
  }

  function renderHubs() {
    hubSelect.value = selectedHubCity;
    hubPill.textContent = "Palermo, Italy";

    const h = HUBS[0];
    hubsGrid.innerHTML = `
      <div data-reveal class="p-6 og-card border border-[#0b1f3a]/15 space-y-4">
        <div class="flex items-center justify-between gap-2">
          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-label uppercase font-semibold ${h.color}">${escapeHtml(h.tag)}</span>
          <span class="text-[11px] font-label font-semibold text-emerald-700">Open for Inquiries</span>
        </div>
        <div>
          <h3 class="font-headline font-bold text-2xl text-[#0b1f3a]">OpenGate Overseas</h3>
          <div class="flex items-start gap-2.5 mt-3 text-sm text-slate-700">
            <span class="material-symbols-outlined text-lg text-[#c81e24] shrink-0 mt-0.5">location_on</span>
            <span>${escapeHtml(h.address)}</span>
          </div>
          <div class="flex items-center gap-2.5 mt-2.5 text-sm">
            <span class="material-symbols-outlined text-lg text-[#c81e24] shrink-0">mail</span>
            <a href="mailto:${escapeHtml(h.email)}" class="font-semibold text-[#0b1f3a] hover:text-[#c81e24] underline underline-offset-2">${escapeHtml(h.email)}</a>
          </div>
        </div>
        <div class="pt-3 border-t border-slate-100 text-xs text-slate-500 space-y-1">
          <div>${escapeHtml(h.hours)}</div>
          <div class="text-slate-800 font-medium">${escapeHtml(h.specialty)}</div>
        </div>
        <a href="/book" class="inline-flex items-center justify-center w-full py-3 og-btn og-btn-primary font-label text-xs font-semibold">
          Book a Free 1-on-1 Consultation →
        </a>
      </div>`;

    observeReveals(hubsGrid);
  }

  hubSelect?.addEventListener("change", () => {
    selectedHubCity = hubSelect.value;
    renderHubs();
  });

  // Render FAQs with smooth animated expand/collapse
  const faqList = document.getElementById("faq-list");
  faqList.innerHTML = FAQS.map(
    (f, idx) => `
    <div class="og-card overflow-hidden transition-colors hover:border-[#0b1f3a]/25">
      <button type="button" data-faq-idx="${idx}" aria-expanded="${idx === 0 ? "true" : "false"}"
        class="w-full p-5 text-left flex items-center justify-between gap-4 font-headline font-bold text-sm text-[#0b1f3a] hover:bg-slate-50/80 transition-colors cursor-pointer">
        <span>${escapeHtml(f.q)}</span>
        <span class="material-symbols-outlined text-lg text-[#c81e24] shrink-0 transition-transform duration-300 ${idx === 0 ? "rotate-180" : ""}">${idx === 0 ? "remove" : "add"}</span>
      </button>
      <div class="og-faq-panel ${idx === 0 ? "is-open" : ""}">
        <div class="og-faq-inner">
          <div class="px-5 pb-5 pt-2 text-xs text-slate-600 leading-relaxed border-t border-slate-100">
            ${escapeHtml(f.a)}
          </div>
        </div>
      </div>
    </div>`
  ).join("");

  faqList.querySelectorAll("[data-faq-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const panel = btn.nextElementSibling;
      const open = panel.classList.toggle("is-open");
      btn.setAttribute("aria-expanded", String(open));
      const icon = btn.querySelector("span:last-child");
      icon.textContent = open ? "remove" : "add";
      icon.classList.toggle("rotate-180", open);
    });
  });

  // Contact Form Submission
  const form = document.getElementById("contact-form");
  const successBox = document.getElementById("contact-success");
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const hub_city = hubSelect.value;
    const category = catSelect.value;
    const full_name = document.getElementById("ct-name").value.trim();
    const email = document.getElementById("ct-email").value.trim();
    const phone = document.getElementById("ct-phone").value.trim();
    const message = document.getElementById("ct-message").value.trim();
    const submitBtn = form.querySelector('button[type="submit"]');

    setButtonLoading(submitBtn, true, "Sending message...");
    try {
      const res = await apiRequest("/api/contact", {
        method: "POST",
        body: JSON.stringify({ hub_city, category, full_name, email, phone, message }),
      });
      saveRecentRecord({
        ref: res.ticket_ref,
        title: `Desk Ticket: ${hub_city} (${category})`,
        summary: `${full_name} • Assigned to ${hub_city} Hub`,
      });
      form.classList.add("hidden");
      successBox.classList.remove("hidden");
      successBox.innerHTML = `
        <div class="og-fade-up space-y-3">
          <span class="inline-block px-3 py-1 rounded-full bg-amber-100 border border-amber-300 font-mono font-semibold text-xs">${escapeHtml(res.ticket_ref)}</span>
          <h3 class="font-headline font-bold text-2xl text-[#0b1f3a]">Inquiry Received</h3>
          <p class="text-xs text-slate-600 max-w-md mx-auto">${escapeHtml(res.message)} A regional specialist will respond to <strong>${escapeHtml(email)}</strong> within 4 business hours.</p>
          <div class="pt-2 flex flex-wrap justify-center gap-3">
            <button type="button" id="new-ticket-btn" class="px-4 py-2.5 og-btn og-btn-primary font-label text-xs font-semibold cursor-pointer">Send Another Inquiry</button>
            <a href="/book" class="px-4 py-2.5 og-btn og-btn-crimson font-label text-xs font-semibold">Book Live Video Slot →</a>
          </div>
        </div>
      `;
      document.getElementById("new-ticket-btn").addEventListener("click", () => {
        form.reset();
        form.classList.remove("hidden");
        successBox.classList.add("hidden");
      });
      showToast(`Ticket ${res.ticket_ref} assigned to ${hub_city} hub.`, "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });

  renderHubs();
})();
