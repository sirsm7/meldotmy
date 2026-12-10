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
    delimaSchools: [],
    delimaSchoolsByName: new Map(),
    previewItems: [],
    previewMode: "",
    bulkTextValue: "",
    userSearchQuery: "",
    userSearchResults: [],
    selectedUserRecord: null,
    userTargetSchool: "",
    allowCreateNewSchool: false,
    isSearchingUser: false,
    userSearchAbortController: null,
    bulkUserSchoolName: "",
    bulkSchoolUsers: [],
    selectedBulkUserIds: new Set(),
    bulkUserFilterQuery: "",
    bulkUserRoleFilter: "all",
    bulkUserTargetSchool: "",
    bulkUserAllowCreateNewSchool: false,
    isLoadingSchoolUsers: false,
    schoolUsersAbortController: null,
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

  function abortUserSearchRequest() {
    if (state.userSearchAbortController) {
      state.userSearchAbortController.abort();
      state.userSearchAbortController = null;
    }
  }

  function abortSchoolUsersRequest() {
    if (state.schoolUsersAbortController) {
      state.schoolUsersAbortController.abort();
      state.schoolUsersAbortController = null;
    }
  }

  function resetAllState() {
    abortInFlightRequest();
    abortUserSearchRequest();
    abortSchoolUsersRequest();
    state.isLoading = false;
    state.isSubmitting = false;
    state.activeTab = "table";
    state.schools = [];
    state.schoolsByName = new Map();
    state.draftEdits = new Map();
    state.searchQuery = "";
    state.filterMode = "all";
    state.delimaSchools = [];
    state.delimaSchoolsByName = new Map();
    state.previewItems = [];
    state.previewMode = "";
    state.bulkTextValue = "";
    state.userSearchQuery = "";
    state.userSearchResults = [];
    state.selectedUserRecord = null;
    state.userTargetSchool = "";
    state.allowCreateNewSchool = false;
    state.isSearchingUser = false;
    state.bulkUserSchoolName = "";
    state.bulkSchoolUsers = [];
    state.selectedBulkUserIds = new Set();
    state.bulkUserFilterQuery = "";
    state.bulkUserRoleFilter = "all";
    state.bulkUserTargetSchool = "";
    state.bulkUserAllowCreateNewSchool = false;
    state.isLoadingSchoolUsers = false;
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
      "nama_sekolah,jumlah_pengguna,jumlah_guru,jumlah_pelajar,sudah_maklum,belum_maklum,status_padanan_delima,sekolah_delima_cadangan,bilangan_padanan_delima"
    ];
    for (let i = 0; i < state.schools.length; i += 1) {
      const s = state.schools[i];
      lines.push([
        escapeCsvCell(s.nama_sekolah),
        String(Number(s.jumlah_pengguna || 0)),
        String(Number(s.jumlah_guru || 0)),
        String(Number(s.jumlah_pelajar || 0)),
        String(Number(s.sudah_maklum || 0)),
        String(Number(s.belum_maklum || 0)),
        escapeCsvCell(s.status_padanan_delima || "TIADA_PADANAN"),
        escapeCsvCell(s.sekolah_delima_cadangan || ""),
        String(Number(s.bilangan_padanan_delima || 0))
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

  function getDelimaSuggestionSchools() {
    const suggestions = [];
    for (let i = 0; i < state.schools.length; i += 1) {
      const s = state.schools[i];
      const status = String(s.status_padanan_delima || "").toUpperCase();
      const candidate = normalizeSchoolName(s.sekolah_delima_cadangan).toUpperCase();
      if (status === "CADANGAN_DELIMA" && candidate && candidate !== s.nama_sekolah) {
        suggestions.push(s);
      }
    }
    return suggestions;
  }

  function applyAllDelimaSuggestionsToDraft() {
    const suggestions = getDelimaSuggestionSchools();
    let appliedCount = 0;
    for (let i = 0; i < suggestions.length; i += 1) {
      const s = suggestions[i];
      const candidate = normalizeSchoolName(s.sekolah_delima_cadangan).toUpperCase();
      if (candidate && candidate !== s.nama_sekolah) {
        state.draftEdits.set(s.nama_sekolah, candidate);
        appliedCount += 1;
      }
    }
    return appliedCount;
  }

  function getCombinedSchoolOptions() {
    const seen = new Set();
    const list = [];
    for (let i = 0; i < state.schools.length; i += 1) {
      const name = normalizeSchoolName(state.schools[i].nama_sekolah).toUpperCase();
      if (name && !seen.has(name)) {
        seen.add(name);
        list.push(name);
      }
    }
    for (let i = 0; i < state.delimaSchools.length; i += 1) {
      const dName = normalizeSchoolName(state.delimaSchools[i].nama_sekolah).toUpperCase();
      if (dName && !seen.has(dName)) {
        seen.add(dName);
        list.push(dName);
      }
    }
    list.sort(function (a, b) {
      return a.localeCompare(b, "ms");
    });
    return list;
  }

  function getFilteredSchools() {
    const query = String(state.searchQuery || "").trim().toUpperCase();
    const filtered = [];
    for (let i = 0; i < state.schools.length; i += 1) {
      const s = state.schools[i];
      const totalUsers = Number(s.jumlah_pengguna || 0);
      const editedVal = getEditedValueForSchool(s.nama_sekolah);
      const isModified = normalizeSchoolName(editedVal) !== s.nama_sekolah;
      const delimaStatus = String(s.status_padanan_delima || "TIADA_PADANAN").toUpperCase();
      const delimaCandidate = normalizeSchoolName(s.sekolah_delima_cadangan).toUpperCase();

      if (state.filterMode === "with_users" && totalUsers === 0) {
        continue;
      }
      if (state.filterMode === "orphan" && totalUsers > 0) {
        continue;
      }
      if (state.filterMode === "modified" && !isModified) {
        continue;
      }
      if (state.filterMode === "delima_mismatch" && delimaStatus !== "CADANGAN_DELIMA") {
        continue;
      }
      if (state.filterMode === "delima_aligned" && delimaStatus !== "SELARAS") {
        continue;
      }
      if (state.filterMode === "delima_unmatched" && delimaStatus !== "TIADA_PADANAN") {
        continue;
      }

      if (query) {
        const origUpper = s.nama_sekolah.toUpperCase();
        const editUpper = String(editedVal || "").toUpperCase();
        if (
          origUpper.indexOf(query) === -1 &&
          editUpper.indexOf(query) === -1 &&
          delimaCandidate.indexOf(query) === -1
        ) {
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

  function maskNoKp(rawKp) {
    const cleaned = String(rawKp || "").trim();
    if (!cleaned || cleaned === "-") {
      return "-";
    }
    if (cleaned.indexOf("*") !== -1) {
      return cleaned;
    }
    const digits = cleaned.replace(/[^0-9]/g, "");
    if (digits.length >= 6) {
      return digits.slice(0, 6) + "******";
    }
    return "******";
  }

  function buildFullEmail(record) {
    if (record && typeof record.emel === "string" && record.emel.indexOf("@") !== -1) {
      return record.emel.trim().toLowerCase();
    }
    const uname = record && record.username ? String(record.username).trim().toLowerCase() : "";
    return uname ? uname + "@melaka.my" : "-";
  }

  function selectUserForSchoolEdit(userRecord) {
    state.selectedUserRecord = userRecord || null;
    state.userTargetSchool = "";
    state.allowCreateNewSchool = false;
    renderWorkspace();
  }

  async function searchIndividualUsers(rawQuery) {
    if (state.isSearchingUser) {
      return;
    }
    const allowed = await verifyAdminSessionActive();
    if (!allowed) {
      return;
    }

    const trimmed = String(rawQuery || "").trim();
    state.userSearchQuery = trimmed;

    if (trimmed.length < 2) {
      renderFeedback(
        "warning",
        "Kata kunci carian terlalu pendek.",
        ["Sila masukkan sekurang-kurangnya 2 aksara (username, emel @melaka.my, No. KP atau nama penuh)."]
      );
      return;
    }

    abortUserSearchRequest();
    const controller = new AbortController();
    state.userSearchAbortController = controller;
    state.isSearchingUser = true;
    renderFeedback("", "", []);
    renderWorkspace();

    try {
      await window.ENV_READY;
      const supabase = await window.getSupabaseClient();

      let rpcCall = supabase.rpc("meldotmy_admin_cari_pengguna_individu", {
        p_query: trimmed
      });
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
      state.userSearchResults = rows;
      if (rows.length === 1) {
        state.selectedUserRecord = rows[0];
        state.userTargetSchool = "";
        state.allowCreateNewSchool = false;
      } else {
        state.selectedUserRecord = null;
        state.userTargetSchool = "";
        state.allowCreateNewSchool = false;
      }

      if (rows.length === 0) {
        renderFeedback(
          "warning",
          "Tiada pemilik ID emel ditemui bagi carian \"" + trimmed + "\".",
          ["Sila semak semula ejaan username, alamat emel @melaka.my, No. KP atau nama penuh."]
        );
      }
    } catch (err) {
      if (err && err.name === "AbortError") {
        return;
      }
      state.userSearchResults = [];
      state.selectedUserRecord = null;
      renderFeedback(
        "error",
        "Carian pemilik ID emel gagal.",
        [err && err.message ? err.message : "Ralat pangkalan data."]
      );
    } finally {
      if (state.userSearchAbortController === controller) {
        state.userSearchAbortController = null;
      }
      state.isSearchingUser = false;
      renderWorkspace();
    }
  }

  async function executeUpdateUserSchoolRpc() {
    if (state.isSubmitting || !state.selectedUserRecord) {
      return;
    }
    const allowed = await verifyAdminSessionActive();
    if (!allowed) {
      return;
    }

    const targetRecord = state.selectedUserRecord;
    const targetSchool = normalizeSchoolName(state.userTargetSchool).toUpperCase();
    const currentSchool = normalizeSchoolName(targetRecord.nama_sekolah).toUpperCase();

    if (!targetSchool) {
      renderFeedback("warning", "Sila masukkan atau pilih nama sekolah baharu.", []);
      return;
    }
    if (targetSchool === currentSchool) {
      renderFeedback("warning", "Nama sekolah baharu sama dengan sekolah semasa pengguna.", []);
      return;
    }

    const existsInOfficial = state.schoolsByName.has(targetSchool);
    if (!existsInOfficial && !state.allowCreateNewSchool) {
      renderFeedback(
        "warning",
        "Pengesahan sekolah baharu diperlukan.",
        ["Sekolah \"" + targetSchool + "\" tiada dalam senarai rasmi. Sila tandakan kotak pengesahan pendaftaran sekolah baharu atau pilih daripada senarai sedia ada."]
      );
      return;
    }

    state.isSubmitting = true;
    renderWorkspace();
    renderFeedback("info", "Mengemas kini penetapan sekolah bagi pemilik ID emel...", []);

    try {
      await window.ENV_READY;
      const supabase = await window.getSupabaseClient();
      const response = await supabase.rpc("meldotmy_admin_kemaskini_sekolah_pengguna", {
        p_pengguna_id: targetRecord.id,
        p_nama_sekolah_baharu: targetSchool,
        p_cipta_sekolah_baharu: Boolean(!existsInOfficial && state.allowCreateNewSchool)
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      const resData = response.data && typeof response.data === "object" ? response.data : {};
      const oldSchoolLabel = resData.nama_sekolah_lama || targetRecord.nama_sekolah || "-";
      const newSchoolLabel = resData.nama_sekolah_baharu || targetSchool;

      targetRecord.nama_sekolah = newSchoolLabel;
      for (let i = 0; i < state.userSearchResults.length; i += 1) {
        if (state.userSearchResults[i] && state.userSearchResults[i].id === targetRecord.id) {
          state.userSearchResults[i].nama_sekolah = newSchoolLabel;
        }
      }

      state.userTargetSchool = "";
      state.allowCreateNewSchool = false;

      await notifyExternalRefresh();
      await loadSchoolsAudit(false);

      const detailLines = [
        "Pemilik ID: " + (targetRecord.nama_penuh || "-") + " (" + buildFullEmail(targetRecord) + ")",
        "Sekolah asal: " + oldSchoolLabel,
        "Sekolah baharu: " + newSchoolLabel
      ];
      if (resData.school_created) {
        detailLines.push("Rekod sekolah baharu telah didaftarkan ke dalam jadual sekolah rasmi.");
      }

      renderFeedback(
        "success",
        "Penetapan sekolah pemilik ID emel berjaya dikemas kini.",
        detailLines
      );
    } catch (err) {
      renderFeedback(
        "error",
        "Gagal mengemas kini sekolah pemilik ID emel.",
        [err && err.message ? err.message : "Ralat pangkalan data."]
      );
    } finally {
      state.isSubmitting = false;
      renderWorkspace();
    }
  }

  function formatTimestamp(isoString) {
    if (!isoString) {
      return "-";
    }
    const parsed = new Date(isoString);
    if (Number.isNaN(parsed.getTime())) {
      return String(isoString);
    }
    return new Intl.DateTimeFormat("ms-MY", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kuala_Lumpur"
    }).format(parsed);
  }

  function getFilteredBulkSchoolUsers() {
    const q = String(state.bulkUserFilterQuery || "").trim().toUpperCase();
    const roleFilter = state.bulkUserRoleFilter || "all";
    const filtered = [];

    for (let i = 0; i < state.bulkSchoolUsers.length; i += 1) {
      const u = state.bulkSchoolUsers[i];
      const roleUpper = String(u.jenis_id || "").toUpperCase();
      const delimaStatus = String(u.status_padanan_delima || "TIADA").toUpperCase();
      const isConfirmed = Boolean(u.sudah_maklum);
      const isChecked = state.selectedBulkUserIds.has(u.id);

      if (roleFilter === "guru" && roleUpper !== "GURU") {
        continue;
      }
      if (roleFilter === "pelajar" && roleUpper !== "PELAJAR") {
        continue;
      }
      if (roleFilter === "pindah_delima" && delimaStatus !== "PINDAH_SEKOLAH") {
        continue;
      }
      if (roleFilter === "sudah_maklum" && !isConfirmed) {
        continue;
      }
      if (roleFilter === "belum_maklum" && isConfirmed) {
        continue;
      }
      if (roleFilter === "selected" && !isChecked) {
        continue;
      }

      if (q) {
        const idStr = String(u.id || "");
        const nameStr = String(u.nama_penuh || "").toUpperCase();
        const kpStr = maskNoKp(u.no_kp);
        const rawKpStr = String(u.no_kp || "");
        const userStr = String(u.username || "").toUpperCase();
        const delimaStr = String(u.emel_delima || "").toUpperCase();
        const delimaSchoolStr = String(u.sekolah_delima || "").toUpperCase();
        if (
          idStr.indexOf(q) === -1 &&
          nameStr.indexOf(q) === -1 &&
          kpStr.indexOf(q) === -1 &&
          rawKpStr.indexOf(q) === -1 &&
          userStr.indexOf(q) === -1 &&
          delimaStr.indexOf(q) === -1 &&
          delimaSchoolStr.indexOf(q) === -1
        ) {
          continue;
        }
      }

      filtered.push(u);
    }

    return filtered;
  }

  function toggleBulkUserSelection(userId, forceChecked) {
    if (userId === null || userId === undefined) {
      return;
    }
    if (typeof forceChecked === "boolean") {
      if (forceChecked) {
        state.selectedBulkUserIds.add(userId);
      } else {
        state.selectedBulkUserIds.delete(userId);
      }
      return;
    }
    if (state.selectedBulkUserIds.has(userId)) {
      state.selectedBulkUserIds.delete(userId);
    } else {
      state.selectedBulkUserIds.add(userId);
    }
  }

  function renderBulkTransferSlot(slotEl) {
    if (!slotEl) {
      return;
    }
    clearChildren(slotEl);

    if (state.selectedBulkUserIds.size === 0) {
      return;
    }

    const delimaSchoolCounts = new Map();
    for (let i = 0; i < state.bulkSchoolUsers.length; i += 1) {
      const u = state.bulkSchoolUsers[i];
      if (state.selectedBulkUserIds.has(u.id) && u.sekolah_delima) {
        const dSchool = normalizeSchoolName(u.sekolah_delima).toUpperCase();
        if (dSchool && dSchool !== state.bulkUserSchoolName) {
          delimaSchoolCounts.set(dSchool, (delimaSchoolCounts.get(dSchool) || 0) + 1);
        }
      }
    }

    const transferPanel = document.createElement("div");
    transferPanel.className = "space-y-3 rounded-xl border border-blue-300 bg-blue-50/60 p-4";

    const transferHeader = document.createElement("div");
    transferHeader.className = "flex flex-wrap items-center justify-between gap-2";
    const transferTitle = document.createElement("h4");
    transferTitle.className = "text-xs font-bold text-blue-950 sm:text-sm";
    transferTitle.textContent = "Pindahkan " + formatNumber(state.selectedBulkUserIds.size) + " Pemilik ID Terpilih ke Sekolah Baharu";
    transferHeader.appendChild(transferTitle);
    transferPanel.appendChild(transferHeader);

    if (delimaSchoolCounts.size === 1) {
      const onlyDelimaSchool = Array.from(delimaSchoolCounts.keys())[0];
      const suggestRow = document.createElement("div");
      suggestRow.className = "flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-900";
      const suggestText = document.createElement("span");
      suggestText.textContent = "Cadangan sekolah rekod DELIMa bagi ID terpilih: " + onlyDelimaSchool;
      suggestRow.appendChild(suggestText);

      const applyDelimaBtn = document.createElement("button");
      applyDelimaBtn.type = "button";
      applyDelimaBtn.disabled = state.isSubmitting;
      applyDelimaBtn.className = "min-h-[34px] rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100";
      applyDelimaBtn.textContent = "Guna Sekolah DELIMa";
      applyDelimaBtn.addEventListener("click", function () {
        state.bulkUserTargetSchool = onlyDelimaSchool;
        state.bulkUserAllowCreateNewSchool = false;
        renderBulkTransferSlot(slotEl);
      });
      suggestRow.appendChild(applyDelimaBtn);
      transferPanel.appendChild(suggestRow);
    }

    const destLabel = document.createElement("label");
    destLabel.setAttribute("for", "bulkUsersTargetSchoolInput");
    destLabel.className = "block text-xs font-semibold text-slate-800";
    destLabel.textContent = "Sekolah Destinasi (Pilih Sedia Ada atau Masukkan Nama Sekolah Baharu)";
    transferPanel.appendChild(destLabel);

    const destInput = document.createElement("input");
    destInput.id = "bulkUsersTargetSchoolInput";
    destInput.type = "text";
    destInput.setAttribute("list", "schoolManagerUserTargetList");
    destInput.disabled = state.isSubmitting;
    destInput.value = state.bulkUserTargetSchool;
    destInput.placeholder = "Pilih daripada senarai rasmi atau taip nama sekolah baharu...";
    destInput.className = "min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20";

    const bulkValidationHint = document.createElement("div");
    const bulkSaveRow = document.createElement("div");
    bulkSaveRow.className = "flex flex-wrap items-center justify-end gap-2 pt-1";

    function refreshBulkTargetValidation() {
      clearChildren(bulkValidationHint);
      clearChildren(bulkSaveRow);

      const normDest = normalizeSchoolName(state.bulkUserTargetSchool).toUpperCase();
      const isSame = normDest !== "" && normDest === state.bulkUserSchoolName;
      const isOfficial = normDest !== "" && state.schoolsByName.has(normDest);
      const isNew = normDest !== "" && !isSame && !isOfficial;

      if (!normDest) {
        const hintP = document.createElement("p");
        hintP.className = "text-xs text-slate-600";
        hintP.textContent = "Pilih nama sekolah sedia ada atau taip nama sekolah baharu.";
        bulkValidationHint.appendChild(hintP);
      } else if (isSame) {
        const warnP = document.createElement("p");
        warnP.className = "rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800";
        warnP.textContent = "Nama sekolah destinasi sama dengan sekolah semasa pemilik ID.";
        bulkValidationHint.appendChild(warnP);
      } else if (isOfficial) {
        const okP = document.createElement("p");
        okP.className = "rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800";
        okP.textContent = "Sekolah rasmi sedia ada disahkan (" + normDest + ").";
        bulkValidationHint.appendChild(okP);
      } else if (isNew) {
        const newWrap = document.createElement("div");
        newWrap.className = "space-y-2 rounded-lg border border-amber-300 bg-amber-50/90 p-3 text-xs text-amber-950";

        const newMsg = document.createElement("p");
        newMsg.className = "font-semibold";
        newMsg.textContent = "Sekolah \"" + normDest + "\" belum wujud dalam senarai rasmi pangkalan data.";
        newWrap.appendChild(newMsg);

        const cbLabel = document.createElement("label");
        cbLabel.className = "flex cursor-pointer items-start gap-2.5";
        const cbInput = document.createElement("input");
        cbInput.type = "checkbox";
        cbInput.checked = Boolean(state.bulkUserAllowCreateNewSchool);
        cbInput.disabled = state.isSubmitting;
        cbInput.className = "mt-0.5 h-4 w-4 shrink-0 rounded border-amber-400 text-blue-600";
        cbInput.addEventListener("change", function () {
          state.bulkUserAllowCreateNewSchool = Boolean(cbInput.checked);
          refreshBulkTargetValidation();
        });
        cbLabel.appendChild(cbInput);

        const cbText = document.createElement("span");
        cbText.textContent = "Saya sahkan nama sekolah baharu ini tepat dan benarkan pendaftaran sekolah baharu ke dalam senarai rasmi.";
        cbLabel.appendChild(cbText);
        newWrap.appendChild(cbLabel);

        bulkValidationHint.appendChild(newWrap);
      }

      const canMove = !state.isSubmitting &&
        state.selectedBulkUserIds.size > 0 &&
        normDest !== "" &&
        !isSame &&
        (isOfficial || state.bulkUserAllowCreateNewSchool);

      const moveBtn = document.createElement("button");
      moveBtn.type = "button";
      moveBtn.disabled = !canMove;
      moveBtn.className = "min-h-[44px] rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700";
      moveBtn.textContent = state.isSubmitting
        ? "Sedang Memindahkan..."
        : "Pindahkan " + formatNumber(state.selectedBulkUserIds.size) + " Pemilik ID Terpilih";
      moveBtn.addEventListener("click", function () {
        executeBulkUsersSchoolUpdateRpc();
      });
      bulkSaveRow.appendChild(moveBtn);
    }

    destInput.addEventListener("input", function () {
      const upper = String(destInput.value || "").toUpperCase();
      if (destInput.value !== upper) {
        const pos = destInput.selectionStart;
        destInput.value = upper;
        if (typeof pos === "number" && typeof destInput.setSelectionRange === "function") {
          destInput.setSelectionRange(pos, pos);
        }
      }
      state.bulkUserTargetSchool = destInput.value;
      const normNow = normalizeSchoolName(state.bulkUserTargetSchool).toUpperCase();
      if (state.schoolsByName.has(normNow)) {
        state.bulkUserAllowCreateNewSchool = false;
      }
      refreshBulkTargetValidation();
    });

    transferPanel.appendChild(destInput);
    transferPanel.appendChild(bulkValidationHint);
    transferPanel.appendChild(bulkSaveRow);
    refreshBulkTargetValidation();
    slotEl.appendChild(transferPanel);
  }

  function syncBulkSelectionUI() {
    if (!dom.body) {
      return;
    }
    const filteredUsers = getFilteredBulkSchoolUsers();
    const selectedCount = state.selectedBulkUserIds.size;

    const countInfo = dom.body.querySelector('[data-role="bulk-user-count-info"]');
    if (countInfo) {
      countInfo.textContent = "Paparan: " + formatNumber(filteredUsers.length) + " / " + formatNumber(state.bulkSchoolUsers.length) +
        " ID | Ditanda: " + formatNumber(selectedCount);
    }

    const roleSelect = dom.body.querySelector('[data-role="bulk-user-role-select"]');
    if (roleSelect) {
      const selectedOpt = roleSelect.querySelector('option[value="selected"]');
      if (selectedOpt) {
        selectedOpt.textContent = "Ditanda (" + formatNumber(selectedCount) + ")";
      }
    }

    const unselectBtn = dom.body.querySelector('[data-role="bulk-user-unselect-btn"]');
    if (unselectBtn) {
      if (selectedCount > 0) {
        unselectBtn.classList.remove("hidden");
      } else {
        unselectBtn.classList.add("hidden");
      }
    }

    const rowEls = dom.body.querySelectorAll("tr[data-bulk-user-id]");
    for (let i = 0; i < rowEls.length; i += 1) {
      const tr = rowEls[i];
      const rawId = tr.getAttribute("data-bulk-user-id");
      const numId = Number(rawId);
      const isChecked = state.selectedBulkUserIds.has(numId) || state.selectedBulkUserIds.has(rawId);
      tr.className = isChecked ? "cursor-pointer bg-blue-50/70" : "cursor-pointer hover:bg-slate-50";
      const cb = tr.querySelector('input[data-role="bulk-user-row-cb"]');
      if (cb) {
        cb.checked = isChecked;
      }
    }

    const masterCb = dom.body.querySelector('[data-role="bulk-user-master-cb"]');
    if (masterCb) {
      let visibleCheckedCount = 0;
      for (let i = 0; i < filteredUsers.length; i += 1) {
        if (state.selectedBulkUserIds.has(filteredUsers[i].id)) {
          visibleCheckedCount += 1;
        }
      }
      masterCb.checked = filteredUsers.length > 0 && visibleCheckedCount === filteredUsers.length;
      masterCb.indeterminate = visibleCheckedCount > 0 && visibleCheckedCount < filteredUsers.length;
    }

    const transferSlot = dom.body.querySelector('[data-role="bulk-user-transfer-slot"]');
    if (transferSlot) {
      renderBulkTransferSlot(transferSlot);
    }
  }

  async function loadSchoolUsersForBulkTransfer(namaSekolah, clearNotice) {
    const allowed = await verifyAdminSessionActive();
    if (!allowed) {
      return;
    }

    const normalizedSchool = normalizeSchoolName(namaSekolah).toUpperCase();
    if (!normalizedSchool) {
      renderFeedback("warning", "Sila pilih atau masukkan nama sekolah untuk memaparkan senarai pemilik ID.", []);
      return;
    }

    abortSchoolUsersRequest();
    const controller = new AbortController();
    state.schoolUsersAbortController = controller;
    state.isLoadingSchoolUsers = true;
    state.bulkUserSchoolName = normalizedSchool;
    state.bulkSchoolUsers = [];
    state.selectedBulkUserIds = new Set();
    state.bulkUserFilterQuery = "";
    state.bulkUserRoleFilter = "all";
    state.bulkUserTargetSchool = "";
    state.bulkUserAllowCreateNewSchool = false;

    if (clearNotice) {
      renderFeedback("", "", []);
    }
    renderWorkspace();

    try {
      await window.ENV_READY;
      const supabase = await window.getSupabaseClient();

      let rpcCall = supabase.rpc("meldotmy_admin_senarai_semua_pengguna_sekolah", {
        p_nama_sekolah: normalizedSchool
      });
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
      state.bulkSchoolUsers = rows;
      if (rows.length === 0) {
        renderFeedback(
          "warning",
          "Tiada rekod pemilik ID emel berdaftar di bawah " + normalizedSchool + ".",
          []
        );
      }
    } catch (err) {
      if (err && err.name === "AbortError") {
        return;
      }
      state.bulkSchoolUsers = [];
      renderFeedback(
        "error",
        "Gagal mendapatkan senarai pemilik ID bagi sekolah tersebut.",
        [err && err.message ? err.message : "Ralat pangkalan data."]
      );
    } finally {
      if (state.schoolUsersAbortController === controller) {
        state.schoolUsersAbortController = null;
      }
      state.isLoadingSchoolUsers = false;
      renderWorkspace();
    }
  }

  async function executeBulkUsersSchoolUpdateRpc() {
    if (state.isSubmitting || state.selectedBulkUserIds.size === 0) {
      return;
    }
    const allowed = await verifyAdminSessionActive();
    if (!allowed) {
      return;
    }

    const sourceSchool = normalizeSchoolName(state.bulkUserSchoolName).toUpperCase();
    const targetSchool = normalizeSchoolName(state.bulkUserTargetSchool).toUpperCase();

    if (!targetSchool) {
      renderFeedback("warning", "Sila masukkan atau pilih nama sekolah baharu.", []);
      return;
    }
    if (targetSchool === sourceSchool) {
      renderFeedback("warning", "Nama sekolah baharu sama dengan sekolah semasa pemilik ID terpilih.", []);
      return;
    }

    const existsInOfficial = state.schoolsByName.has(targetSchool);
    if (!existsInOfficial && !state.bulkUserAllowCreateNewSchool) {
      renderFeedback(
        "warning",
        "Pengesahan sekolah baharu diperlukan.",
        ["Sekolah \"" + targetSchool + "\" tiada dalam senarai rasmi. Sila tandakan kotak pengesahan pendaftaran sekolah baharu atau pilih daripada senarai sedia ada."]
      );
      return;
    }

    const selectedIds = Array.from(state.selectedBulkUserIds);
    state.isSubmitting = true;
    renderWorkspace();
    renderFeedback("info", "Memindahkan " + formatNumber(selectedIds.length) + " pemilik ID emel ke sekolah baharu...", []);

    try {
      await window.ENV_READY;
      const supabase = await window.getSupabaseClient();
      const response = await supabase.rpc("meldotmy_admin_kemaskini_sekolah_pengguna_pukal", {
        p_pengguna_ids: selectedIds,
        p_nama_sekolah_baharu: targetSchool,
        p_cipta_sekolah_baharu: Boolean(!existsInOfficial && state.bulkUserAllowCreateNewSchool)
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      const resData = response.data && typeof response.data === "object" ? response.data : {};
      const newSchoolLabel = resData.nama_sekolah_baharu || targetSchool;
      const movedCount = Number(resData.updated_count || selectedIds.length);

      state.selectedBulkUserIds = new Set();
      state.bulkUserTargetSchool = "";
      state.bulkUserAllowCreateNewSchool = false;

      await notifyExternalRefresh();
      await loadSchoolsAudit(false);
      if (sourceSchool) {
        await loadSchoolUsersForBulkTransfer(sourceSchool, false);
      }

      const detailLines = [
        "Jumlah pemilik ID dipindahkan: " + formatNumber(movedCount) + " akaun",
        "Sekolah asal: " + (sourceSchool || "-"),
        "Sekolah destinasi: " + newSchoolLabel
      ];
      if (resData.school_created) {
        detailLines.push("Rekod sekolah baharu telah didaftarkan ke dalam jadual sekolah rasmi.");
      }

      renderFeedback(
        "success",
        "Pemindahan pukal pemilik ID emel ke sekolah baharu berjaya dilaksanakan.",
        detailLines
      );
    } catch (err) {
      renderFeedback(
        "error",
        "Gagal memindahkan pemilik ID emel terpilih.",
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
    const delimaSuggestions = getDelimaSuggestionSchools();
    let delimaAlignedCount = 0;
    let delimaUnmatchedCount = 0;
    for (let i = 0; i < state.schools.length; i += 1) {
      const st = String(state.schools[i].status_padanan_delima || "TIADA_PADANAN").toUpperCase();
      if (st === "SELARAS") {
        delimaAlignedCount += 1;
      } else if (st !== "CADANGAN_DELIMA") {
        delimaUnmatchedCount += 1;
      }
    }

    const datalist = document.createElement("datalist");
    datalist.id = "schoolManagerExistingList";
    const combinedOptions = getCombinedSchoolOptions();
    for (let i = 0; i < combinedOptions.length; i += 1) {
      const opt = document.createElement("option");
      opt.value = combinedOptions[i];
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
    searchInput.placeholder = "Cari nama sekolah semasa atau cadangan DELIMa...";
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
      { value: "delima_mismatch", label: "Belum Selaras DELIMa (" + formatNumber(delimaSuggestions.length) + ")" },
      { value: "delima_aligned", label: "Selaras DELIMa (" + formatNumber(delimaAlignedCount) + ")" },
      { value: "delima_unmatched", label: "Tiada Padanan DELIMa (" + formatNumber(delimaUnmatchedCount) + ")" },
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
        const delimaStatus = String(item.status_padanan_delima || "TIADA_PADANAN").toUpperCase();
        const delimaCandidate = normalizeSchoolName(item.sekolah_delima_cadangan).toUpperCase();
        const delimaMatchedIds = Number(item.bilangan_padanan_delima || 0);
        const hasDelimaSuggestion = delimaStatus === "CADANGAN_DELIMA" && delimaCandidate !== "" && delimaCandidate !== origName;

        const tr = document.createElement("tr");
        tr.className = isChanged ? "bg-blue-50/40" : "hover:bg-slate-50/80";

        const tdIdx = document.createElement("td");
        tdIdx.className = "whitespace-nowrap px-3 py-2.5 font-mono text-slate-500";
        tdIdx.textContent = String(i + 1);
        tr.appendChild(tdIdx);

        const tdOrig = document.createElement("td");
        tdOrig.className = "px-3 py-2.5";
        const origBtn = document.createElement("button");
        origBtn.type = "button";
        origBtn.disabled = state.isSubmitting;
        origBtn.className = "text-left font-semibold text-blue-700 underline decoration-blue-300 underline-offset-2 transition hover:text-blue-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 rounded";
        origBtn.textContent = origName;
        origBtn.title = "Klik untuk senarai pemilik ID & pindah sekolah";
        origBtn.addEventListener("click", function () {
          openSchoolUsersTransfer(origName);
        });
        tdOrig.appendChild(origBtn);

        const clickHint = document.createElement("p");
        clickHint.className = "mt-0.5 text-[11px] text-slate-500";
        clickHint.textContent = "Klik nama sekolah untuk tanda & pindah pemilik ID";
        tdOrig.appendChild(clickHint);

        const delimaBadgeWrap = document.createElement("div");
        delimaBadgeWrap.className = "mt-1.5 flex flex-wrap items-center gap-1.5";
        if (delimaStatus === "SELARAS") {
          const alignedPill = document.createElement("span");
          alignedPill.className = "inline-flex items-center rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800";
          alignedPill.textContent = delimaMatchedIds > 0
            ? "Selaras DELIMa (" + formatNumber(delimaMatchedIds) + " ID)"
            : "Selaras DELIMa";
          delimaBadgeWrap.appendChild(alignedPill);
        } else if (hasDelimaSuggestion) {
          const suggestPill = document.createElement("span");
          suggestPill.className = "inline-flex items-center rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900";
          suggestPill.textContent = delimaMatchedIds > 0
            ? "Cadangan DELIMa: " + delimaCandidate + " (" + formatNumber(delimaMatchedIds) + " ID)"
            : "Cadangan DELIMa: " + delimaCandidate;
          delimaBadgeWrap.appendChild(suggestPill);
        } else {
          const noDelimaPill = document.createElement("span");
          noDelimaPill.className = "inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500";
          noDelimaPill.textContent = "Tiada Padanan DELIMa";
          delimaBadgeWrap.appendChild(noDelimaPill);
        }
        tdOrig.appendChild(delimaBadgeWrap);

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
          } else if (hasDelimaSuggestion || totalUsers === 0) {
            const actionGroup = document.createElement("div");
            actionGroup.className = "inline-flex flex-wrap items-center justify-end gap-1.5";
            if (hasDelimaSuggestion) {
              const useDelimaBtn = document.createElement("button");
              useDelimaBtn.type = "button";
              useDelimaBtn.disabled = state.isSubmitting;
              useDelimaBtn.className = "min-h-[36px] rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100";
              useDelimaBtn.textContent = "Guna Nama DELIMa";
              useDelimaBtn.addEventListener("click", function () {
                editInput.value = delimaCandidate;
                state.draftEdits.set(origName, delimaCandidate);
                tr.className = "bg-blue-50/40";
                refreshRowBadge();
                updateTableActionBar();
              });
              actionGroup.appendChild(useDelimaBtn);
            }
            if (totalUsers === 0) {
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
              actionGroup.appendChild(delBtn);
            }
            tdAction.appendChild(actionGroup);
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

  function renderUserSchoolTab(container) {
    const datalist = document.createElement("datalist");
    datalist.id = "schoolManagerUserTargetList";
    const combinedOptions = getCombinedSchoolOptions();
    for (let i = 0; i < combinedOptions.length; i += 1) {
      const opt = document.createElement("option");
      opt.value = combinedOptions[i];
      datalist.appendChild(opt);
    }
    container.appendChild(datalist);

    const searchCard = document.createElement("div");
    searchCard.className = "space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4";

    const desc = document.createElement("p");
    desc.className = "text-xs leading-relaxed text-slate-700";
    desc.textContent = "Cari pemilik ID emel individu menggunakan username, alamat emel @melaka.my, No. Kad Pengenalan (12 digit), atau nama penuh untuk membetulkan penetapan sekolah bagi pengguna tersebut sahaja.";
    searchCard.appendChild(desc);

    const form = document.createElement("form");
    form.className = "flex flex-col gap-2.5 sm:flex-row sm:items-center";
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      searchIndividualUsers(searchInput.value);
    });

    const searchInput = document.createElement("input");
    searchInput.type = "search";
    searchInput.value = state.userSearchQuery;
    searchInput.disabled = state.isSearchingUser || state.isSubmitting;
    searchInput.placeholder = "Cari username, emel @melaka.my, No. KP atau nama penuh...";
    searchInput.className = "min-h-[44px] w-full flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20";
    searchInput.addEventListener("input", function () {
      state.userSearchQuery = searchInput.value;
    });
    form.appendChild(searchInput);

    const btnGroup = document.createElement("div");
    btnGroup.className = "flex flex-wrap items-center gap-2";

    const searchBtn = document.createElement("button");
    searchBtn.type = "submit";
    searchBtn.disabled = state.isSearchingUser || state.isSubmitting;
    searchBtn.className = "min-h-[44px] rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700";
    searchBtn.textContent = state.isSearchingUser ? "Mencari..." : "Cari Pemilik ID";
    btnGroup.appendChild(searchBtn);

    if (state.userSearchResults.length > 0 || state.selectedUserRecord || state.userSearchQuery) {
      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.disabled = state.isSearchingUser || state.isSubmitting;
      clearBtn.className = "min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100";
      clearBtn.textContent = "Set Semula";
      clearBtn.addEventListener("click", function () {
        abortUserSearchRequest();
        state.userSearchQuery = "";
        state.userSearchResults = [];
        state.selectedUserRecord = null;
        state.userTargetSchool = "";
        state.allowCreateNewSchool = false;
        renderFeedback("", "", []);
        renderWorkspace();
      });
      btnGroup.appendChild(clearBtn);
    }

    form.appendChild(btnGroup);
    searchCard.appendChild(form);
    container.appendChild(searchCard);

    if (state.userSearchResults.length > 0) {
      const resultsWrap = document.createElement("div");
      resultsWrap.className = "overflow-x-auto rounded-xl border border-slate-200";

      const table = document.createElement("table");
      table.className = "min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm";

      const thead = document.createElement("thead");
      thead.className = "bg-slate-50 text-slate-600";
      const hRow = document.createElement("tr");
      const headers = [
        { text: "ID", cls: "w-16 px-3 py-2.5 font-semibold" },
        { text: "Nama Penuh", cls: "min-w-[170px] px-3 py-2.5 font-semibold" },
        { text: "No. KP", cls: "whitespace-nowrap px-3 py-2.5 font-semibold" },
        { text: "Emel @melaka.my", cls: "min-w-[180px] px-3 py-2.5 font-semibold" },
        { text: "Sekolah Semasa", cls: "min-w-[190px] px-3 py-2.5 font-semibold" },
        { text: "Tindakan", cls: "whitespace-nowrap px-3 py-2.5 text-right font-semibold" }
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

      for (let i = 0; i < state.userSearchResults.length; i += 1) {
        const rec = state.userSearchResults[i];
        const isSelected = Boolean(state.selectedUserRecord && state.selectedUserRecord.id === rec.id);

        const tr = document.createElement("tr");
        tr.className = isSelected ? "bg-blue-50/70" : "hover:bg-slate-50";

        const tdId = document.createElement("td");
        tdId.className = "whitespace-nowrap px-3 py-2.5 font-mono text-xs font-bold text-slate-700";
        tdId.textContent = "#" + String(rec.id);
        tr.appendChild(tdId);

        const tdName = document.createElement("td");
        tdName.className = "px-3 py-2.5";
        const nameEl = document.createElement("p");
        nameEl.className = "font-semibold text-slate-900";
        nameEl.textContent = rec.nama_penuh || "-";
        tdName.appendChild(nameEl);
        const roleSpan = document.createElement("span");
        roleSpan.className = String(rec.jenis_id || "").toUpperCase() === "GURU"
          ? "mt-0.5 inline-flex items-center rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700"
          : "mt-0.5 inline-flex items-center rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700";
        roleSpan.textContent = String(rec.jenis_id || "PENGGUNA").toUpperCase();
        tdName.appendChild(roleSpan);
        tr.appendChild(tdName);

        const tdKp = document.createElement("td");
        tdKp.className = "whitespace-nowrap px-3 py-2.5 font-mono text-slate-700";
        tdKp.textContent = maskNoKp(rec.no_kp);
        tr.appendChild(tdKp);

        const tdEmail = document.createElement("td");
        tdEmail.className = "px-3 py-2.5 font-mono text-xs font-semibold text-blue-700";
        tdEmail.textContent = buildFullEmail(rec);
        tr.appendChild(tdEmail);

        const tdSchool = document.createElement("td");
        tdSchool.className = "px-3 py-2.5 text-xs font-medium text-slate-800";
        tdSchool.textContent = rec.nama_sekolah || "-";
        tr.appendChild(tdSchool);

        const tdAction = document.createElement("td");
        tdAction.className = "whitespace-nowrap px-3 py-2.5 text-right";
        const pickBtn = document.createElement("button");
        pickBtn.type = "button";
        pickBtn.disabled = state.isSubmitting;
        pickBtn.className = isSelected
          ? "min-h-[38px] rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
          : "min-h-[38px] rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100";
        pickBtn.textContent = isSelected ? "Dipilih" : "Pilih";
        pickBtn.addEventListener("click", function () {
          selectUserForSchoolEdit(rec);
        });
        tdAction.appendChild(pickBtn);
        tr.appendChild(tdAction);

        tbody.appendChild(tr);
      }

      table.appendChild(tbody);
      resultsWrap.appendChild(table);
      container.appendChild(resultsWrap);
    }

    if (state.selectedUserRecord) {
      const rec = state.selectedUserRecord;
      const currentSchoolNorm = normalizeSchoolName(rec.nama_sekolah).toUpperCase();
      const delimaSchoolNorm = normalizeSchoolName(rec.sekolah_delima).toUpperCase();

      const editorCard = document.createElement("div");
      editorCard.className = "space-y-4 rounded-xl border border-blue-200 bg-white p-4 shadow-2xs";

      const cardHeader = document.createElement("div");
      cardHeader.className = "flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3";

      const userSummary = document.createElement("div");
      userSummary.className = "space-y-1";
      const heading = document.createElement("h3");
      heading.className = "text-xs font-bold text-slate-900 sm:text-sm";
      heading.textContent = "Kemaskini Sekolah Pemilik ID: " + (rec.nama_penuh || "-");
      userSummary.appendChild(heading);

      const metaLine = document.createElement("p");
      metaLine.className = "font-mono text-xs text-blue-700";
      metaLine.textContent = buildFullEmail(rec) + " | No. KP: " + maskNoKp(rec.no_kp) + " | Kategori: " + String(rec.jenis_id || "-").toUpperCase();
      userSummary.appendChild(metaLine);
      cardHeader.appendChild(userSummary);

      const idTag = document.createElement("span");
      idTag.className = "inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-800";
      idTag.textContent = "ID #" + String(rec.id);
      cardHeader.appendChild(idTag);
      editorCard.appendChild(cardHeader);

      const currentBox = document.createElement("div");
      currentBox.className = "rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs";
      const currentLabel = document.createElement("span");
      currentLabel.className = "font-semibold text-slate-600";
      currentLabel.textContent = "Sekolah Semasa Direkodkan: ";
      currentBox.appendChild(currentLabel);
      const currentVal = document.createElement("span");
      currentVal.className = "font-bold text-slate-900";
      currentVal.textContent = rec.nama_sekolah || "-";
      currentBox.appendChild(currentVal);
      editorCard.appendChild(currentBox);

      if (rec.emel_delima || delimaSchoolNorm) {
        const delimaBox = document.createElement("div");
        delimaBox.className = "flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50/60 px-3.5 py-2.5 text-xs text-teal-900";

        const delimaInfo = document.createElement("div");
        delimaInfo.className = "space-y-0.5";
        if (rec.emel_delima) {
          const eLine = document.createElement("p");
          eLine.className = "font-mono font-semibold";
          eLine.textContent = "Emel DELIMa: " + String(rec.emel_delima).toLowerCase();
          delimaInfo.appendChild(eLine);
        }
        if (delimaSchoolNorm) {
          const sLine = document.createElement("p");
          sLine.textContent = "Sekolah Rekod DELIMa: " + delimaSchoolNorm;
          delimaInfo.appendChild(sLine);
        }
        delimaBox.appendChild(delimaInfo);

        if (delimaSchoolNorm && delimaSchoolNorm !== currentSchoolNorm) {
          const useDelimaBtn = document.createElement("button");
          useDelimaBtn.type = "button";
          useDelimaBtn.disabled = state.isSubmitting;
          useDelimaBtn.className = "min-h-[38px] rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100";
          useDelimaBtn.textContent = "Guna Sekolah DELIMa";
          useDelimaBtn.addEventListener("click", function () {
            state.userTargetSchool = delimaSchoolNorm;
            state.allowCreateNewSchool = false;
            renderWorkspace();
          });
          delimaBox.appendChild(useDelimaBtn);
        }

        editorCard.appendChild(delimaBox);
      }

      const targetWrap = document.createElement("div");
      targetWrap.className = "space-y-2";

      const targetLabel = document.createElement("label");
      targetLabel.setAttribute("for", "userTargetSchoolInput");
      targetLabel.className = "block text-xs font-semibold text-slate-800";
      targetLabel.textContent = "Nama Sekolah Baharu";
      targetWrap.appendChild(targetLabel);

      const targetInputRow = document.createElement("div");
      targetInputRow.className = "flex flex-col gap-2 sm:flex-row sm:items-center";

      const targetInput = document.createElement("input");
      targetInput.id = "userTargetSchoolInput";
      targetInput.type = "text";
      targetInput.setAttribute("list", "schoolManagerUserTargetList");
      targetInput.disabled = state.isSubmitting;
      targetInput.value = state.userTargetSchool;
      targetInput.placeholder = "Taip atau pilih nama sekolah baharu daripada senarai...";
      targetInput.className = "min-h-[44px] w-full flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20";

      const validationHintEl = document.createElement("div");
      const saveRowEl = document.createElement("div");
      saveRowEl.className = "flex flex-wrap items-center justify-end gap-2 pt-2";

      function refreshTargetValidationUI() {
        clearChildren(validationHintEl);
        clearChildren(saveRowEl);

        const normTarget = normalizeSchoolName(state.userTargetSchool).toUpperCase();
        const isSameSchool = normTarget !== "" && normTarget === currentSchoolNorm;
        const isOfficialSchool = normTarget !== "" && state.schoolsByName.has(normTarget);
        const isNewSchool = normTarget !== "" && !isSameSchool && !isOfficialSchool;

        if (!normTarget) {
          const hint = document.createElement("p");
          hint.className = "text-xs text-slate-500";
          hint.textContent = "Pilih nama sekolah destinasi daripada senarai cadangan rasmi.";
          validationHintEl.appendChild(hint);
        } else if (isSameSchool) {
          const warn = document.createElement("p");
          warn.className = "rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800";
          warn.textContent = "Nama sekolah baharu sama dengan sekolah semasa pengguna.";
          validationHintEl.appendChild(warn);
        } else if (isOfficialSchool) {
          const ok = document.createElement("p");
          ok.className = "rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800";
          ok.textContent = "Sekolah rasmi sedia ada disahkan (" + normTarget + ").";
          validationHintEl.appendChild(ok);
        } else if (isNewSchool) {
          const newBox = document.createElement("div");
          newBox.className = "space-y-2 rounded-lg border border-amber-300 bg-amber-50/80 p-3 text-xs text-amber-950";

          const newWarn = document.createElement("p");
          newWarn.className = "font-semibold";
          newWarn.textContent = "Sekolah \"" + normTarget + "\" belum wujud dalam senarai rasmi pangkalan data.";
          newBox.appendChild(newWarn);

          const checkLabel = document.createElement("label");
          checkLabel.className = "flex cursor-pointer items-start gap-2.5";
          const checkBox = document.createElement("input");
          checkBox.type = "checkbox";
          checkBox.checked = Boolean(state.allowCreateNewSchool);
          checkBox.disabled = state.isSubmitting;
          checkBox.className = "mt-0.5 h-4 w-4 shrink-0 rounded border-amber-400 text-blue-600";
          checkBox.addEventListener("change", function () {
            state.allowCreateNewSchool = Boolean(checkBox.checked);
            refreshTargetValidationUI();
          });
          checkLabel.appendChild(checkBox);

          const checkText = document.createElement("span");
          checkText.textContent = "Saya sahkan nama sekolah ini tepat dan benarkan pendaftaran sekolah baharu ke dalam senarai rasmi.";
          checkLabel.appendChild(checkText);
          newBox.appendChild(checkLabel);

          validationHintEl.appendChild(newBox);
        }

        const canSubmit = !state.isSubmitting &&
          normTarget !== "" &&
          !isSameSchool &&
          (isOfficialSchool || state.allowCreateNewSchool);

        const submitBtn = document.createElement("button");
        submitBtn.type = "button";
        submitBtn.disabled = !canSubmit;
        submitBtn.className = "min-h-[44px] rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700";
        submitBtn.textContent = state.isSubmitting
          ? "Sedang Menyimpan..."
          : "Simpan Perubahan Sekolah Pengguna";
        submitBtn.addEventListener("click", function () {
          executeUpdateUserSchoolRpc();
        });
        saveRowEl.appendChild(submitBtn);
      }

      targetInput.addEventListener("input", function () {
        const upper = String(targetInput.value || "").toUpperCase();
        if (targetInput.value !== upper) {
          const pos = targetInput.selectionStart;
          targetInput.value = upper;
          if (typeof pos === "number" && typeof targetInput.setSelectionRange === "function") {
            targetInput.setSelectionRange(pos, pos);
          }
        }
        state.userTargetSchool = targetInput.value;
        const normNow = normalizeSchoolName(state.userTargetSchool).toUpperCase();
        if (state.schoolsByName.has(normNow)) {
          state.allowCreateNewSchool = false;
        }
        refreshTargetValidationUI();
      });

      targetInputRow.appendChild(targetInput);

      if (state.userTargetSchool) {
        const clearTargetBtn = document.createElement("button");
        clearTargetBtn.type = "button";
        clearTargetBtn.disabled = state.isSubmitting;
        clearTargetBtn.className = "min-h-[44px] shrink-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100";
        clearTargetBtn.textContent = "Kosongkan";
        clearTargetBtn.addEventListener("click", function () {
          state.userTargetSchool = "";
          state.allowCreateNewSchool = false;
          renderWorkspace();
        });
        targetInputRow.appendChild(clearTargetBtn);
      }

      targetWrap.appendChild(targetInputRow);
      targetWrap.appendChild(validationHintEl);
      editorCard.appendChild(targetWrap);
      editorCard.appendChild(saveRowEl);

      refreshTargetValidationUI();
      container.appendChild(editorCard);
    }

    const bulkSchoolCard = document.createElement("div");
    bulkSchoolCard.className = "space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs";

    const bulkHeader = document.createElement("div");
    bulkHeader.className = "border-b border-slate-100 pb-3";
    const bulkTitle = document.createElement("h3");
    bulkTitle.className = "text-xs font-bold text-slate-900 sm:text-sm";
    bulkTitle.textContent = "Senarai & Pemindahan Pukal Pemilik ID Mengikut Sekolah";
    bulkHeader.appendChild(bulkTitle);
    const bulkSub = document.createElement("p");
    bulkSub.className = "mt-0.5 text-xs text-slate-600";
    bulkSub.textContent = "Pilih mana-mana sekolah (atau klik nama sekolah pada Tab 1) untuk menanda satu atau ramai pemilik ID dan memindahkan mereka ke sekolah sedia ada atau sekolah baharu.";
    bulkHeader.appendChild(bulkSub);
    bulkSchoolCard.appendChild(bulkHeader);

    const schoolPickerForm = document.createElement("form");
    schoolPickerForm.className = "flex flex-col gap-2.5 sm:flex-row sm:items-center";
    schoolPickerForm.addEventListener("submit", function (event) {
      event.preventDefault();
      loadSchoolUsersForBulkTransfer(schoolPickerInput.value, true);
    });

    const schoolPickerInput = document.createElement("input");
    schoolPickerInput.type = "text";
    schoolPickerInput.setAttribute("list", "schoolManagerUserTargetList");
    schoolPickerInput.value = state.bulkUserSchoolName;
    schoolPickerInput.disabled = state.isLoadingSchoolUsers || state.isSubmitting;
    schoolPickerInput.placeholder = "Pilih atau taip nama sekolah untuk memaparkan pemilik ID...";
    schoolPickerInput.className = "min-h-[44px] w-full flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20";
    schoolPickerInput.addEventListener("input", function () {
      const upper = String(schoolPickerInput.value || "").toUpperCase();
      if (schoolPickerInput.value !== upper) {
        const pos = schoolPickerInput.selectionStart;
        schoolPickerInput.value = upper;
        if (typeof pos === "number" && typeof schoolPickerInput.setSelectionRange === "function") {
          schoolPickerInput.setSelectionRange(pos, pos);
        }
      }
    });
    schoolPickerForm.appendChild(schoolPickerInput);

    const loadSchoolBtn = document.createElement("button");
    loadSchoolBtn.type = "submit";
    loadSchoolBtn.disabled = state.isLoadingSchoolUsers || state.isSubmitting;
    loadSchoolBtn.className = "min-h-[44px] shrink-0 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800";
    loadSchoolBtn.textContent = state.isLoadingSchoolUsers ? "Memuatkan..." : "Papar Pemilik ID Sekolah";
    schoolPickerForm.appendChild(loadSchoolBtn);

    if (state.bulkUserSchoolName) {
      const clearSchoolViewBtn = document.createElement("button");
      clearSchoolViewBtn.type = "button";
      clearSchoolViewBtn.disabled = state.isLoadingSchoolUsers || state.isSubmitting;
      clearSchoolViewBtn.className = "min-h-[44px] shrink-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100";
      clearSchoolViewBtn.textContent = "Tutup Senarai";
      clearSchoolViewBtn.addEventListener("click", function () {
        abortSchoolUsersRequest();
        state.bulkUserSchoolName = "";
        state.bulkSchoolUsers = [];
        state.selectedBulkUserIds = new Set();
        state.bulkUserFilterQuery = "";
        state.bulkUserRoleFilter = "all";
        state.bulkUserTargetSchool = "";
        state.bulkUserAllowCreateNewSchool = false;
        renderWorkspace();
      });
      schoolPickerForm.appendChild(clearSchoolViewBtn);
    }

    bulkSchoolCard.appendChild(schoolPickerForm);

    if (state.isLoadingSchoolUsers) {
      const loadingBox = document.createElement("div");
      loadingBox.className = "flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-8 text-center";
      const spin = document.createElement("div");
      spin.className = "h-6 w-6 animate-spin rounded-full border-2 border-blue-600 border-t-transparent";
      loadingBox.appendChild(spin);
      const lbl = document.createElement("p");
      lbl.className = "mt-2.5 text-xs font-medium text-slate-600";
      lbl.textContent = "Memuatkan senarai pemilik ID bagi " + state.bulkUserSchoolName + "...";
      loadingBox.appendChild(lbl);
      bulkSchoolCard.appendChild(loadingBox);
    } else if (state.bulkUserSchoolName && state.bulkSchoolUsers.length > 0) {
      let pindahDelimaCount = 0;
      for (let i = 0; i < state.bulkSchoolUsers.length; i += 1) {
        const u = state.bulkSchoolUsers[i];
        if (String(u.status_padanan_delima || "").toUpperCase() === "PINDAH_SEKOLAH") {
          pindahDelimaCount += 1;
        }
      }

      const filterRow = document.createElement("div");
      filterRow.className = "flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between";

      const filterInput = document.createElement("input");
      filterInput.type = "search";
      filterInput.setAttribute("data-role", "bulk-user-filter-input");
      filterInput.value = state.bulkUserFilterQuery;
      filterInput.disabled = state.isSubmitting;
      filterInput.placeholder = "Tapis ID, nama penuh, No. KP, username atau DELIMa...";
      filterInput.className = "min-h-[42px] w-full flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none sm:text-sm";
      filterInput.addEventListener("input", function () {
        state.bulkUserFilterQuery = filterInput.value || "";
        renderWorkspace();
      });
      filterRow.appendChild(filterInput);

      const roleSelect = document.createElement("select");
      roleSelect.setAttribute("data-role", "bulk-user-role-select");
      roleSelect.disabled = state.isSubmitting;
      roleSelect.className = "min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none";
      const roleOpts = [
        { value: "all", label: "Semua ID (" + formatNumber(state.bulkSchoolUsers.length) + ")" },
        { value: "guru", label: "Guru Sahaja" },
        { value: "pelajar", label: "Pelajar Sahaja" },
        { value: "pindah_delima", label: "Pindah DELIMa (" + formatNumber(pindahDelimaCount) + ")" },
        { value: "sudah_maklum", label: "Sudah Maklum" },
        { value: "belum_maklum", label: "Belum Maklum" },
        { value: "selected", label: "Ditanda (" + formatNumber(state.selectedBulkUserIds.size) + ")" }
      ];
      for (let r = 0; r < roleOpts.length; r += 1) {
        const opt = document.createElement("option");
        opt.value = roleOpts[r].value;
        opt.textContent = roleOpts[r].label;
        if (state.bulkUserRoleFilter === roleOpts[r].value) {
          opt.selected = true;
        }
        roleSelect.appendChild(opt);
      }
      roleSelect.addEventListener("change", function () {
        state.bulkUserRoleFilter = roleSelect.value;
        renderWorkspace();
      });
      filterRow.appendChild(roleSelect);
      bulkSchoolCard.appendChild(filterRow);

      const filteredUsers = getFilteredBulkSchoolUsers();

      const selectToolsBar = document.createElement("div");
      selectToolsBar.className = "flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs";

      const countInfo = document.createElement("span");
      countInfo.setAttribute("data-role", "bulk-user-count-info");
      countInfo.className = "font-semibold text-slate-700";
      countInfo.textContent = "Paparan: " + formatNumber(filteredUsers.length) + " / " + formatNumber(state.bulkSchoolUsers.length) +
        " ID | Ditanda: " + formatNumber(state.selectedBulkUserIds.size);
      selectToolsBar.appendChild(countInfo);

      const quickBtns = document.createElement("div");
      quickBtns.className = "flex flex-wrap items-center gap-1.5";

      const btnSelectAll = document.createElement("button");
      btnSelectAll.type = "button";
      btnSelectAll.disabled = state.isSubmitting || filteredUsers.length === 0;
      btnSelectAll.className = "min-h-[34px] rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100";
      btnSelectAll.textContent = "Tanda Semua Ditapis";
      btnSelectAll.addEventListener("click", function () {
        for (let i = 0; i < filteredUsers.length; i += 1) {
          state.selectedBulkUserIds.add(filteredUsers[i].id);
        }
        syncBulkSelectionUI();
      });
      quickBtns.appendChild(btnSelectAll);

      if (pindahDelimaCount > 0) {
        const btnSelectPindah = document.createElement("button");
        btnSelectPindah.type = "button";
        btnSelectPindah.disabled = state.isSubmitting;
        btnSelectPindah.className = "min-h-[34px] rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100";
        btnSelectPindah.textContent = "Tanda Pindah DELIMa (" + formatNumber(pindahDelimaCount) + ")";
        btnSelectPindah.addEventListener("click", function () {
          for (let i = 0; i < state.bulkSchoolUsers.length; i += 1) {
            if (String(state.bulkSchoolUsers[i].status_padanan_delima || "").toUpperCase() === "PINDAH_SEKOLAH") {
              state.selectedBulkUserIds.add(state.bulkSchoolUsers[i].id);
            }
          }
          syncBulkSelectionUI();
        });
        quickBtns.appendChild(btnSelectPindah);
      }

      const btnUnselectAll = document.createElement("button");
      btnUnselectAll.type = "button";
      btnUnselectAll.setAttribute("data-role", "bulk-user-unselect-btn");
      btnUnselectAll.disabled = state.isSubmitting;
      btnUnselectAll.className = state.selectedBulkUserIds.size > 0
        ? "min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        : "hidden min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100";
      btnUnselectAll.textContent = "Nyahpilih Semua";
      btnUnselectAll.addEventListener("click", function () {
        state.selectedBulkUserIds.clear();
        syncBulkSelectionUI();
      });
      quickBtns.appendChild(btnUnselectAll);

      selectToolsBar.appendChild(quickBtns);
      bulkSchoolCard.appendChild(selectToolsBar);

      if (filteredUsers.length === 0) {
        const noMatchBox = document.createElement("div");
        noMatchBox.className = "rounded-xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs font-medium text-slate-600";
        noMatchBox.textContent = "Tiada pemilik ID sepadan dengan tapisan semasa.";
        bulkSchoolCard.appendChild(noMatchBox);
      } else {
        const tableWrap = document.createElement("div");
        tableWrap.setAttribute("data-role", "bulk-school-users-table-wrap");
        tableWrap.className = "max-h-[400px] overflow-auto rounded-xl border border-slate-200";

        const table = document.createElement("table");
        table.className = "min-w-full divide-y divide-slate-200 text-left text-xs";

        const thead = document.createElement("thead");
        thead.className = "sticky top-0 z-10 bg-slate-50 text-slate-600";
        const hRow = document.createElement("tr");

        const thCheck = document.createElement("th");
        thCheck.scope = "col";
        thCheck.className = "w-11 px-3 py-2.5";
        const masterCb = document.createElement("input");
        masterCb.type = "checkbox";
        masterCb.setAttribute("data-role", "bulk-user-master-cb");
        masterCb.disabled = state.isSubmitting;
        masterCb.setAttribute("aria-label", "Tanda atau nyahpilih semua pemilik ID yang dipaparkan");
        let visibleCheckedCount = 0;
        for (let i = 0; i < filteredUsers.length; i += 1) {
          if (state.selectedBulkUserIds.has(filteredUsers[i].id)) {
            visibleCheckedCount += 1;
          }
        }
        masterCb.checked = filteredUsers.length > 0 && visibleCheckedCount === filteredUsers.length;
        masterCb.indeterminate = visibleCheckedCount > 0 && visibleCheckedCount < filteredUsers.length;
        masterCb.addEventListener("change", function () {
          const shouldCheck = Boolean(masterCb.checked);
          for (let i = 0; i < filteredUsers.length; i += 1) {
            toggleBulkUserSelection(filteredUsers[i].id, shouldCheck);
          }
          syncBulkSelectionUI();
        });
        thCheck.appendChild(masterCb);
        hRow.appendChild(thCheck);

        const colHeads = [
          { text: "ID", cls: "w-16 px-3 py-2.5 font-semibold" },
          { text: "Nama Penuh", cls: "min-w-[170px] px-3 py-2.5 font-semibold" },
          { text: "No. KP", cls: "whitespace-nowrap px-3 py-2.5 font-semibold" },
          { text: "Emel @melaka.my", cls: "min-w-[170px] px-3 py-2.5 font-semibold" },
          { text: "Rekod DELIMa", cls: "min-w-[190px] px-3 py-2.5 font-semibold" },
          { text: "Status", cls: "whitespace-nowrap px-3 py-2.5 font-semibold" }
        ];
        for (let c = 0; c < colHeads.length; c += 1) {
          const th = document.createElement("th");
          th.scope = "col";
          th.className = colHeads[c].cls;
          th.textContent = colHeads[c].text;
          hRow.appendChild(th);
        }
        thead.appendChild(hRow);
        table.appendChild(thead);

        const tbody = document.createElement("tbody");
        tbody.className = "divide-y divide-slate-100 bg-white";
        const frag = document.createDocumentFragment();

        for (let i = 0; i < filteredUsers.length; i += 1) {
          const u = filteredUsers[i];
          const isChecked = state.selectedBulkUserIds.has(u.id);

          const tr = document.createElement("tr");
          tr.setAttribute("data-bulk-user-id", String(u.id));
          tr.className = isChecked ? "cursor-pointer bg-blue-50/70" : "cursor-pointer hover:bg-slate-50";
          tr.addEventListener("click", function () {
            if (state.isSubmitting) {
              return;
            }
            toggleBulkUserSelection(u.id);
            syncBulkSelectionUI();
          });

          const tdCb = document.createElement("td");
          tdCb.className = "px-3 py-2.5";
          const rowCb = document.createElement("input");
          rowCb.type = "checkbox";
          rowCb.setAttribute("data-role", "bulk-user-row-cb");
          rowCb.checked = isChecked;
          rowCb.disabled = state.isSubmitting;
          rowCb.setAttribute("aria-label", "Pilih " + (u.nama_penuh || u.username || String(u.id)));
          rowCb.addEventListener("click", function (event) {
            event.stopPropagation();
          });
          rowCb.addEventListener("change", function () {
            toggleBulkUserSelection(u.id, Boolean(rowCb.checked));
            syncBulkSelectionUI();
          });
          tdCb.appendChild(rowCb);
          tr.appendChild(tdCb);

          const tdId = document.createElement("td");
          tdId.className = "whitespace-nowrap px-3 py-2.5 font-mono font-bold text-slate-700";
          tdId.textContent = "#" + String(u.id);
          tr.appendChild(tdId);

          const tdName = document.createElement("td");
          tdName.className = "px-3 py-2.5";
          const nameP = document.createElement("p");
          nameP.className = "font-semibold text-slate-900";
          nameP.textContent = u.nama_penuh || "-";
          tdName.appendChild(nameP);
          const roleVal = String(u.jenis_id || "PENGGUNA").toUpperCase();
          const roleBadge = document.createElement("span");
          roleBadge.className = roleVal === "GURU"
            ? "mt-0.5 inline-flex items-center rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700"
            : "mt-0.5 inline-flex items-center rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700";
          roleBadge.textContent = roleVal;
          tdName.appendChild(roleBadge);
          tr.appendChild(tdName);

          const tdKp = document.createElement("td");
          tdKp.className = "whitespace-nowrap px-3 py-2.5 font-mono text-slate-700";
          tdKp.textContent = maskNoKp(u.no_kp);
          tr.appendChild(tdKp);

          const tdEmail = document.createElement("td");
          tdEmail.className = "px-3 py-2.5 font-mono font-semibold text-blue-700";
          tdEmail.textContent = buildFullEmail(u);
          tr.appendChild(tdEmail);

          const tdDelima = document.createElement("td");
          tdDelima.className = "px-3 py-2.5";
          const dStatus = String(u.status_padanan_delima || "TIADA").toUpperCase();
          const dSchool = u.sekolah_delima ? String(u.sekolah_delima).trim() : "";
          if (u.emel_delima) {
            const dMail = document.createElement("p");
            dMail.className = "font-mono font-semibold text-teal-700";
            dMail.textContent = String(u.emel_delima).toLowerCase();
            tdDelima.appendChild(dMail);
            if (dStatus === "PINDAH_SEKOLAH") {
              const pBadge = document.createElement("span");
              pBadge.className = "mt-0.5 inline-flex items-center rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800";
              pBadge.textContent = dSchool ? "Pindah: " + dSchool : "Pindah Sekolah";
              tdDelima.appendChild(pBadge);
            } else if (dSchool) {
              const dSub = document.createElement("p");
              dSub.className = "mt-0.5 text-[11px] text-slate-500";
              dSub.textContent = dSchool;
              tdDelima.appendChild(dSub);
            }
          } else {
            const noDelima = document.createElement("span");
            noDelima.className = "text-slate-400";
            noDelima.textContent = "-";
            tdDelima.appendChild(noDelima);
          }
          tr.appendChild(tdDelima);

          const tdStat = document.createElement("td");
          tdStat.className = "whitespace-nowrap px-3 py-2.5";
          if (u.sudah_maklum) {
            const okSpan = document.createElement("span");
            okSpan.className = "font-semibold text-emerald-700";
            okSpan.textContent = formatTimestamp(u.tarikh_maklum);
            tdStat.appendChild(okSpan);
          } else {
            const waitSpan = document.createElement("span");
            waitSpan.className = "inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800";
            waitSpan.textContent = "Belum Maklum";
            tdStat.appendChild(waitSpan);
          }
          tr.appendChild(tdStat);

          frag.appendChild(tr);
        }

        tbody.appendChild(frag);
        table.appendChild(tbody);
        tableWrap.appendChild(table);
        bulkSchoolCard.appendChild(tableWrap);
      }

      const transferSlot = document.createElement("div");
      transferSlot.setAttribute("data-role", "bulk-user-transfer-slot");
      renderBulkTransferSlot(transferSlot);
      bulkSchoolCard.appendChild(transferSlot);
    }

    container.appendChild(bulkSchoolCard);
  }

  function renderWorkspace() {
    if (!dom.body || !state.isAdminEnabled) {
      return;
    }
    const prevWindowScrollY = typeof window.scrollY === "number" ? window.scrollY : 0;
    const prevTableWrap = dom.body.querySelector('[data-role="bulk-school-users-table-wrap"]');
    const prevTableScrollTop = prevTableWrap ? prevTableWrap.scrollTop : 0;
    const activeEl = document.activeElement;
    const wasBulkFilterFocused = Boolean(
      activeEl && activeEl.getAttribute && activeEl.getAttribute("data-role") === "bulk-user-filter-input"
    );
    const filterSelStart = wasBulkFilterFocused && typeof activeEl.selectionStart === "number" ? activeEl.selectionStart : null;
    const filterSelEnd = wasBulkFilterFocused && typeof activeEl.selectionEnd === "number" ? activeEl.selectionEnd : null;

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

    const delimaSuggestions = getDelimaSuggestionSchools();
    const delimaBadge = document.createElement("span");
    delimaBadge.className = delimaSuggestions.length > 0
      ? "inline-flex items-center rounded-full bg-amber-100 px-3 py-1 font-semibold text-amber-900"
      : "inline-flex items-center rounded-full bg-teal-100 px-3 py-1 font-semibold text-teal-800";
    delimaBadge.textContent = delimaSuggestions.length > 0
      ? "Belum Selaras DELIMa: " + formatNumber(delimaSuggestions.length)
      : "Selaras DELIMa";
    badgesWrap.appendChild(delimaBadge);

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

    if (delimaSuggestions.length > 0) {
      const btnApplyDelima = document.createElement("button");
      btnApplyDelima.type = "button";
      btnApplyDelima.disabled = state.isSubmitting;
      btnApplyDelima.className = "min-h-[38px] rounded-xl border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100";
      btnApplyDelima.textContent = "Auto-Isi " + formatNumber(delimaSuggestions.length) + " Cadangan DELIMa";
      btnApplyDelima.addEventListener("click", function () {
        const applied = applyAllDelimaSuggestionsToDraft();
        if (applied > 0) {
          state.activeTab = "table";
          state.previewMode = "bulk_rename";
          state.previewItems = getPendingTableMappings();
          renderWorkspace();
          renderFeedback(
            "info",
            formatNumber(applied) + " cadangan nama sekolah DELIMa telah diisi ke dalam draf.",
            ["Semak jadual pratonton di bawah dan klik 'Sahkan & Laksanakan Kemaskini Pukal' untuk menyimpan."]
          );
        }
      });
      toolsWrap.appendChild(btnApplyDelima);
    }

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

    const tabUserBtn = document.createElement("button");
    tabUserBtn.type = "button";
    tabUserBtn.className = state.activeTab === "user_school"
      ? "min-h-[40px] rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
      : "min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100";
    tabUserBtn.textContent = "3. Kemaskini Sekolah Pemilik ID";
    tabUserBtn.addEventListener("click", function () {
      state.activeTab = "user_school";
      state.previewItems = [];
      state.previewMode = "";
      renderWorkspace();
    });
    tabsRow.appendChild(tabUserBtn);

    dom.body.appendChild(tabsRow);

    renderPreviewPanel(dom.body);

    if (state.activeTab === "user_school") {
      renderUserSchoolTab(dom.body);
    } else if (state.activeTab === "bulk") {
      renderBulkMappingTab(dom.body);
    } else {
      renderTableTab(dom.body);
    }

    const nextTableWrap = dom.body.querySelector('[data-role="bulk-school-users-table-wrap"]');
    if (nextTableWrap && prevTableScrollTop > 0) {
      nextTableWrap.scrollTop = prevTableScrollTop;
    }
    if (wasBulkFilterFocused) {
      const nextFilterInput = dom.body.querySelector('[data-role="bulk-user-filter-input"]');
      if (nextFilterInput) {
        nextFilterInput.focus({ preventScroll: true });
        if (filterSelStart !== null && filterSelEnd !== null && typeof nextFilterInput.setSelectionRange === "function") {
          nextFilterInput.setSelectionRange(filterSelStart, filterSelEnd);
        }
      }
    }
    if (prevWindowScrollY > 0 && Math.abs(window.scrollY - prevWindowScrollY) > 2) {
      window.scrollTo(0, prevWindowScrollY);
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

      let delimaRpcCall = supabase.rpc("meldotmy_admin_senarai_sekolah_delima");
      if (typeof delimaRpcCall.abortSignal === "function") {
        delimaRpcCall = delimaRpcCall.abortSignal(controller.signal);
      }

      const results = await Promise.all([
        Promise.resolve(rpcCall),
        Promise.resolve(delimaRpcCall).catch(function () {
          return { data: [], error: null };
        })
      ]);
      const response = results[0];
      const delimaResponse = results[1];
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

      const delimaRows = delimaResponse && !delimaResponse.error && Array.isArray(delimaResponse.data)
        ? delimaResponse.data
        : [];
      state.delimaSchools = delimaRows;
      state.delimaSchoolsByName = new Map();
      for (let i = 0; i < delimaRows.length; i += 1) {
        if (delimaRows[i] && delimaRows[i].nama_sekolah) {
          const dKey = normalizeSchoolName(delimaRows[i].nama_sekolah).toUpperCase();
          if (dKey) {
            state.delimaSchoolsByName.set(dKey, delimaRows[i]);
          }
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

  async function openUserSchoolEditor(prefillQuery) {
    const allowed = await verifyAdminSessionActive();
    if (!allowed) {
      return;
    }

    if (dom.panel && dom.panel.classList.contains("hidden")) {
      dom.panel.classList.remove("hidden");
    }
    if (dom.btnToggle) {
      dom.btnToggle.setAttribute("aria-expanded", "true");
      dom.btnToggle.textContent = "Tutup Utiliti Sekolah";
    }

    state.activeTab = "user_school";
    state.previewItems = [];
    state.previewMode = "";
    renderFeedback("", "", []);

    if (state.schools.length === 0) {
      await loadSchoolsAudit(false);
    } else {
      renderWorkspace();
    }

    if (dom.section && typeof dom.section.scrollIntoView === "function") {
      dom.section.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    const queryStr = String(prefillQuery || "").trim();
    if (queryStr) {
      await searchIndividualUsers(queryStr);
    }
  }

  async function openSchoolUsersTransfer(namaSekolah) {
    const allowed = await verifyAdminSessionActive();
    if (!allowed) {
      return;
    }

    if (dom.panel && dom.panel.classList.contains("hidden")) {
      dom.panel.classList.remove("hidden");
    }
    if (dom.btnToggle) {
      dom.btnToggle.setAttribute("aria-expanded", "true");
      dom.btnToggle.textContent = "Tutup Utiliti Sekolah";
    }

    state.activeTab = "user_school";
    state.previewItems = [];
    state.previewMode = "";

    if (state.schools.length === 0) {
      await loadSchoolsAudit(false);
    }

    if (dom.section && typeof dom.section.scrollIntoView === "function") {
      dom.section.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    await loadSchoolUsersForBulkTransfer(namaSekolah, true);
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
    openUserSchoolEditor: openUserSchoolEditor,
    openSchoolUsersTransfer: openSchoolUsersTransfer,
    isBusy: function () {
      return state.isLoading || state.isSubmitting;
    }
  });

  window.SchoolManager = api;
})();