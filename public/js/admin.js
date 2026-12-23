(function () {
  const { apiRequest, showToast, escapeHtml } = window.OpenGate;

  let state = {
    tab: "consultations",
    search: "",
    data: {
      consultations: [],
      assessments: [],
      applications: [],
      contact_inquiries: [],
      newsletter_subscribers: [],
      mail_log: [],
    },
    session: {},
  };

  const els = {
    loading: document.getElementById("admin-loading"),
    setup: document.getElementById("admin-setup"),
    login: document.getElementById("admin-login"),
    dashboard: document.getElementById("admin-dashboard"),
    headerActions: document.getElementById("admin-header-actions"),
    storageBadge: document.getElementById("admin-storage-badge"),
    settingsPanel: document.getElementById("admin-settings-panel"),
    tableWrap: document.getElementById("admin-table-wrap"),
    search: document.getElementById("admin-search"),
  };

  function showView(name) {
    ["loading", "setup", "login", "dashboard"].forEach((key) => {
      els[key].classList.toggle("hidden", key !== name);
    });
    els.headerActions.classList.toggle("hidden", name !== "dashboard");
  }

  function csvSafeCell(value) {
    let s = value == null ? "" : String(value);
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    return `"${s.replace(/"/g, '""')}"`;
  }

  function formatDate(iso) {
    if (!iso) return "--";
    return String(iso).replace("T", " ").replace("Z", " UTC");
  }

  async function loadSession() {
    try {
      const s = await apiRequest("/api/admin/session");
      state.session = s;
      if (s.setup_required) {
        showView("setup");
        return;
      }
      if (!s.authenticated) {
        showView("login");
        return;
      }
      populateSettings(s);
      showView("dashboard");
      await loadLeads();
    } catch (err) {
      showView("login");
      showToast(err.message || "Unable to verify admin session", "error");
    }
  }

  function populateSettings(s) {
    els.storageBadge.textContent = `STORAGE: ${(s.storage_mode || "json").toUpperCase()}`;
    document.getElementById("cfg-notify-email").value = s.notify_email || "info@opengateoverseas.it";
    document.getElementById("cfg-notify-enabled").checked = s.notify_enabled !== false;
    document.getElementById("cfg-smtp-enabled").checked = Boolean(s.smtp_enabled);
    document.getElementById("cfg-smtp-host").value = s.smtp_host || "smtp.ionos.it";
    document.getElementById("cfg-smtp-port").value = s.smtp_port || 465;
    document.getElementById("cfg-smtp-user").value = s.smtp_user || "info@opengateoverseas.it";
    document.getElementById("cfg-smtp-pass").placeholder = s.has_smtp_pass ? "Saved (leave blank to keep)" : "IONOS mailbox password";
  }

  async function loadLeads() {
    const res = await apiRequest("/api/admin/leads");
    state.data = {
      consultations: res.consultations || [],
      assessments: res.assessments || [],
      applications: res.applications || [],
      contact_inquiries: res.contact_inquiries || [],
      newsletter_subscribers: res.newsletter_subscribers || [],
      mail_log: res.mail_log || [],
    };
    if (res.storage_mode) {
      els.storageBadge.textContent = `STORAGE: ${String(res.storage_mode).toUpperCase()}`;
    }
    document.getElementById("kpi-consultations").textContent = state.data.consultations.length;
    document.getElementById("kpi-assessments").textContent = state.data.assessments.length;
    document.getElementById("kpi-applications").textContent = state.data.applications.length;
    document.getElementById("kpi-contact").textContent = state.data.contact_inquiries.length;
    document.getElementById("kpi-newsletter").textContent = state.data.newsletter_subscribers.length;
    renderTable();
  }

  function filteredRows() {
    const rows = state.data[state.tab] || [];
    const q = state.search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => JSON.stringify(row).toLowerCase().includes(q));
  }

  function renderTable() {
    const rows = filteredRows();
    if (!rows.length) {
      els.tableWrap.innerHTML = `<div class="p-10 text-center text-sm text-slate-500">No records found in this view yet.</div>`;
      return;
    }

    let cols = [];
    if (state.tab === "consultations") {
      cols = [
        { label: "Code", render: (r) => `<span class="font-mono text-xs font-bold text-[#0b1f3a]">${escapeHtml(r.confirmation_code)}</span>` },
        { label: "Student", render: (r) => `<div class="font-semibold text-slate-900">${escapeHtml(r.full_name)}</div><div class="text-xs text-slate-500">${escapeHtml(r.email)}</div>` },
        { label: "Phone & City", render: (r) => `<div class="font-mono text-xs">${escapeHtml((r.country_dial || "") + " " + (r.phone || ""))}</div><div class="text-xs text-slate-500">${escapeHtml(r.city || "--")}</div>` },
        { label: "Slot & Mode", render: (r) => `<div class="text-xs font-semibold text-[#c81e24]">${escapeHtml((r.preferred_date || "") + " • " + (r.preferred_time || ""))}</div><div class="text-xs text-slate-500">${escapeHtml(r.counseling_mode || "")}</div>` },
        { label: "Targets & Academics", render: (r) => `<div class="text-xs font-medium">${escapeHtml(r.countries || "")} (${escapeHtml(r.intake || "")})</div><div class="text-xs text-slate-500">${escapeHtml(r.target_degree || "")} • GPA: ${escapeHtml(r.gpa_raw || "")}</div>` },
        { label: "Advisor & .ICS", render: (r) => `<div class="text-xs">${escapeHtml(r.counselor_name || "")}</div><a href="/api/consultations/${encodeURIComponent(r.confirmation_code)}/ics" class="text-[11px] font-semibold text-[#c81e24] hover:underline">Download .ICS</a>` },
        { label: "Submitted", render: (r) => `<span class="font-mono text-[11px] text-slate-500">${escapeHtml(formatDate(r.created_at))}</span>` },
      ];
    } else if (state.tab === "assessments") {
      cols = [
        { label: "Ref", render: (r) => `<span class="font-mono text-xs font-bold text-[#0b1f3a]">${escapeHtml(r.reference_code)}</span>` },
        { label: "Student", render: (r) => `<div class="font-semibold text-slate-900">${escapeHtml(r.full_name)}</div><div class="text-xs text-slate-500">${escapeHtml(r.email)}</div>` },
        { label: "Target", render: (r) => `<div class="text-xs font-semibold">${escapeHtml(r.target_country)}</div><div class="text-xs text-slate-500">${escapeHtml(r.study_level)} (${escapeHtml(r.source_form)})</div>` },
        { label: "Credentials", render: (r) => `<div class="text-xs">GPA: ${escapeHtml(r.gpa_raw)} | ${escapeHtml(r.english_score)}</div><div class="text-xs text-slate-500">${escapeHtml(r.test_status)}</div>` },
        { label: "Score", render: (r) => `<span class="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-mono text-xs font-bold">${escapeHtml(r.eligibility_score)}/100</span>` },
        { label: "Submitted", render: (r) => `<span class="font-mono text-[11px] text-slate-500">${escapeHtml(formatDate(r.created_at))}</span>` },
      ];
    } else if (state.tab === "applications") {
      cols = [
        { label: "Ref", render: (r) => `<span class="font-mono text-xs font-bold text-[#0b1f3a]">${escapeHtml(r.application_ref)}</span>` },
        { label: "Applicant", render: (r) => `<div class="font-semibold text-slate-900">${escapeHtml(r.full_name)}</div><div class="text-xs text-slate-500">${escapeHtml(r.email)} | ${escapeHtml(r.phone || "--")}</div>` },
        { label: "Intake & GPA", render: (r) => `<div class="text-xs">${escapeHtml(r.intake || "--")}</div><div class="text-xs text-slate-500">GPA: ${escapeHtml(r.gpa_raw || "--")}</div>` },
        { label: "Programs", render: (r) => `<div class="text-xs max-w-sm whitespace-normal">${escapeHtml(r.program_names || r.program_ids || "--")}</div>` },
        { label: "Statement", render: (r) => `<div class="text-xs text-slate-600 max-w-xs whitespace-normal">${escapeHtml(r.statement_note || "--")}</div>` },
        { label: "Submitted", render: (r) => `<span class="font-mono text-[11px] text-slate-500">${escapeHtml(formatDate(r.created_at))}</span>` },
      ];
    } else if (state.tab === "contact_inquiries") {
      cols = [
        { label: "Ticket", render: (r) => `<span class="font-mono text-xs font-bold text-[#0b1f3a]">${escapeHtml(r.ticket_ref)}</span>` },
        { label: "Hub & Category", render: (r) => `<div class="text-xs font-semibold">${escapeHtml(r.hub_city)}</div><div class="text-xs text-slate-500">${escapeHtml(r.category)}</div>` },
        { label: "Contact", render: (r) => `<div class="font-semibold text-slate-900">${escapeHtml(r.full_name)}</div><div class="text-xs text-slate-500">${escapeHtml(r.email)} | ${escapeHtml(r.phone || "--")}</div>` },
        { label: "Message", render: (r) => `<div class="text-xs text-slate-700 max-w-md whitespace-normal">${escapeHtml(r.message)}</div>` },
        { label: "Submitted", render: (r) => `<span class="font-mono text-[11px] text-slate-500">${escapeHtml(formatDate(r.created_at))}</span>` },
      ];
    } else if (state.tab === "newsletter_subscribers") {
      cols = [
        { label: "Subscriber Email", render: (r) => `<span class="font-medium text-slate-900">${escapeHtml(r.email)}</span>` },
        { label: "Subscribed At", render: (r) => `<span class="font-mono text-xs text-slate-500">${escapeHtml(formatDate(r.subscribed_at))}</span>` },
      ];
    } else {
      cols = [
        { label: "Timestamp", render: (r) => `<span class="font-mono text-[11px] text-slate-500">${escapeHtml(formatDate(r.timestamp))}</span>` },
        { label: "Recipient", render: (r) => `<span class="text-xs font-medium">${escapeHtml(r.to)}</span>` },
        { label: "Subject", render: (r) => `<span class="text-xs text-slate-800">${escapeHtml(r.subject)}</span>` },
        { label: "Status", render: (r) => `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${r.status === "sent" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-[#c81e24]"}">${escapeHtml(r.status)} (${escapeHtml(r.transport)})</span>` },
        { label: "Detail", render: (r) => `<span class="text-xs text-slate-500">${escapeHtml(r.detail || "")}</span>` },
      ];
    }

    const headHtml = cols.map((c) => `<th class="px-4 py-3 text-left text-[11px] font-label font-bold uppercase tracking-wider text-slate-500 bg-slate-50 border-b border-slate-200 whitespace-nowrap">${escapeHtml(c.label)}</th>`).join("");
    const bodyHtml = rows
      .map(
        (r) =>
          `<tr class="border-b border-slate-100 hover:bg-slate-50/70 transition-colors">${cols
            .map((c) => `<td class="px-4 py-3.5 align-top">${c.render(r)}</td>`)
            .join("")}</tr>`
      )
      .join("");

    els.tableWrap.innerHTML = `<table class="w-full text-sm border-collapse"><thead><tr>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table>`;
  }

  document.getElementById("form-admin-setup").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("setup-email").value.trim();
    const pass = document.getElementById("setup-pass").value;
    const confirm = document.getElementById("setup-pass-confirm").value;
    if (pass !== confirm) {
      showToast("Passphrases do not match.", "error");
      return;
    }
    try {
      await apiRequest("/api/admin/setup", {
        method: "POST",
        body: JSON.stringify({ passphrase: pass, notify_email: email }),
      });
      showToast("Lead Desk passphrase saved and activated.", "success");
      await loadSession();
    } catch (err) {
      showToast(err.message || "Setup failed", "error");
    }
  });

  document.getElementById("form-admin-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const pass = document.getElementById("login-pass").value;
    try {
      await apiRequest("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ passphrase: pass }),
      });
      document.getElementById("login-pass").value = "";
      showToast("Signed in to Lead Desk.", "success");
      await loadSession();
    } catch (err) {
      showToast(err.message || "Sign-in failed", "error");
    }
  });

  document.getElementById("btn-logout").addEventListener("click", async () => {
    await apiRequest("/api/admin/logout", { method: "POST", body: "{}" });
    showToast("Signed out.", "info");
    await loadSession();
  });

  document.getElementById("btn-refresh-leads").addEventListener("click", async () => {
    await loadLeads();
    showToast("Leads refreshed.", "success");
  });

  document.getElementById("btn-toggle-settings").addEventListener("click", () => {
    els.settingsPanel.classList.toggle("hidden");
  });

  document.getElementById("btn-test-email").addEventListener("click", async () => {
    try {
      const res = await apiRequest("/api/admin/test-email", { method: "POST", body: "{}" });
      showToast(res.sent ? `Test email sent! (${res.detail})` : `Test email not sent: ${res.detail}`, res.sent ? "success" : "error");
      await loadLeads();
    } catch (err) {
      showToast(err.message || "Test email failed", "error");
    }
  });

  document.getElementById("form-admin-settings").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const payload = {
        notify_email: document.getElementById("cfg-notify-email").value.trim(),
        notify_enabled: document.getElementById("cfg-notify-enabled").checked,
        smtp_enabled: document.getElementById("cfg-smtp-enabled").checked,
        smtp_host: document.getElementById("cfg-smtp-host").value.trim(),
        smtp_port: parseInt(document.getElementById("cfg-smtp-port").value || "465", 10),
        smtp_user: document.getElementById("cfg-smtp-user").value.trim(),
        smtp_pass: document.getElementById("cfg-smtp-pass").value,
        new_passphrase: document.getElementById("cfg-new-pass").value,
      };
      await apiRequest("/api/admin/settings", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      document.getElementById("cfg-smtp-pass").value = "";
      document.getElementById("cfg-new-pass").value = "";
      showToast("Settings saved.", "success");
      await loadSession();
    } catch (err) {
      showToast(err.message || "Failed to save settings", "error");
    }
  });

  document.getElementById("admin-tabs").addEventListener("click", (e) => {
    const btn = e.target.closest(".admin-tab");
    if (!btn) return;
    state.tab = btn.dataset.tab;
    document.querySelectorAll(".admin-tab").forEach((b) => {
      const active = b.dataset.tab === state.tab;
      b.classList.toggle("bg-[#0b1f3a]", active);
      b.classList.toggle("text-white", active);
      b.classList.toggle("bg-slate-100", !active);
      b.classList.toggle("text-slate-700", !active);
    });
    renderTable();
  });

  els.search.addEventListener("input", () => {
    state.search = els.search.value;
    renderTable();
  });

  document.getElementById("btn-export-csv").addEventListener("click", () => {
    const rows = filteredRows();
    if (!rows.length) {
      showToast("Nothing to export in this tab.", "info");
      return;
    }
    const keys = Object.keys(rows[0]);
    const lines = [keys.map(csvSafeCell).join(",")];
    rows.forEach((r) => {
      lines.push(keys.map((k) => csvSafeCell(r[k])).join(","));
    });
    const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `opengate-${state.tab}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });

  loadSession();
})();
