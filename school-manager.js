(function () {
  "use strict";

  const state = {
    initialized: false,
    isAdminEnabled: false,
    isLoading: false,
    isSubmitting: false,
    activeTab: "table",
    schools: [],
    schoolsByName: new Map(),
    draftEdits: new Map(),
    searchQuery: "",
    filterMode: "all",
    previewItems: [],
    previewMode: "",
    bulkTextValue: "",
    onSchoolsUpdated: null,
    activeAbortController: null
  };

  const dom = {};

  function cacheDomReferences() {
    dom.section = document.getElementById("schoolManagerSection");
    dom.btnToggle = document.getElementById("toggleSchoolManagerPanel");
    dom.panel = document.getElementById("schoolManagerPanel");
    dom.statusBox = document.getElementById("schoolManagerStatusBox");
    dom.body = document.getElementById("schoolManagerBody");
  }

  function clearChildren(el) {
    if (!el) {
      return;
    }
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  function formatNumber(value) {
    const num = Number(value || 0);
    if (!Number.isFinite(num)) {
      return "0";
    }
    return new Intl.NumberFormat("ms-MY").format(num);
  }

  function normalizeSchoolName(rawValue) {
    return String(rawValue || "").trim().replace(/\s+/g, " ");
  }

  function renderFeedback(type, titleText, detailLines) {
    if (!dom.statusBox) {
      return;
    }
    clearChildren(dom.statusBox);
    if (!titleText) {
      dom.statusBox.classList.add("hidden");
      return;
    }

    const wrapper = document.createElement("div");
    let toneClass = "border-blue-200 bg-blue-50 text-blue-800";
    if (type === "error") {
      toneClass = "border-red-200 bg-red-50 text-red-800";
    } else if (type === "success") {
      toneClass = "border-emerald-200 bg-emerald-50 text-emerald-800";
    } else if (type === "warning") {
      toneClass = "border-amber-200 bg-amber-50 text-amber-800";
    }

    wrapper.className = "rounded-xl border p-3.5 text-xs sm:text-sm " + toneClass;
    wrapper.setAttribute("role", "status");

    const titleEl = document.createElement("p");
    titleEl.className = "font-semibold";
    titleEl.textContent = titleText;
    wrapper.appendChild(titleEl);

    if (Array.isArray(detailLines) && detailLines.length > 0) {
      const listEl = document.createElement("ul");
      listEl.className = "mt-1.5 list-disc space-y-0.5 pl-5 text-xs";
      for (let i = 0; i < detailLines.length; i += 1) {
        const li = document.createElement("li");
        li.textContent = String(detailLines[i]);
        listEl.appendChild(li);
      }
      wrapper.appendChild(listEl);
    }

    dom.statusBox.appendChild(wrapper);
    dom.statusBox.classList.remove("hidden");
  }

  function abortInFlightRequest() {
    if (state.activeAbortController) {
      state.activeAbortController.abort();
      state.activeAbortController = null;
    }
  }

  function resetAllState() {
    abortInFlightRequest();
    state.isLoading = false;
    state.isSubmitting = false;
    state.activeTab = "table";
    state.schools = [];
    state.schoolsByName = new Map();
    state.draftEdits = new Map();
    state.searchQuery = "";
    state.filterMode = "all";
    state.previewItems = [];
    state.previewMode = "";
    state.bulkTextValue = "";
    renderFeedback("", "", []);
    if (dom.body) {
      clearChildren(dom.body);
    }
  }

  async function verifyAdminSessionActive() {
    if (!state.isAdminEnabled) {
      return false;
    }
    const verifyFn = typeof window.verifySuperAdminServer === "function"
      ? window.verifySuperAdminServer
      : typeof window.getAuthenticatedAdmin === "function"
        ? window.getAuthenticatedAdmin
        : null;
    if (!verifyFn) {
      setAdminEnabled(false);
      return false;
    }
    try {
      const adminUser = await verifyFn();
      if (!adminUser) {
        setAdminEnabled(false);
        return false;
      }
      return true;
    } catch (_) {
      setAdminEnabled(false);
      return false;
    }
  }

  function setAdminEnabled(enabled) {
    state.isAdminEnabled = Boolean(enabled);
    if (!state.isAdminEnabled) {
      resetAllState();
      if (dom.panel) {
        dom.panel.classList.add("hidden");
      }
      if (dom.btnToggle) {
        dom.btnToggle.setAttribute("aria-expanded", "false");
        dom.btnToggle.textContent = "Buka Utiliti Sekolah";
      }
      return;
    }
    if (dom.panel && !dom.panel.classList.contains("hidden") && state.schools.length === 0) {
      loadSchoolsAudit(false);
    }
  }

  async function writeTextToClipboard(textValue) {
    if (!textValue) {
      return false;
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(textValue);
        return true;
      } catch (_) {}
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = textValue;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(ta);
      return Boolean(copied);
    } catch (_) {
      return false;
    }
  }

  function triggerCsvDownload(csvText, filename) {
    const blob = new Blob(["\uFEFF" + csvText], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    try {
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      window.setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 0);
    }
  }

  function escapeCsvCell(value) {
    const str = String(value === null || value === undefined ? "" : value);
    if (str.indexOf("\"") !== -1 || str.indexOf(",") !== -1 || str.indexOf("\n") !== -1 || str.indexOf("\r") !== -1) {
      return "\"" + str.replace(/"/g, "\"\"") + "\"";
    }
    return str;
  }

  function exportSchoolsCsv() {
    if (!state.isAdminEnabled || state.schools.length === 0) {
      return;
    }
    const lines = [
      "nama_sekolah,jumlah_pengguna,jumlah_guru,jumlah_pelajar,sudah_maklum,belum_maklum"
    ];
    for (let i = 0; i < state.schools.length; i += 1) {
      const s = state.schools[i];
      lines.push([
        escapeCsvCell(s.nama_sekolah),
        String(Number(s.jumlah_pengguna || 0)),
        String(Number(s.jumlah_guru || 0)),
        String(Number(s.jumlah_pelajar || 0)),
        String(Number(s.sudah_maklum || 0)),
        String(Number(s.belum_maklum || 0))
      ].join(","));
    }
    const stamp = new Date().toISOString().slice(0, 10);
    triggerCsvDownload(lines.join("\r\n"), "senarai-sekolah-meldotmy-" + stamp + ".csv");
    renderFeedback(
      "success",
      "Fail CSV senarai sekolah berjaya dimuat turun (" + formatNumber(state.schools.length) + " sekolah).",
      []
    );
  }

  async function copySchoolsList() {
    if (!state.isAdminEnabled || state.schools.length === 0) {
      return;
    }
    const names = [];
    for (let i = 0; i < state.schools.length; i += 1) {
      names.push(state.schools[i].nama_sekolah);
    }
    const copied = await writeTextToClipboard(names.join("\n"));
    if (copied) {
      renderFeedback(
        "success",
        "Senarai penuh " + formatNumber(names.length) + " nama sekolah telah disalin ke papan keratan.",
        []
      );
    } else {
      renderFeedback(
        "warning",
        "Tidak dapat menyalin secara automatik. Gunakan butang Muat Turun CSV Sekolah.",
        []
      );
    }
  }

  function getEditedValueForSchool(originalName) {
    if (state.draftEdits.has(originalName)) {
      return state.draftEdits.get(originalName);
    }
    return originalName;
  }

  function getPendingTableMappings() {
    const items = [];
    state.draftEdits.forEach(function (rawTarget, oldName) {
      const normalizedNew = normalizeSchoolName(rawTarget);
      if (normalizedNew && normalizedNew !== oldName && state.schoolsByName.has(oldName)) {
        const sourceObj = state.schoolsByName.get(oldName);
        const targetExists = state.schoolsByName.has(normalizedNew);
        items.push({
          nama_lama: oldName,
          nama_baharu: normalizedNew,
          action_type: targetExists ? "GABUNG" : "TUKAR_NAMA",
          affected_users: Number(sourceObj ? sourceObj.jumlah_pengguna : 0)
        });
      }
    });
    items.sort(function (a, b) {
      return a.nama_lama.localeCompare(b.nama_lama, "ms");
    });
    return items;
  }

  function getOrphanSchools() {
    const orphans = [];
    for (let i = 0; i < state.schools.length; i += 1) {
      const s = state.schools[i];
      if (Number(s.jumlah_pengguna || 0) === 0) {
        orphans.push(s);
      }
    }
    return orphans;
  }

  function getFilteredSchools() {
    const query = String(state.searchQuery || "").trim().toUpperCase();
    const filtered = [];
    for (let i = 0; i < state.schools.length; i += 1) {
      const s = state.schools[i];
      const totalUsers = Number(s.jumlah_pengguna || 0);
      const editedVal = getEditedValueForSchool(s.nama_sekolah);
      const isModified = normalizeSchoolName(editedVal) !== s.nama_sekolah;

      if (state.filterMode === "with_users" && totalUsers === 0) {
        continue;
      }
      if (state.filterMode === "orphan" && totalUsers > 0) {
        continue;
      }
      if (state.filterMode === "modified" && !isModified) {
        continue;
      }

      if (query) {
        const origUpper = s.nama_sekolah.toUpperCase();
        const editUpper = String(editedVal || "").toUpperCase();
        if (origUpper.indexOf(query) === -1 && editUpper.indexOf(query) === -1) {
          continue;
        }
      }
      filtered.push(s);
    }
    return filtered;
  }

  function parseCsvLineCells(lineText) {
    const cells = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < lineText.length; i += 1) {
      const ch = lineText[i];
      if (inQuotes) {
        if (ch === "\"") {
          if (i + 1 < lineText.length && lineText[i + 1] === "\"") {
            current += "\"";
            i += 1;
          } else {
            inQuotes = false;
          }
        } else {
          current += ch;
        }
      } else if (ch === "\"") {
        inQuotes = true;
      } else if (ch === ",") {
        cells.push(current);
        current = "";
      } else {
        current += ch;
      }
    }
    if (inQuotes) {
      throw new Error("Tanda petikan tidak ditutup pada baris pemetaan CSV.");
    }
    cells.push(current);
    return cells;
  }

  function parseBulkMappingsText(rawText) {
    const text = String(rawText || "").replace(/^\uFEFF/, "");
    const rawLines = text.split(/\r?\n/);
    const errors = [];
    const seenOld = new Set();
    const parsedItems = [];

    for (let i = 0; i < rawLines.length; i += 1) {
      const lineNo = i + 1;
      const trimmedLine = rawLines[i].trim();
      if (!trimmedLine) {
        continue;
      }

      let cells;
      try {
        cells = parseCsvLineCells(rawLines[i]);
      } catch (err) {
        errors.push("Baris " + lineNo + ": " + err.message);
        continue;
      }

      if (cells.length < 2) {
        errors.push("Baris " + lineNo + ": Mesti mengandungi 2 lajur dipisahkan koma (nama_lama,nama_baharu).");
        continue;
      }

      const oldName = normalizeSchoolName(cells[0]);
      const newName = normalizeSchoolName(cells[1]);

      if (
        lineNo === 1 &&
        oldName.toLowerCase() === "nama_lama" &&
        newName.toLowerCase() === "nama_baharu"
      ) {
        continue;
      }

      if (!oldName || !newName) {
        errors.push("Baris " + lineNo + ": nama_lama atau nama_baharu tidak boleh kosong.");
        continue;
      }

      if (oldName === newName) {
        errors.push("Baris " + lineNo + ": nama_baharu sama dengan nama_lama (" + oldName + ").");
        continue;
      }

      if (seenOld.has(oldName)) {
        errors.push("Baris " + lineNo + ": Pendua nama_lama dikesan (" + oldName + ").");
        continue;
      }
      seenOld.add(oldName);

      if (!state.schoolsByName.has(oldName)) {
        errors.push("Baris " + lineNo + ": Sekolah asal '" + oldName + "' tiada dalam pangkalan data.");
        continue;
      }

      const sourceObj = state.schoolsByName.get(oldName);
      const targetExists = state.schoolsByName.has(newName);
      parsedItems.push({
        nama_lama: oldName,
        nama_baharu: newName,
        action_type: targetExists ? "GABUNG" : "TUKAR_NAMA",
        affected_users: Number(sourceObj ? sourceObj.jumlah_pengguna : 0)
      });
    }

    if (errors.length > 0) {
      throw new Error(errors.slice(0, 8).join(" | "));
    }

    if (parsedItems.length === 0) {
      throw new Error("Tiada pasangan pemetaan nama_lama,nama_baharu yang sah ditemui.");
    }

    return parsedItems;
  }

  async function notifyExternalRefresh() {
    const cache = window.IDBCache || window.cacheService;
    if (cache && typeof cache.invalidateStore === "function") {
      await cache.invalidateStore("meldotmy_sekolah");
      await cache.invalidateStore("meldotmy_stats");
    }
    if (typeof state.onSchoolsUpdated === "function") {
      await state.onSchoolsUpdated();
    }
  }

  async function executeBulkRenameRpc(mappingsList) {
    if (state.isSubmitting) {
      return;
    }
    const allowed = await verifyAdminSessionActive();
    if (!allowed) {
      return;
    }

    if (!Array.isArray(mappingsList) || mappingsList.length === 0) {
      renderFeedback("warning", "Tiada perubahan nama sekolah untuk dilaksanakan.", []);
      return;
    }

    const payloadMappings = [];
    for (let i = 0; i < mappingsList.length; i += 1) {
      payloadMappings.push({
        nama_lama: mappingsList[i].nama_lama,
        nama_baharu: mappingsList[i].nama_baharu
      });
    }

    state.isSubmitting = true;
    renderWorkspace();
    renderFeedback("info", "Melaksanakan kemaskini pukal nama sekolah secara transaksi atomik...", []);

    try {
      await window.ENV_READY;
      const supabase = await window.getSupabaseClient();
      const response = await supabase.rpc("meldotmy_admin_kemaskini_pukal_sekolah", {
        p_mappings: payloadMappings
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      const resData = response.data && typeof response.data === "object" ? response.data : {};
      state.draftEdits.clear();
      state.previewItems = [];
      state.previewMode = "";
      state.bulkTextValue = "";

      await notifyExternalRefresh();
      await loadSchoolsAudit(true);

      renderFeedback(
        "success",
        "Kemaskini pukal nama sekolah berjaya dilaksanakan.",
        [
          "Sekolah dinamakan semula: " + formatNumber(resData.renamed_count || 0),
          "Sekolah pendua digabungkan: " + formatNumber(resData.merged_count || 0),
          "Jumlah akaun pengguna diselaraskan: " + formatNumber(resData.affected_users || 0)
        ]
      );
    } catch (err) {
      renderFeedback(
        "error",
        "Kemaskini pukal nama sekolah gagal.",
        [err && err.message ? err.message : "Ralat pangkalan data."]
      );
    } finally {
      state.isSubmitting = false;
      renderWorkspace();
    }
  }

  async function executeDeleteOrphanSchoolsRpc(schoolNamesList) {
    if (state.isSubmitting) {
      return;
    }
    const allowed = await verifyAdminSessionActive();
    if (!allowed) {
      return;
    }

    if (!Array.isArray(schoolNamesList) || schoolNamesList.length === 0) {
      renderFeedback("warning", "Tiada sekolah kosong (0 pengguna) dipilih untuk dipadam.", []);
      return;
    }

    state.isSubmitting = true;
    renderWorkspace();
    renderFeedback("info", "Memadam rekod sekolah kosong (0 pengguna)...", []);

    try {
      await window.ENV_READY;
      const supabase = await window.getSupabaseClient();
      const response = await supabase.rpc("meldotmy_admin_padam_sekolah_kosong", {
        p_nama_sekolah_list: schoolNamesList
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      const resData = response.data && typeof response.data === "object" ? response.data : {};
      for (let i = 0; i < schoolNamesList.length; i += 1) {
        state.draftEdits.delete(schoolNamesList[i]);
      }
      state.previewItems = [];
      state.previewMode = "";

      await notifyExternalRefresh();
      await loadSchoolsAudit(true);

      renderFeedback(
        "success",
        "Pemadaman sekolah tanpa pengguna (0 akaun) selesai.",
        ["Jumlah rekod sekolah dipadam: " + formatNumber(resData.deleted_count || 0)]
      );
    } catch (err) {
      renderFeedback(
        "error",
        "Gagal memadam sekolah kosong.",
        [err && err.message ? err.message : "Ralat pangkalan data."]
      );
    } finally {
      state.isSubmitting = false;
      renderWorkspace();
    }
  }

  function renderLoadingState() {
    if (!dom.body) {
      return;
    }
    clearChildren(dom.body);
    const box = document.createElement("div");
    box.className = "flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-10 text-center";

    const spinner = document.createElement("div");
    spinner.className = "h-7 w-7 animate-spin rounded-full border-2 border-blue-600 border-t-transparent";
    box.appendChild(spinner);

    const text = document.createElement("p");
    text.className = "mt-3 text-xs font-medium text-slate-600 sm:text-sm";
    text.textContent = "Memuatkan senarai lengkap sekolah dan statistik pengguna...";
    box.appendChild(text);

    dom.body.appendChild(box);
  }

  function renderPreviewPanel(container) {
    if (!state.previewMode || !Array.isArray(state.previewItems) || state.previewItems.length === 0) {
      return;
    }

    const panel = document.createElement("div");
    panel.className = "rounded-xl border border-amber-300 bg-amber-50/70 p-4 space-y-3";

    const headerRow = document.createElement("div");
    headerRow.className = "flex flex-wrap items-center justify-between gap-2";

    const titleWrap = document.createElement("div");
    const heading = document.createElement("h3");
    heading.className = "text-xs font-bold text-amber-950 sm:text-sm";
    heading.textContent = state.previewMode === "delete_orphans"
      ? "Pratonton Pengesahan Pemadaman Sekolah Kosong (" + formatNumber(state.previewItems.length) + " Sekolah)"
      : "Pratonton Impak Kemaskini Pukal (" + formatNumber(state.previewItems.length) + " Sekolah)";
    titleWrap.appendChild(heading);

    const sub = document.createElement("p");
    sub.className = "mt-0.5 text-xs text-amber-900";
    if (state.previewMode === "delete_orphans") {
      sub.textContent = "Hanya sekolah yang disahkan mempunyai 0 akaun pengguna akan dipadam daripada senarai rasmi.";
    } else {
      let totalUsersAffected = 0;
      let mergeCount = 0;
      for (let i = 0; i < state.previewItems.length; i += 1) {
        totalUsersAffected += Number(state.previewItems[i].affected_users || 0);
        if (state.previewItems[i].action_type === "GABUNG") {
          mergeCount += 1;
        }
      }
      sub.textContent = "Jumlah akaun pengguna terkesan: " + formatNumber(totalUsersAffected) +
        (mergeCount > 0 ? " (Termasuk " + formatNumber(mergeCount) + " penggabungan ke nama sekolah sedia ada)" : "");
    }
    titleWrap.appendChild(sub);
    headerRow.appendChild(titleWrap);

    const btnClosePreview = document.createElement("button");
    btnClosePreview.type = "button";
    btnClosePreview.disabled = state.isSubmitting;
    btnClosePreview.className = "min-h-[36px] rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100";
    btnClosePreview.textContent = "Tutup Pratonton";
    btnClosePreview.addEventListener("click", function () {
      state.previewItems = [];
      state.previewMode = "";
      renderWorkspace();
    });
    headerRow.appendChild(btnClosePreview);
    panel.appendChild(headerRow);

    const tableWrap = document.createElement("div");
    tableWrap.className = "max-h-64 overflow-auto rounded-lg border border-amber-200 bg-white";

    const table = document.createElement("table");
    table.className = "min-w-full divide-y divide-slate-200 text-left text-xs";

    const thead = document.createElement("thead");
    thead.className = "bg-slate-50 text-slate-600";
    const hRow = document.createElement("tr");
    const colTitles = state.previewMode === "delete_orphans"
      ? ["Bil.", "Nama Sekolah Akan Dipadam", "Jumlah Pengguna"]
      : ["Bil.", "Nama Sekolah Asal", "Nama Sekolah Baharu", "Operasi", "Akaun Terkesan"];

    for (let c = 0; c < colTitles.length; c += 1) {
      const th = document.createElement("th");
      th.className = "px-3 py-2 font-semibold";
      th.textContent = colTitles[c];
      hRow.appendChild(th);
    }
    thead.appendChild(hRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    tbody.className = "divide-y divide-slate-100";
    for (let i = 0; i < state.previewItems.length; i += 1) {
      const item = state.previewItems[i];
      const tr = document.createElement("tr");

      const tdIdx = document.createElement("td");
      tdIdx.className = "px-3 py-2 font-mono text-slate-500";
      tdIdx.textContent = String(i + 1);
      tr.appendChild(tdIdx);

      const tdOld = document.createElement("td");
      tdOld.className = "px-3 py-2 font-medium text-slate-800";
      tdOld.textContent = item.nama_lama;
      tr.appendChild(tdOld);

      if (state.previewMode === "delete_orphans") {
        const tdZero = document.createElement("td");
        tdZero.className = "px-3 py-2 font-mono text-slate-600";
        tdZero.textContent = "0";
        tr.appendChild(tdZero);
      } else {
        const tdNew = document.createElement("td");
        tdNew.className = "px-3 py-2 font-semibold text-blue-800";
        tdNew.textContent = item.nama_baharu;
        tr.appendChild(tdNew);

        const tdOp = document.createElement("td");
        tdOp.className = "px-3 py-2";
        const opBadge = document.createElement("span");
        opBadge.className = item.action_type === "GABUNG"
          ? "inline-flex items-center rounded-md bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-700"
          : "inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700";
        opBadge.textContent = item.action_type === "GABUNG" ? "GABUNG KE SEDIA ADA" : "TUKAR NAMA";
        tdOp.appendChild(opBadge);
        tr.appendChild(tdOp);

        const tdUsers = document.createElement("td");
        tdUsers.className = "px-3 py-2 font-mono font-semibold text-slate-700";
        tdUsers.textContent = formatNumber(item.affected_users);
        tr.appendChild(tdUsers);
      }

      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    tableWrap.appendChild(table);
    panel.appendChild(tableWrap);

    const actionRow = document.createElement("div");
    actionRow.className = "flex flex-wrap items-center justify-end gap-2 pt-1";

    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.disabled = state.isSubmitting;
    confirmBtn.className = state.previewMode === "delete_orphans"
      ? "min-h-[44px] rounded-xl bg-red-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-red-700"
      : "min-h-[44px] rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700";
    confirmBtn.textContent = state.isSubmitting
      ? "Sedang Memproses..."
      : state.previewMode === "delete_orphans"
        ? "Sahkan & Padam Sekolah Kosong"
        : "Sahkan & Laksanakan Kemaskini Pukal";

    confirmBtn.addEventListener("click", function () {
      if (state.previewMode === "delete_orphans") {
        const namesToDelete = [];
        for (let i = 0; i < state.previewItems.length; i += 1) {
          namesToDelete.push(state.previewItems[i].nama_lama);
        }
        executeDeleteOrphanSchoolsRpc(namesToDelete);
      } else {
        executeBulkRenameRpc(state.previewItems);
      }
    });

    actionRow.appendChild(confirmBtn);
    panel.appendChild(actionRow);
    container.appendChild(panel);
  }

  function renderTableTab(container) {
    const pendingMappings = getPendingTableMappings();

    const datalist = document.createElement("datalist");
    datalist.id = "schoolManagerExistingList";
    for (let i = 0; i < state.schools.length; i += 1) {
      const opt = document.createElement("option");
      opt.value = state.schools[i].nama_sekolah;
      datalist.appendChild(opt);
    }
    container.appendChild(datalist);

    const controlsRow = document.createElement("div");
    controlsRow.className = "flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between";

    const searchWrap = document.createElement("div");
    searchWrap.className = "min-w-0 flex-1";
    const searchInput = document.createElement("input");
    searchInput.type = "search";
    searchInput.value = state.searchQuery;
    searchInput.placeholder = "Cari nama sekolah untuk semak atau sunting...";
    searchInput.className = "min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20";
    searchInput.addEventListener("input", function () {
      state.searchQuery = searchInput.value || "";
      renderTableListSection();
      updateTableActionBar();
    });
    searchWrap.appendChild(searchInput);
    controlsRow.appendChild(searchWrap);

    const filterWrap = document.createElement("div");
    filterWrap.className = "flex flex-wrap items-center gap-2";

    const filterSelect = document.createElement("select");
    filterSelect.setAttribute("data-role", "school-filter-select");
    filterSelect.className = "min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none sm:text-sm";
    const filterOptions = [
      { value: "all", label: "Semua Sekolah (" + formatNumber(state.schools.length) + ")" },
      { value: "with_users", label: "Mempunyai Pengguna (> 0)" },
      { value: "orphan", label: "Sekolah Kosong (0 Pengguna)" },
      { value: "modified", label: "Draf Diubahsuai (" + formatNumber(pendingMappings.length) + ")" }
    ];
    for (let f = 0; f < filterOptions.length; f += 1) {
      const opt = document.createElement("option");
      opt.value = filterOptions[f].value;
      opt.textContent = filterOptions[f].label;
      if (state.filterMode === filterOptions[f].value) {
        opt.selected = true;
      }
      filterSelect.appendChild(opt);
    }
    filterSelect.addEventListener("change", function () {
      state.filterMode = filterSelect.value;
      renderTableListSection();
      updateTableActionBar();
    });
    filterWrap.appendChild(filterSelect);
    controlsRow.appendChild(filterWrap);
    container.appendChild(controlsRow);

    const listContainer = document.createElement("div");
    listContainer.id = "schoolManagerTableListWrap";
    container.appendChild(listContainer);

    const footerBar = document.createElement("div");
    footerBar.id = "schoolManagerTableFooterBar";
    footerBar.className = "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5";
    container.appendChild(footerBar);

    renderTableListSection();
    updateTableActionBar();
  }

  function renderTableListSection() {
    const listContainer = document.getElementById("schoolManagerTableListWrap");
    if (!listContainer) {
      return;
    }
    clearChildren(listContainer);

    const filteredRows = getFilteredSchools();

    if (filteredRows.length === 0) {
      const emptyBox = document.createElement("div");
      emptyBox.className = "rounded-xl border border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs font-medium text-slate-600 sm:text-sm";
      emptyBox.textContent = "Tiada rekod sekolah sepadan dengan tapisan atau carian semasa.";
      listContainer.appendChild(emptyBox);
    } else {
      const tableWrap = document.createElement("div");
      tableWrap.className = "max-h-[460px] overflow-auto rounded-xl border border-slate-200";

      const table = document.createElement("table");
      table.className = "min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm";

      const thead = document.createElement("thead");
      thead.className = "sticky top-0 z-10 bg-slate-50 text-slate-600";
      const hRow = document.createElement("tr");
      const headers = [
        { text: "Bil.", cls: "w-12 px-3 py-3 font-semibold" },
        { text: "Nama Sekolah Semasa", cls: "min-w-[210px] px-3 py-3 font-semibold" },
        { text: "Statistik Pengguna", cls: "whitespace-nowrap px-3 py-3 font-semibold" },
        { text: "Nama Sekolah Baharu (Sunting / Pilih untuk Gabung)", cls: "min-w-[260px] px-3 py-3 font-semibold" },
        { text: "Status / Tindakan", cls: "whitespace-nowrap px-3 py-3 text-right font-semibold" }
      ];
      for (let h = 0; h < headers.length; h += 1) {
        const th = document.createElement("th");
        th.scope = "col";
        th.className = headers[h].cls;
        th.textContent = headers[h].text;
        hRow.appendChild(th);
      }
      thead.appendChild(hRow);
      table.appendChild(thead);

      const tbody = document.createElement("tbody");
      tbody.className = "divide-y divide-slate-100 bg-white";
      const frag = document.createDocumentFragment();

      for (let i = 0; i < filteredRows.length; i += 1) {
        const item = filteredRows[i];
        const origName = item.nama_sekolah;
        const totalUsers = Number(item.jumlah_pengguna || 0);
        const currentDraft = getEditedValueForSchool(origName);
        const normalizedDraft = normalizeSchoolName(currentDraft);
        const isChanged = normalizedDraft !== "" && normalizedDraft !== origName;
        const isMerge = isChanged && state.schoolsByName.has(normalizedDraft);

        const tr = document.createElement("tr");
        tr.className = isChanged ? "bg-blue-50/40" : "hover:bg-slate-50/80";

        const tdIdx = document.createElement("td");
        tdIdx.className = "whitespace-nowrap px-3 py-2.5 font-mono text-slate-500";
        tdIdx.textContent = String(i + 1);
        tr.appendChild(tdIdx);

        const tdOrig = document.createElement("td");
        tdOrig.className = "px-3 py-2.5";
        const origText = document.createElement("p");
        origText.className = "font-semibold text-slate-900";
        origText.textContent = origName;
        tdOrig.appendChild(origText);
        if (totalUsers === 0) {
          const orphanPill = document.createElement("span");
          orphanPill.className = "mt-1 inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700";
          orphanPill.textContent = "Tiada Pengguna (0 Akaun)";
          tdOrig.appendChild(orphanPill);
        }
        tr.appendChild(tdOrig);

        const tdStats = document.createElement("td");
        tdStats.className = "whitespace-nowrap px-3 py-2.5 text-xs";
        const totalLine = document.createElement("p");
        totalLine.className = "font-mono font-bold text-slate-800";
        totalLine.textContent = formatNumber(totalUsers) + " Pengguna";
        tdStats.appendChild(totalLine);

        const roleLine = document.createElement("p");
        roleLine.className = "text-[11px] text-slate-500";
        roleLine.textContent = "G: " + formatNumber(item.jumlah_guru) + " | P: " + formatNumber(item.jumlah_pelajar) +
          " | Maklum: " + formatNumber(item.sudah_maklum);
        tdStats.appendChild(roleLine);
        tr.appendChild(tdStats);

        const tdEdit = document.createElement("td");
        tdEdit.className = "px-3 py-2.5";
        const editInput = document.createElement("input");
        editInput.type = "text";
        editInput.setAttribute("list", "schoolManagerExistingList");
        editInput.disabled = state.isSubmitting;
        editInput.value = currentDraft;
        editInput.className = isChanged
          ? "min-h-[40px] w-full rounded-lg border border-blue-400 bg-white px-3 py-1.5 text-xs font-semibold text-blue-900 focus:border-blue-600 focus:outline-none sm:text-sm"
          : "min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none sm:text-sm";

        const tdAction = document.createElement("td");
        tdAction.className = "whitespace-nowrap px-3 py-2.5 text-right";

        function refreshRowBadge() {
          clearChildren(tdAction);
          const valNow = normalizeSchoolName(editInput.value);
          const changedNow = valNow !== "" && valNow !== origName;
          const mergeNow = changedNow && state.schoolsByName.has(valNow);

          if (changedNow) {
            const badge = document.createElement("span");
            badge.className = mergeNow
              ? "inline-flex items-center rounded-md bg-purple-100 px-2 py-1 text-[11px] font-semibold text-purple-800"
              : "inline-flex items-center rounded-md bg-blue-100 px-2 py-1 text-[11px] font-semibold text-blue-800";
            badge.textContent = mergeNow ? "Gabung" : "Tukar Nama";
            tdAction.appendChild(badge);

            const revertBtn = document.createElement("button");
            revertBtn.type = "button";
            revertBtn.disabled = state.isSubmitting;
            revertBtn.className = "ml-1.5 min-h-[34px] rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100";
            revertBtn.textContent = "Batal";
            revertBtn.addEventListener("click", function () {
              state.draftEdits.delete(origName);
              renderTableListSection();
              updateTableActionBar();
            });
            tdAction.appendChild(revertBtn);
          } else if (totalUsers === 0) {
            const delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.disabled = state.isSubmitting;
            delBtn.className = "min-h-[36px] rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100";
            delBtn.textContent = "Padam Kosong";
            delBtn.addEventListener("click", function () {
              state.previewMode = "delete_orphans";
              state.previewItems = [{ nama_lama: origName, nama_baharu: "", action_type: "PADAM", affected_users: 0 }];
              renderWorkspace();
            });
            tdAction.appendChild(delBtn);
          } else {
            const okSpan = document.createElement("span");
            okSpan.className = "text-xs text-slate-400";
            okSpan.textContent = "Kekal";
            tdAction.appendChild(okSpan);
          }
        }

        editInput.addEventListener("input", function () {
          const upper = String(editInput.value || "").toUpperCase();
          if (editInput.value !== upper) {
            const pos = editInput.selectionStart;
            editInput.value = upper;
            if (typeof pos === "number" && typeof editInput.setSelectionRange === "function") {
              editInput.setSelectionRange(pos, pos);
            }
          }
          const norm = normalizeSchoolName(editInput.value);
          if (!norm || norm === origName) {
            state.draftEdits.delete(origName);
            tr.className = "hover:bg-slate-50/80";
          } else {
            state.draftEdits.set(origName, editInput.value);
            tr.className = "bg-blue-50/40";
          }
          refreshRowBadge();
          updateTableActionBar();
        });

        refreshRowBadge();
        tdEdit.appendChild(editInput);
        tr.appendChild(tdEdit);
        tr.appendChild(tdAction);
        frag.appendChild(tr);
      }

      tbody.appendChild(frag);
      table.appendChild(tbody);
      tableWrap.appendChild(table);
      listContainer.appendChild(tableWrap);
    }
  }

  function updateTableActionBar() {
    const footerBar = document.getElementById("schoolManagerTableFooterBar");
    if (!footerBar) {
      return;
    }
    clearChildren(footerBar);

    const pending = getPendingTableMappings();

    const filterSelect = dom.body
      ? dom.body.querySelector('select[data-role="school-filter-select"]')
      : null;
    if (filterSelect) {
      const modifiedOpt = filterSelect.querySelector('option[value="modified"]');
      if (modifiedOpt) {
        modifiedOpt.textContent = "Draf Diubahsuai (" + formatNumber(pending.length) + ")";
      }
    }

    const infoText = document.createElement("p");
    infoText.className = "text-xs font-medium text-slate-700";
    infoText.textContent = pending.length > 0
      ? formatNumber(pending.length) + " nama sekolah telah diubah suai dalam draf semasa."
      : "Sunting nama sekolah pada lajur kanan untuk menukar nama atau menggabungkan rekod pendua.";
    footerBar.appendChild(infoText);

    const btnGroup = document.createElement("div");
    btnGroup.className = "flex flex-wrap items-center gap-2";

    if (pending.length > 0) {
      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.disabled = state.isSubmitting;
      resetBtn.className = "min-h-[40px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100";
      resetBtn.textContent = "Set Semula Draf";
      resetBtn.addEventListener("click", function () {
        state.draftEdits.clear();
        state.previewItems = [];
        state.previewMode = "";
        renderWorkspace();
      });
      btnGroup.appendChild(resetBtn);
    }

    const previewBtn = document.createElement("button");
    previewBtn.type = "button";
    previewBtn.disabled = state.isSubmitting || pending.length === 0;
    previewBtn.className = "min-h-[40px] rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700";
    previewBtn.textContent = "Semak Pratonton (" + formatNumber(pending.length) + " Perubahan)";
    previewBtn.addEventListener("click", function () {
      const latestPending = getPendingTableMappings();
      if (latestPending.length === 0) {
        return;
      }
      state.previewMode = "bulk_rename";
      state.previewItems = latestPending;
      renderWorkspace();
    });
    btnGroup.appendChild(previewBtn);

    footerBar.appendChild(btnGroup);
  }

  function renderBulkMappingTab(container) {
    const card = document.createElement("div");
    card.className = "space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4";

    const desc = document.createElement("p");
    desc.className = "text-xs leading-relaxed text-slate-700";
    desc.textContent = "Masukkan pasangan pemetaan dua lajur dipisahkan koma (nama_lama,nama_baharu) satu baris bagi setiap sekolah, atau muat naik fail .csv pemetaan. Jika nama_baharu sudah wujud dalam pangkalan data, semua pengguna sekolah lama akan digabungkan ke sekolah sedia ada tersebut.";
    card.appendChild(desc);

    const fileRow = document.createElement("div");
    fileRow.className = "flex flex-col gap-2 sm:flex-row sm:items-center";

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".csv,text/csv";
    fileInput.disabled = state.isSubmitting;
    fileInput.className = "block min-h-[44px] w-full flex-1 rounded-xl border border-slate-300 bg-white p-1.5 text-xs text-slate-700";
    fileInput.addEventListener("change", async function () {
      const file = fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
      if (!file) {
        return;
      }
      try {
        const text = await file.text();
        state.bulkTextValue = text;
        renderWorkspace();
        renderFeedback("info", "Fail pemetaan CSV berjaya dimuatkan ke ruang suntingan. Klik 'Sahkan & Pratonton Pemetaan'.", []);
      } catch (_) {
        renderFeedback("error", "Gagal membaca fail CSV pemetaan.", []);
      }
    });
    fileRow.appendChild(fileInput);
    card.appendChild(fileRow);

    const textarea = document.createElement("textarea");
    textarea.rows = 7;
    textarea.disabled = state.isSubmitting;
    textarea.value = state.bulkTextValue;
    textarea.placeholder = "nama_lama,nama_baharu\nSK CONTOH LAMA,SK CONTOH BAHARU\nSMK EJAAN SALAH,SMK EJAAN RASMI";
    textarea.className = "w-full rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20";
    textarea.addEventListener("input", function () {
      state.bulkTextValue = textarea.value;
    });
    card.appendChild(textarea);

    const btnRow = document.createElement("div");
    btnRow.className = "flex flex-wrap items-center justify-end gap-2";

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.disabled = state.isSubmitting;
    clearBtn.className = "min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100";
    clearBtn.textContent = "Kosongkan Teks";
    clearBtn.addEventListener("click", function () {
      state.bulkTextValue = "";
      state.previewItems = [];
      state.previewMode = "";
      renderWorkspace();
    });
    btnRow.appendChild(clearBtn);

    const validateBtn = document.createElement("button");
    validateBtn.type = "button";
    validateBtn.disabled = state.isSubmitting;
    validateBtn.className = "min-h-[44px] rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700";
    validateBtn.textContent = "Sahkan & Pratonton Pemetaan";
    validateBtn.addEventListener("click", function () {
      try {
        const parsed = parseBulkMappingsText(state.bulkTextValue);
        state.previewMode = "bulk_rename";
        state.previewItems = parsed;
        renderFeedback("", "", []);
        renderWorkspace();
      } catch (err) {
        state.previewItems = [];
        state.previewMode = "";
        renderWorkspace();
        renderFeedback("error", "Pengesahan pemetaan pukal gagal.", [err && err.message ? err.message : "Format tidak sah."]);
      }
    });
    btnRow.appendChild(validateBtn);

    card.appendChild(btnRow);
    container.appendChild(card);
  }

  function renderWorkspace() {
    if (!dom.body || !state.isAdminEnabled) {
      return;
    }
    clearChildren(dom.body);

    const orphans = getOrphanSchools();
    const activeCount = state.schools.length - orphans.length;

    const topBar = document.createElement("div");
    topBar.className = "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5";

    const badgesWrap = document.createElement("div");
    badgesWrap.className = "flex flex-wrap items-center gap-2 text-xs";

    const totalBadge = document.createElement("span");
    totalBadge.className = "inline-flex items-center rounded-full bg-slate-200/80 px-3 py-1 font-semibold text-slate-800";
    totalBadge.textContent = "Jumlah: " + formatNumber(state.schools.length) + " Sekolah";
    badgesWrap.appendChild(totalBadge);

    const activeBadge = document.createElement("span");
    activeBadge.className = "inline-flex items-center rounded-full bg-emerald-100 px-3 py-1 font-semibold text-emerald-800";
    activeBadge.textContent = "Aktif: " + formatNumber(activeCount);
    badgesWrap.appendChild(activeBadge);

    const orphanBadge = document.createElement("span");
    orphanBadge.className = orphans.length > 0
      ? "inline-flex items-center rounded-full bg-rose-100 px-3 py-1 font-semibold text-rose-800"
      : "inline-flex items-center rounded-full bg-slate-100 px-3 py-1 font-semibold text-slate-600";
    orphanBadge.textContent = "Kosong (0 Pengguna): " + formatNumber(orphans.length);
    badgesWrap.appendChild(orphanBadge);

    topBar.appendChild(badgesWrap);

    const toolsWrap = document.createElement("div");
    toolsWrap.className = "flex flex-wrap items-center gap-2";

    const btnRefresh = document.createElement("button");
    btnRefresh.type = "button";
    btnRefresh.disabled = state.isLoading || state.isSubmitting;
    btnRefresh.className = "min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100";
    btnRefresh.textContent = "Segar Semula";
    btnRefresh.addEventListener("click", function () {
      loadSchoolsAudit(true);
    });
    toolsWrap.appendChild(btnRefresh);

    const btnCopy = document.createElement("button");
    btnCopy.type = "button";
    btnCopy.disabled = state.schools.length === 0;
    btnCopy.className = "min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100";
    btnCopy.textContent = "Salin Senarai";
    btnCopy.addEventListener("click", copySchoolsList);
    toolsWrap.appendChild(btnCopy);

    const btnCsv = document.createElement("button");
    btnCsv.type = "button";
    btnCsv.disabled = state.schools.length === 0;
    btnCsv.className = "min-h-[38px] rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100";
    btnCsv.textContent = "Muat Turun CSV";
    btnCsv.addEventListener("click", exportSchoolsCsv);
    toolsWrap.appendChild(btnCsv);

    if (orphans.length > 0) {
      const btnDeleteAllOrphans = document.createElement("button");
      btnDeleteAllOrphans.type = "button";
      btnDeleteAllOrphans.disabled = state.isSubmitting;
      btnDeleteAllOrphans.className = "min-h-[38px] rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100";
      btnDeleteAllOrphans.textContent = "Padam " + formatNumber(orphans.length) + " Sekolah Kosong";
      btnDeleteAllOrphans.addEventListener("click", function () {
        const list = [];
        for (let i = 0; i < orphans.length; i += 1) {
          list.push({
            nama_lama: orphans[i].nama_sekolah,
            nama_baharu: "",
            action_type: "PADAM",
            affected_users: 0
          });
        }
        state.previewMode = "delete_orphans";
        state.previewItems = list;
        renderWorkspace();
      });
      toolsWrap.appendChild(btnDeleteAllOrphans);
    }

    topBar.appendChild(toolsWrap);
    dom.body.appendChild(topBar);

    const tabsRow = document.createElement("div");
    tabsRow.className = "flex flex-wrap gap-2 border-b border-slate-200 pb-3";

    const tabTableBtn = document.createElement("button");
    tabTableBtn.type = "button";
    tabTableBtn.className = state.activeTab === "table"
      ? "min-h-[40px] rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
      : "min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100";
    tabTableBtn.textContent = "1. Semakan & Suntingan Jadual";
    tabTableBtn.addEventListener("click", function () {
      state.activeTab = "table";
      state.previewItems = [];
      state.previewMode = "";
      renderWorkspace();
    });
    tabsRow.appendChild(tabTableBtn);

    const tabBulkBtn = document.createElement("button");
    tabBulkBtn.type = "button";
    tabBulkBtn.className = state.activeTab === "bulk"
      ? "min-h-[40px] rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
      : "min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100";
    tabBulkBtn.textContent = "2. Pemetaan Pukal (Teks / CSV)";
    tabBulkBtn.addEventListener("click", function () {
      state.activeTab = "bulk";
      state.previewItems = [];
      state.previewMode = "";
      renderWorkspace();
    });
    tabsRow.appendChild(tabBulkBtn);

    dom.body.appendChild(tabsRow);

    renderPreviewPanel(dom.body);

    if (state.activeTab === "bulk") {
      renderBulkMappingTab(dom.body);
    } else {
      renderTableTab(dom.body);
    }
  }

  async function loadSchoolsAudit(clearNotice) {
    const allowed = await verifyAdminSessionActive();
    if (!allowed) {
      return;
    }

    abortInFlightRequest();
    const controller = new AbortController();
    state.activeAbortController = controller;
    state.isLoading = true;

    if (clearNotice) {
      renderFeedback("", "", []);
    }
    renderLoadingState();

    try {
      await window.ENV_READY;
      const supabase = await window.getSupabaseClient();

      let rpcCall = supabase.rpc("meldotmy_admin_senarai_sekolah_lengkap");
      if (typeof rpcCall.abortSignal === "function") {
        rpcCall = rpcCall.abortSignal(controller.signal);
      }

      const response = await rpcCall;
      if (controller.signal.aborted) {
        return;
      }
      if (response.error) {
        throw new Error(response.error.message);
      }

      const rows = Array.isArray(response.data) ? response.data : [];
      state.schools = rows;
      state.schoolsByName = new Map();
      for (let i = 0; i < rows.length; i += 1) {
        if (rows[i] && rows[i].nama_sekolah) {
          state.schoolsByName.set(String(rows[i].nama_sekolah), rows[i]);
        }
      }
      renderWorkspace();
    } catch (err) {
      if (err && err.name === "AbortError") {
        return;
      }
      state.schools = [];
      state.schoolsByName = new Map();
      renderWorkspace();
      renderFeedback(
        "error",
        "Gagal mendapatkan senarai sekolah daripada pangkalan data.",
        [err && err.message ? err.message : "Ralat tidak diketahui."]
      );
    } finally {
      if (state.activeAbortController === controller) {
        state.activeAbortController = null;
      }
      state.isLoading = false;
    }
  }

  function bindEvents() {
    if (dom.btnToggle && dom.panel) {
      dom.btnToggle.addEventListener("click", function () {
        if (!state.isAdminEnabled) {
          return;
        }
        const isHidden = dom.panel.classList.contains("hidden");
        if (isHidden) {
          dom.panel.classList.remove("hidden");
          dom.btnToggle.setAttribute("aria-expanded", "true");
          dom.btnToggle.textContent = "Tutup Utiliti Sekolah";
          loadSchoolsAudit(true);
        } else {
          dom.panel.classList.add("hidden");
          dom.btnToggle.setAttribute("aria-expanded", "false");
          dom.btnToggle.textContent = "Buka Utiliti Sekolah";
        }
      });
    }
  }

  async function refreshData() {
    if (!state.isAdminEnabled) {
      return;
    }
    if (dom.panel && !dom.panel.classList.contains("hidden")) {
      await loadSchoolsAudit(false);
    }
  }

  function init(options) {
    const opts = options && typeof options === "object" ? options : {};
    if (typeof opts.onSchoolsUpdated === "function") {
      state.onSchoolsUpdated = opts.onSchoolsUpdated;
    }
    cacheDomReferences();
    if (!state.initialized) {
      bindEvents();
      state.initialized = true;
    }
    setAdminEnabled(false);
  }

  const api = Object.freeze({
    init: init,
    setAdminEnabled: setAdminEnabled,
    refreshData: refreshData,
    isBusy: function () {
      return state.isLoading || state.isSubmitting;
    }
  });

  window.SchoolManager = api;
})();