import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Eye,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  X
} from "lucide-react";
import { envReady, getSupabase, verifySuperAdminServer } from "../lib/config";
import {
  escapeCsvCell,
  formatNumber,
  normalizeSchoolName,
  triggerCsvDownload,
  writeTextToClipboard
} from "../lib/formatters";
import { invalidateStore } from "../lib/idb-cache";
import { SchoolTableTab } from "./SchoolTableTab";
import { SchoolUserTransferTab } from "./SchoolUserTransferTab";

const STATUS_STYLES = Object.freeze({
  info: {
    box: "border-blue-200/90 bg-blue-50/90 text-blue-900 dark:border-blue-800/80 dark:bg-blue-950/50 dark:text-blue-200",
    Icon: Info
  },
  success: {
    box: "border-emerald-200/90 bg-emerald-50/90 text-emerald-900 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-200",
    Icon: CheckCircle2
  },
  warning: {
    box: "border-amber-200/90 bg-amber-50/90 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200",
    Icon: AlertTriangle
  },
  error: {
    box: "border-red-200/90 bg-red-50/90 text-red-900 dark:border-red-800/80 dark:bg-red-950/50 dark:text-red-200",
    Icon: AlertCircle
  }
});

function buildSchoolsMap(rows) {
  const map = new Map();
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (row && row.nama_sekolah) {
      map.set(String(row.nama_sekolah), row);
    }
  }
  return map;
}

function computePendingMappings(draftEditsMap, schoolsMap) {
  const items = [];
  draftEditsMap.forEach((rawTarget, oldName) => {
    const normalizedNew = normalizeSchoolName(rawTarget);
    if (normalizedNew && normalizedNew !== oldName && schoolsMap.has(oldName)) {
      const sourceObj = schoolsMap.get(oldName);
      const targetExists = schoolsMap.has(normalizedNew);
      items.push({
        nama_lama: oldName,
        nama_baharu: normalizedNew,
        action_type: targetExists ? "GABUNG" : "TUKAR_NAMA",
        affected_users: Number(sourceObj ? sourceObj.jumlah_pengguna : 0)
      });
    }
  });
  items.sort((a, b) => a.nama_lama.localeCompare(b.nama_lama, "ms"));
  return items;
}

function getDelimaSuggestions(rows) {
  const list = [];
  for (let i = 0; i < rows.length; i += 1) {
    const s = rows[i];
    const origName = String(s?.nama_sekolah || "");
    const status = String(s?.status_padanan_delima || "").toUpperCase();
    const candidate = normalizeSchoolName(s?.sekolah_delima_cadangan).toUpperCase();
    if (status === "CADANGAN_DELIMA" && candidate && candidate !== origName) {
      list.push(s);
    }
  }
  return list;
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

function parseBulkMappingsText(rawText, schoolsMap) {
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
      errors.push(`Baris ${lineNo}: ${err.message}`);
      continue;
    }

    if (cells.length < 2) {
      errors.push(`Baris ${lineNo}: Mesti mengandungi 2 lajur dipisahkan koma (nama_lama,nama_baharu).`);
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
      errors.push(`Baris ${lineNo}: nama_lama atau nama_baharu tidak boleh kosong.`);
      continue;
    }

    if (oldName === newName) {
      errors.push(`Baris ${lineNo}: nama_baharu sama dengan nama_lama (${oldName}).`);
      continue;
    }

    if (seenOld.has(oldName)) {
      errors.push(`Baris ${lineNo}: Pendua nama_lama dikesan (${oldName}).`);
      continue;
    }
    seenOld.add(oldName);

    if (!schoolsMap.has(oldName)) {
      errors.push(`Baris ${lineNo}: Sekolah asal '${oldName}' tiada dalam pangkalan data.`);
      continue;
    }

    const sourceObj = schoolsMap.get(oldName);
    const targetExists = schoolsMap.has(newName);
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

function getEmailDisplay(record) {
  if (record && typeof record.emel === "string" && record.emel.includes("@")) {
    return record.emel.trim().toLowerCase();
  }
  const uname = record?.username ? String(record.username).trim().toLowerCase() : "";
  return uname ? `${uname}@melaka.my` : "-";
}

function LoadingAuditBox() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/75 px-4 py-10 text-center dark:border-slate-700/80 dark:bg-slate-800/45"
    >
      <Loader2
        className="h-7 w-7 text-blue-600 motion-safe:animate-spin dark:text-blue-400"
        aria-hidden="true"
      />
      <p className="text-xs font-medium text-slate-600 dark:text-slate-300 sm:text-sm">
        Memuatkan senarai lengkap sekolah dan statistik pengguna...
      </p>
      <div aria-hidden="true" className="w-full max-w-md space-y-2 pt-1">
        <div className="h-3.5 w-full rounded bg-slate-200/75 motion-safe:skeleton-shimmer dark:bg-slate-700/60" />
        <div className="mx-auto h-3.5 w-3/4 rounded bg-slate-200/60 motion-safe:skeleton-shimmer dark:bg-slate-700/45" />
      </div>
    </div>
  );
}

export const SchoolManagerPanel = forwardRef(function SchoolManagerPanel(
  {
    isAdmin = false,
    refreshSignal = 0,
    onSchoolsUpdated,
    onAdminInvalidated
  },
  ref
) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState("table");

  const [schools, setSchools] = useState([]);
  const [delimaSchools, setDelimaSchools] = useState([]);
  const [draftEdits, setDraftEdits] = useState(() => new Map());
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState("all");

  const [previewItems, setPreviewItems] = useState([]);
  const [previewMode, setPreviewMode] = useState("");
  const [bulkTextValue, setBulkTextValue] = useState("");

  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [userSearchResults, setUserSearchResults] = useState([]);
  const [selectedUserRecord, setSelectedUserRecord] = useState(null);
  const [userTargetSchool, setUserTargetSchool] = useState("");
  const [allowCreateNewSchool, setAllowCreateNewSchool] = useState(false);
  const [isSearchingUser, setIsSearchingUser] = useState(false);

  const [bulkUserSchoolName, setBulkUserSchoolName] = useState("");
  const [bulkSchoolUsers, setBulkSchoolUsers] = useState([]);
  const [selectedBulkUserIds, setSelectedBulkUserIds] = useState(() => new Set());
  const [bulkUserFilterQuery, setBulkUserFilterQuery] = useState("");
  const [bulkUserRoleFilter, setBulkUserRoleFilter] = useState("all");
  const [bulkUserTargetSchool, setBulkUserTargetSchool] = useState("");
  const [bulkUserAllowCreateNewSchool, setBulkUserAllowCreateNewSchool] = useState(false);
  const [isLoadingSchoolUsers, setIsLoadingSchoolUsers] = useState(false);

  const [feedback, setFeedback] = useState(null);

  const sectionRef = useRef(null);
  const bulkFileInputRef = useRef(null);
  const mountedRef = useRef(true);
  const isAdminRef = useRef(isAdmin);
  const isExpandedRef = useRef(isExpanded);
  const isLoadingRef = useRef(isLoading);
  const isSubmittingRef = useRef(isSubmitting);
  const isSearchingUserRef = useRef(isSearchingUser);
  const schoolsRef = useRef(schools);
  const lastRefreshSignalRef = useRef(refreshSignal);

  const auditAbortRef = useRef(null);
  const auditReqIdRef = useRef(0);
  const userSearchAbortRef = useRef(null);
  const userSearchReqIdRef = useRef(0);
  const schoolUsersAbortRef = useRef(null);
  const schoolUsersReqIdRef = useRef(0);

  const onSchoolsUpdatedRef = useRef(onSchoolsUpdated);
  const onAdminInvalidatedRef = useRef(onAdminInvalidated);

  const headingId = useId();
  const panelId = useId();
  const bulkFileInputId = useId();
  const bulkTextareaId = useId();

  useEffect(() => {
    isAdminRef.current = isAdmin;
    isExpandedRef.current = isExpanded;
    isLoadingRef.current = isLoading;
    isSubmittingRef.current = isSubmitting;
    isSearchingUserRef.current = isSearchingUser;
    schoolsRef.current = schools;
    onSchoolsUpdatedRef.current = onSchoolsUpdated;
    onAdminInvalidatedRef.current = onAdminInvalidated;
  }, [
    isAdmin,
    isExpanded,
    isLoading,
    isSubmitting,
    isSearchingUser,
    schools,
    onSchoolsUpdated,
    onAdminInvalidated
  ]);

  const abortAllRequests = useCallback(() => {
    if (auditAbortRef.current) {
      auditAbortRef.current.abort();
      auditAbortRef.current = null;
    }
    auditReqIdRef.current += 1;

    if (userSearchAbortRef.current) {
      userSearchAbortRef.current.abort();
      userSearchAbortRef.current = null;
    }
    userSearchReqIdRef.current += 1;

    if (schoolUsersAbortRef.current) {
      schoolUsersAbortRef.current.abort();
      schoolUsersAbortRef.current = null;
    }
    schoolUsersReqIdRef.current += 1;
  }, []);

  const resetAllState = useCallback(() => {
    abortAllRequests();
    setIsLoading(false);
    setIsSubmitting(false);
    setActiveTab("table");
    setSchools([]);
    setDelimaSchools([]);
    setDraftEdits(new Map());
    setSearchQuery("");
    setFilterMode("all");
    setPreviewItems([]);
    setPreviewMode("");
    setBulkTextValue("");
    setUserSearchQuery("");
    setUserSearchResults([]);
    setSelectedUserRecord(null);
    setUserTargetSchool("");
    setAllowCreateNewSchool(false);
    setIsSearchingUser(false);
    setBulkUserSchoolName("");
    setBulkSchoolUsers([]);
    setSelectedBulkUserIds(new Set());
    setBulkUserFilterQuery("");
    setBulkUserRoleFilter("all");
    setBulkUserTargetSchool("");
    setBulkUserAllowCreateNewSchool(false);
    setIsLoadingSchoolUsers(false);
    setFeedback(null);
    if (bulkFileInputRef.current) {
      bulkFileInputRef.current.value = "";
    }
  }, [abortAllRequests]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortAllRequests();
    };
  }, [abortAllRequests]);

  useEffect(() => {
    if (!isAdmin) {
      resetAllState();
      setIsExpanded(false);
    }
  }, [isAdmin, resetAllState]);

  const showFeedback = useCallback((type, title, details = []) => {
    if (!title) {
      setFeedback(null);
      return;
    }
    setFeedback({
      type: type || "info",
      title,
      details: Array.isArray(details) ? details : []
    });
  }, []);

  const verifyAdminSessionActive = useCallback(async () => {
    if (!isAdminRef.current) {
      return false;
    }
    try {
      const adminUser = await verifySuperAdminServer();
      if (!adminUser) {
        if (mountedRef.current) {
          resetAllState();
          setIsExpanded(false);
        }
        onAdminInvalidatedRef.current?.();
        return false;
      }
      return true;
    } catch {
      if (mountedRef.current) {
        resetAllState();
        setIsExpanded(false);
      }
      onAdminInvalidatedRef.current?.();
      return false;
    }
  }, [resetAllState]);

  const notifyExternalRefresh = useCallback(async () => {
    let refreshWarning = "";
    try {
      await invalidateStore("meldotmy_sekolah");
      await invalidateStore("meldotmy_stats");
    } catch {
      refreshWarning = "Cache tempatan gagal dibersihkan sepenuhnya.";
    }
    if (typeof onSchoolsUpdatedRef.current === "function") {
      try {
        await onSchoolsUpdatedRef.current();
      } catch {
        refreshWarning = "Data telah disimpan, tetapi penyegaran papan pemuka gagal. Sila klik Segar Semula.";
      }
    }
    return refreshWarning;
  }, []);

  const scrollToSection = useCallback(() => {
    if (!sectionRef.current || typeof sectionRef.current.scrollIntoView !== "function") {
      return;
    }
    const prefersReduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    sectionRef.current.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      block: "start"
    });
  }, []);

  const loadSchoolsAudit = useCallback(async (clearNotice = false) => {
    const allowed = await verifyAdminSessionActive();
    if (!allowed || !mountedRef.current) {
      return false;
    }

    if (auditAbortRef.current) {
      auditAbortRef.current.abort();
    }
    const controller = new AbortController();
    auditAbortRef.current = controller;
    auditReqIdRef.current += 1;
    const reqId = auditReqIdRef.current;

    setIsLoading(true);
    if (clearNotice) {
      setFeedback(null);
    }

    try {
      await envReady;
      if (controller.signal.aborted || !mountedRef.current || reqId !== auditReqIdRef.current) {
        return false;
      }

      const supabase = await getSupabase();
      let rpcCall = supabase.rpc("meldotmy_admin_senarai_sekolah_lengkap");
      if (typeof rpcCall.abortSignal === "function") {
        rpcCall = rpcCall.abortSignal(controller.signal);
      }

      let delimaRpcCall = supabase.rpc("meldotmy_admin_senarai_sekolah_delima");
      if (typeof delimaRpcCall.abortSignal === "function") {
        delimaRpcCall = delimaRpcCall.abortSignal(controller.signal);
      }

      const [response, delimaResponse] = await Promise.all([
        Promise.resolve(rpcCall),
        Promise.resolve(delimaRpcCall).catch(() => ({ data: [], error: null }))
      ]);

      if (controller.signal.aborted || !mountedRef.current || reqId !== auditReqIdRef.current) {
        return false;
      }

      if (response.error) {
        throw new Error(response.error.message);
      }

      const rows = Array.isArray(response.data) ? response.data : [];
      const delimaRows =
        delimaResponse && !delimaResponse.error && Array.isArray(delimaResponse.data)
          ? delimaResponse.data
          : [];

      setSchools(rows);
      setDelimaSchools(delimaRows);
      return true;
    } catch (err) {
      if (
        err?.name === "AbortError" ||
        controller.signal.aborted ||
        !mountedRef.current ||
        reqId !== auditReqIdRef.current
      ) {
        return false;
      }
      setSchools([]);
      setDelimaSchools([]);
      showFeedback(
        "error",
        "Gagal mendapatkan senarai sekolah daripada pangkalan data.",
        [err?.message || "Ralat tidak diketahui."]
      );
      return false;
    } finally {
      if (auditAbortRef.current === controller) {
        auditAbortRef.current = null;
        if (mountedRef.current) {
          setIsLoading(false);
        }
      }
    }
  }, [showFeedback, verifyAdminSessionActive]);

  const searchIndividualUsers = useCallback(async (rawQuery) => {
    if (isSearchingUserRef.current) {
      return;
    }
    const allowed = await verifyAdminSessionActive();
    if (!allowed || !mountedRef.current) {
      return;
    }

    const trimmed = String(rawQuery || "").trim();
    setUserSearchQuery(trimmed);

    if (trimmed.length < 2) {
      showFeedback(
        "warning",
        "Kata kunci carian terlalu pendek.",
        ["Sila masukkan sekurang-kurangnya 2 aksara (username, emel @melaka.my, No. KP atau nama penuh)."]
      );
      return;
    }

    if (userSearchAbortRef.current) {
      userSearchAbortRef.current.abort();
    }
    const controller = new AbortController();
    userSearchAbortRef.current = controller;
    userSearchReqIdRef.current += 1;
    const reqId = userSearchReqIdRef.current;

    setIsSearchingUser(true);
    setFeedback(null);

    try {
      await envReady;
      if (controller.signal.aborted || !mountedRef.current || reqId !== userSearchReqIdRef.current) {
        return;
      }

      const supabase = await getSupabase();
      let rpcCall = supabase.rpc("meldotmy_admin_cari_pengguna_individu", {
        p_query: trimmed
      });
      if (typeof rpcCall.abortSignal === "function") {
        rpcCall = rpcCall.abortSignal(controller.signal);
      }

      const response = await rpcCall;
      if (controller.signal.aborted || !mountedRef.current || reqId !== userSearchReqIdRef.current) {
        return;
      }
      if (response.error) {
        throw new Error(response.error.message);
      }

      const rows = Array.isArray(response.data) ? response.data : [];
      setUserSearchResults(rows);
      setSelectedUserRecord(rows.length === 1 ? rows[0] : null);
      setUserTargetSchool("");
      setAllowCreateNewSchool(false);

      if (rows.length === 0) {
        showFeedback(
          "warning",
          `Tiada pemilik ID emel ditemui bagi carian "${trimmed}".`,
          ["Sila semak semula ejaan username, alamat emel @melaka.my, No. KP atau nama penuh."]
        );
      }
    } catch (err) {
      if (
        err?.name === "AbortError" ||
        controller.signal.aborted ||
        !mountedRef.current ||
        reqId !== userSearchReqIdRef.current
      ) {
        return;
      }
      setUserSearchResults([]);
      setSelectedUserRecord(null);
      showFeedback(
        "error",
        "Carian pemilik ID emel gagal.",
        [err?.message || "Ralat pangkalan data."]
      );
    } finally {
      if (userSearchAbortRef.current === controller) {
        userSearchAbortRef.current = null;
        if (mountedRef.current) {
          setIsSearchingUser(false);
        }
      }
    }
  }, [showFeedback, verifyAdminSessionActive]);

  const loadSchoolUsersForBulkTransfer = useCallback(async (namaSekolah, clearNotice = true) => {
    const allowed = await verifyAdminSessionActive();
    if (!allowed || !mountedRef.current) {
      return false;
    }

    const normalizedSchool = normalizeSchoolName(namaSekolah).toUpperCase();
    if (!normalizedSchool) {
      showFeedback(
        "warning",
        "Sila pilih atau masukkan nama sekolah untuk memaparkan senarai pemilik ID.",
        []
      );
      return false;
    }

    if (schoolUsersAbortRef.current) {
      schoolUsersAbortRef.current.abort();
    }
    const controller = new AbortController();
    schoolUsersAbortRef.current = controller;
    schoolUsersReqIdRef.current += 1;
    const reqId = schoolUsersReqIdRef.current;

    setIsLoadingSchoolUsers(true);
    setBulkUserSchoolName(normalizedSchool);
    setBulkSchoolUsers([]);
    setSelectedBulkUserIds(new Set());
    setBulkUserFilterQuery("");
    setBulkUserRoleFilter("all");
    setBulkUserTargetSchool("");
    setBulkUserAllowCreateNewSchool(false);
    if (clearNotice) {
      setFeedback(null);
    }

    try {
      await envReady;
      if (controller.signal.aborted || !mountedRef.current || reqId !== schoolUsersReqIdRef.current) {
        return false;
      }

      const supabase = await getSupabase();
      let rpcCall = supabase.rpc("meldotmy_admin_senarai_semua_pengguna_sekolah", {
        p_nama_sekolah: normalizedSchool
      });
      if (typeof rpcCall.abortSignal === "function") {
        rpcCall = rpcCall.abortSignal(controller.signal);
      }

      const response = await rpcCall;
      if (controller.signal.aborted || !mountedRef.current || reqId !== schoolUsersReqIdRef.current) {
        return false;
      }
      if (response.error) {
        throw new Error(response.error.message);
      }

      const rows = Array.isArray(response.data) ? response.data : [];
      setBulkSchoolUsers(rows);
      if (rows.length === 0) {
        showFeedback(
          "warning",
          `Tiada rekod pemilik ID emel berdaftar di bawah ${normalizedSchool}.`,
          []
        );
      }
      return true;
    } catch (err) {
      if (
        err?.name === "AbortError" ||
        controller.signal.aborted ||
        !mountedRef.current ||
        reqId !== schoolUsersReqIdRef.current
      ) {
        return false;
      }
      setBulkSchoolUsers([]);
      showFeedback(
        "error",
        "Gagal mendapatkan senarai pemilik ID bagi sekolah tersebut.",
        [err?.message || "Ralat pangkalan data."]
      );
      return false;
    } finally {
      if (schoolUsersAbortRef.current === controller) {
        schoolUsersAbortRef.current = null;
        if (mountedRef.current) {
          setIsLoadingSchoolUsers(false);
        }
      }
    }
  }, [showFeedback, verifyAdminSessionActive]);

  const openUserSchoolEditor = useCallback(async (prefillQuery) => {
    const allowed = await verifyAdminSessionActive();
    if (!allowed || !mountedRef.current) {
      return;
    }

    setIsExpanded(true);
    setActiveTab("user_school");
    setPreviewItems([]);
    setPreviewMode("");
    setFeedback(null);

    if (schoolsRef.current.length === 0) {
      await loadSchoolsAudit(false);
    }

    if (!mountedRef.current) {
      return;
    }

    scrollToSection();

    const queryStr = String(prefillQuery || "").trim();
    if (queryStr) {
      await searchIndividualUsers(queryStr);
    }
  }, [loadSchoolsAudit, scrollToSection, searchIndividualUsers, verifyAdminSessionActive]);

  const openSchoolUsersTransfer = useCallback(async (namaSekolah) => {
    const allowed = await verifyAdminSessionActive();
    if (!allowed || !mountedRef.current) {
      return;
    }

    setIsExpanded(true);
    setActiveTab("user_school");
    setPreviewItems([]);
    setPreviewMode("");

    if (schoolsRef.current.length === 0) {
      await loadSchoolsAudit(false);
    }

    if (!mountedRef.current) {
      return;
    }

    scrollToSection();
    await loadSchoolUsersForBulkTransfer(namaSekolah, true);
  }, [loadSchoolUsersForBulkTransfer, loadSchoolsAudit, scrollToSection, verifyAdminSessionActive]);

  const refreshData = useCallback(async () => {
    if (!isAdminRef.current || !isExpandedRef.current) {
      return;
    }
    await loadSchoolsAudit(false);
  }, [loadSchoolsAudit]);

  useImperativeHandle(
    ref,
    () => ({
      refreshData,
      openUserSchoolEditor,
      openSchoolUsersTransfer,
      isBusy: () => isLoadingRef.current || isSubmittingRef.current
    }),
    [openSchoolUsersTransfer, openUserSchoolEditor, refreshData]
  );

  useEffect(() => {
    if (refreshSignal === lastRefreshSignalRef.current) {
      return;
    }
    lastRefreshSignalRef.current = refreshSignal;
    if (isAdmin && isExpanded) {
      loadSchoolsAudit(false);
    }
  }, [refreshSignal, isAdmin, isExpanded, loadSchoolsAudit]);

  const schoolsByName = useMemo(() => buildSchoolsMap(schools), [schools]);
  const pendingMappings = useMemo(
    () => computePendingMappings(draftEdits, schoolsByName),
    [draftEdits, schoolsByName]
  );
  const orphanSchools = useMemo(
    () => schools.filter((s) => Number(s?.jumlah_pengguna || 0) === 0),
    [schools]
  );
  const delimaSuggestions = useMemo(() => getDelimaSuggestions(schools), [schools]);

  const combinedOptions = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (let i = 0; i < schools.length; i += 1) {
      const name = normalizeSchoolName(schools[i]?.nama_sekolah).toUpperCase();
      if (name && !seen.has(name)) {
        seen.add(name);
        list.push(name);
      }
    }
    for (let i = 0; i < delimaSchools.length; i += 1) {
      const dName = normalizeSchoolName(delimaSchools[i]?.nama_sekolah).toUpperCase();
      if (dName && !seen.has(dName)) {
        seen.add(dName);
        list.push(dName);
      }
    }
    list.sort((a, b) => a.localeCompare(b, "ms"));
    return list;
  }, [schools, delimaSchools]);

  function handleTogglePanel() {
    if (!isAdmin) {
      return;
    }
    const nextExpanded = !isExpanded;
    setIsExpanded(nextExpanded);
    if (nextExpanded) {
      loadSchoolsAudit(true);
    }
  }

  function handleTabChange(nextTab) {
    setActiveTab(nextTab);
    setPreviewItems([]);
    setPreviewMode("");
  }

  function handleDraftChange(origName, value) {
    setDraftEdits((prev) => {
      const next = new Map(prev);
      next.set(origName, value);
      return next;
    });
  }

  function handleRevertDraft(origName) {
    setDraftEdits((prev) => {
      if (!prev.has(origName)) {
        return prev;
      }
      const next = new Map(prev);
      next.delete(origName);
      return next;
    });
  }

  function handleResetDrafts() {
    setDraftEdits(new Map());
    setPreviewItems([]);
    setPreviewMode("");
  }

  function handleApplyAllDelima() {
    if (delimaSuggestions.length === 0) {
      return;
    }
    const nextDraft = new Map(draftEdits);
    let appliedCount = 0;
    for (let i = 0; i < delimaSuggestions.length; i += 1) {
      const s = delimaSuggestions[i];
      const origName = String(s?.nama_sekolah || "");
      const candidate = normalizeSchoolName(s?.sekolah_delima_cadangan).toUpperCase();
      if (candidate && candidate !== origName) {
        nextDraft.set(origName, candidate);
        appliedCount += 1;
      }
    }
    if (appliedCount > 0) {
      setDraftEdits(nextDraft);
      setActiveTab("table");
      setPreviewMode("bulk_rename");
      setPreviewItems(computePendingMappings(nextDraft, schoolsByName));
      showFeedback(
        "info",
        `${formatNumber(appliedCount)} cadangan nama sekolah DELIMa telah diisi ke dalam draf.`,
        ["Semak jadual pratonton di bawah dan klik 'Sahkan & Laksanakan Kemaskini Pukal' untuk menyimpan."]
      );
    }
  }

  function handlePreviewDeleteSingleOrphan(origName) {
    setPreviewMode("delete_orphans");
    setPreviewItems([
      {
        nama_lama: origName,
        nama_baharu: "",
        action_type: "PADAM",
        affected_users: 0
      }
    ]);
  }

  function handlePreviewDeleteAllOrphans() {
    if (orphanSchools.length === 0) {
      return;
    }
    setPreviewMode("delete_orphans");
    setPreviewItems(
      orphanSchools.map((item) => ({
        nama_lama: String(item.nama_sekolah),
        nama_baharu: "",
        action_type: "PADAM",
        affected_users: 0
      }))
    );
  }

  async function handleCopySchoolsList() {
    if (!isAdmin || schools.length === 0) {
      return;
    }
    const names = schools.map((s) => s.nama_sekolah);
    const copied = await writeTextToClipboard(names.join("\n"));
    if (!mountedRef.current) {
      return;
    }
    if (copied) {
      showFeedback(
        "success",
        `Senarai penuh ${formatNumber(names.length)} nama sekolah telah disalin ke papan keratan.`,
        []
      );
    } else {
      showFeedback(
        "warning",
        "Tidak dapat menyalin secara automatik. Gunakan butang Muat Turun CSV.",
        []
      );
    }
  }

  function handleExportSchoolsCsv() {
    if (!isAdmin || schools.length === 0) {
      return;
    }
    const lines = [
      "nama_sekolah,jumlah_pengguna,jumlah_guru,jumlah_pelajar,sudah_maklum,belum_maklum,status_padanan_delima,sekolah_delima_cadangan,bilangan_padanan_delima"
    ];
    for (let i = 0; i < schools.length; i += 1) {
      const s = schools[i];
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
    triggerCsvDownload(lines.join("\r\n"), `senarai-sekolah-meldotmy-${stamp}.csv`);
    showFeedback(
      "success",
      `Fail CSV senarai sekolah berjaya dimuat turun (${formatNumber(schools.length)} sekolah).`,
      []
    );
  }

  async function handleBulkFileChange(event) {
    const file = event.target.files && event.target.files[0] ? event.target.files[0] : null;
    if (!file) {
      return;
    }
    try {
      const text = await file.text();
      if (!mountedRef.current) {
        return;
      }
      setBulkTextValue(text);
      showFeedback(
        "info",
        "Fail pemetaan CSV berjaya dimuatkan ke ruang suntingan. Klik 'Sahkan & Pratonton Pemetaan'.",
        []
      );
    } catch {
      if (mountedRef.current) {
        showFeedback("error", "Gagal membaca fail CSV pemetaan.", []);
      }
    } finally {
      if (event.target) {
        event.target.value = "";
      }
    }
  }

  function handleValidateBulkMappings() {
    try {
      const parsed = parseBulkMappingsText(bulkTextValue, schoolsByName);
      setPreviewMode("bulk_rename");
      setPreviewItems(parsed);
      setFeedback(null);
    } catch (err) {
      setPreviewItems([]);
      setPreviewMode("");
      showFeedback(
        "error",
        "Pengesahan pemetaan pukal gagal.",
        [err?.message || "Format tidak sah."]
      );
    }
  }

  async function executeBulkRenameRpc(mappingsList) {
    if (isSubmittingRef.current) {
      return;
    }
    const allowed = await verifyAdminSessionActive();
    if (!allowed || !mountedRef.current) {
      return;
    }

    if (!Array.isArray(mappingsList) || mappingsList.length === 0) {
      showFeedback("warning", "Tiada perubahan nama sekolah untuk dilaksanakan.", []);
      return;
    }

    const payloadMappings = mappingsList.map((item) => ({
      nama_lama: item.nama_lama,
      nama_baharu: item.nama_baharu
    }));

    setIsSubmitting(true);
    showFeedback("info", "Melaksanakan kemaskini pukal nama sekolah secara transaksi atomik...", []);

    try {
      await envReady;
      const supabase = await getSupabase();
      const response = await supabase.rpc("meldotmy_admin_kemaskini_pukal_sekolah", {
        p_mappings: payloadMappings
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      const resData = response.data && typeof response.data === "object" ? response.data : {};
      if (!mountedRef.current) {
        return;
      }

      setDraftEdits(new Map());
      setPreviewItems([]);
      setPreviewMode("");
      setBulkTextValue("");

      const refreshWarning = await notifyExternalRefresh();
      await loadSchoolsAudit(false);

      if (!mountedRef.current) {
        return;
      }

      const details = [
        `Sekolah dinamakan semula: ${formatNumber(resData.renamed_count || 0)}`,
        `Sekolah pendua digabungkan: ${formatNumber(resData.merged_count || 0)}`,
        `Jumlah akaun pengguna diselaraskan: ${formatNumber(resData.affected_users || 0)}`
      ];
      if (refreshWarning) {
        details.push(refreshWarning);
      }

      showFeedback(
        refreshWarning ? "warning" : "success",
        "Kemaskini pukal nama sekolah berjaya dilaksanakan.",
        details
      );
    } catch (err) {
      if (mountedRef.current) {
        showFeedback(
          "error",
          "Kemaskini pukal nama sekolah gagal.",
          [err?.message || "Ralat pangkalan data."]
        );
      }
    } finally {
      if (mountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }

  async function executeDeleteOrphanSchoolsRpc(schoolNamesList) {
    if (isSubmittingRef.current) {
      return;
    }
    const allowed = await verifyAdminSessionActive();
    if (!allowed || !mountedRef.current) {
      return;
    }

    if (!Array.isArray(schoolNamesList) || schoolNamesList.length === 0) {
      showFeedback("warning", "Tiada sekolah kosong (0 pengguna) dipilih untuk dipadam.", []);
      return;
    }

    setIsSubmitting(true);
    showFeedback("info", "Memadam rekod sekolah kosong (0 pengguna)...", []);

    try {
      await envReady;
      const supabase = await getSupabase();
      const response = await supabase.rpc("meldotmy_admin_padam_sekolah_kosong", {
        p_nama_sekolah_list: schoolNamesList
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      const resData = response.data && typeof response.data === "object" ? response.data : {};
      if (!mountedRef.current) {
        return;
      }

      setDraftEdits((prev) => {
        const next = new Map(prev);
        for (let i = 0; i < schoolNamesList.length; i += 1) {
          next.delete(schoolNamesList[i]);
        }
        return next;
      });
      setPreviewItems([]);
      setPreviewMode("");

      const refreshWarning = await notifyExternalRefresh();
      await loadSchoolsAudit(false);

      if (!mountedRef.current) {
        return;
      }

      const details = [`Jumlah rekod sekolah dipadam: ${formatNumber(resData.deleted_count || 0)}`];
      if (refreshWarning) {
        details.push(refreshWarning);
      }

      showFeedback(
        refreshWarning ? "warning" : "success",
        "Pemadaman sekolah tanpa pengguna (0 akaun) selesai.",
        details
      );
    } catch (err) {
      if (mountedRef.current) {
        showFeedback(
          "error",
          "Gagal memadam sekolah kosong.",
          [err?.message || "Ralat pangkalan data."]
        );
      }
    } finally {
      if (mountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }

  async function executeUpdateUserSchoolRpc() {
    if (isSubmittingRef.current || !selectedUserRecord) {
      return;
    }
    const allowed = await verifyAdminSessionActive();
    if (!allowed || !mountedRef.current) {
      return;
    }

    const targetRecord = selectedUserRecord;
    const targetSchool = normalizeSchoolName(userTargetSchool).toUpperCase();
    const currentSchool = normalizeSchoolName(targetRecord.nama_sekolah).toUpperCase();

    if (!targetSchool) {
      showFeedback("warning", "Sila masukkan atau pilih nama sekolah baharu.", []);
      return;
    }
    if (targetSchool === currentSchool) {
      showFeedback("warning", "Nama sekolah baharu sama dengan sekolah semasa pengguna.", []);
      return;
    }

    const existsInOfficial = schoolsByName.has(targetSchool);
    if (!existsInOfficial && !allowCreateNewSchool) {
      showFeedback(
        "warning",
        "Pengesahan sekolah baharu diperlukan.",
        [`Sekolah "${targetSchool}" tiada dalam senarai rasmi. Sila tandakan kotak pengesahan pendaftaran sekolah baharu atau pilih daripada senarai sedia ada.`]
      );
      return;
    }

    setIsSubmitting(true);
    showFeedback("info", "Mengemas kini penetapan sekolah bagi pemilik ID emel...", []);

    try {
      await envReady;
      const supabase = await getSupabase();
      const response = await supabase.rpc("meldotmy_admin_kemaskini_sekolah_pengguna", {
        p_pengguna_id: targetRecord.id,
        p_nama_sekolah_baharu: targetSchool,
        p_cipta_sekolah_baharu: Boolean(!existsInOfficial && allowCreateNewSchool)
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      const resData = response.data && typeof response.data === "object" ? response.data : {};
      const oldSchoolLabel = resData.nama_sekolah_lama || targetRecord.nama_sekolah || "-";
      const newSchoolLabel = resData.nama_sekolah_baharu || targetSchool;

      if (!mountedRef.current) {
        return;
      }

      setSelectedUserRecord((prev) =>
        prev && prev.id === targetRecord.id ? { ...prev, nama_sekolah: newSchoolLabel } : prev
      );
      setUserSearchResults((prev) =>
        prev.map((row) =>
          row && row.id === targetRecord.id ? { ...row, nama_sekolah: newSchoolLabel } : row
        )
      );
      setUserTargetSchool("");
      setAllowCreateNewSchool(false);

      const refreshWarning = await notifyExternalRefresh();
      await loadSchoolsAudit(false);

      if (!mountedRef.current) {
        return;
      }

      const detailLines = [
        `Pemilik ID: ${targetRecord.nama_penuh || "-"} (${getEmailDisplay(targetRecord)})`,
        `Sekolah asal: ${oldSchoolLabel}`,
        `Sekolah baharu: ${newSchoolLabel}`
      ];
      if (resData.school_created) {
        detailLines.push("Rekod sekolah baharu telah didaftarkan ke dalam jadual sekolah rasmi.");
      }
      if (refreshWarning) {
        detailLines.push(refreshWarning);
      }

      showFeedback(
        refreshWarning ? "warning" : "success",
        "Penetapan sekolah pemilik ID emel berjaya dikemas kini.",
        detailLines
      );
    } catch (err) {
      if (mountedRef.current) {
        showFeedback(
          "error",
          "Gagal mengemas kini sekolah pemilik ID emel.",
          [err?.message || "Ralat pangkalan data."]
        );
      }
    } finally {
      if (mountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }

  async function executeBulkUsersSchoolUpdateRpc() {
    if (isSubmittingRef.current || selectedBulkUserIds.size === 0) {
      return;
    }
    const allowed = await verifyAdminSessionActive();
    if (!allowed || !mountedRef.current) {
      return;
    }

    const sourceSchool = normalizeSchoolName(bulkUserSchoolName).toUpperCase();
    const targetSchool = normalizeSchoolName(bulkUserTargetSchool).toUpperCase();

    if (!targetSchool) {
      showFeedback("warning", "Sila masukkan atau pilih nama sekolah baharu.", []);
      return;
    }
    if (targetSchool === sourceSchool) {
      showFeedback("warning", "Nama sekolah baharu sama dengan sekolah semasa pemilik ID terpilih.", []);
      return;
    }

    const existsInOfficial = schoolsByName.has(targetSchool);
    if (!existsInOfficial && !bulkUserAllowCreateNewSchool) {
      showFeedback(
        "warning",
        "Pengesahan sekolah baharu diperlukan.",
        [`Sekolah "${targetSchool}" tiada dalam senarai rasmi. Sila tandakan kotak pengesahan pendaftaran sekolah baharu atau pilih daripada senarai sedia ada.`]
      );
      return;
    }

    const selectedIds = Array.from(selectedBulkUserIds);
    setIsSubmitting(true);
    showFeedback(
      "info",
      `Memindahkan ${formatNumber(selectedIds.length)} pemilik ID emel ke sekolah baharu...`,
      []
    );

    try {
      await envReady;
      const supabase = await getSupabase();
      const response = await supabase.rpc("meldotmy_admin_kemaskini_sekolah_pengguna_pukal", {
        p_pengguna_ids: selectedIds,
        p_nama_sekolah_baharu: targetSchool,
        p_cipta_sekolah_baharu: Boolean(!existsInOfficial && bulkUserAllowCreateNewSchool)
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      const resData = response.data && typeof response.data === "object" ? response.data : {};
      const newSchoolLabel = resData.nama_sekolah_baharu || targetSchool;
      const movedCount = Number(resData.updated_count || selectedIds.length);

      if (!mountedRef.current) {
        return;
      }

      setSelectedBulkUserIds(new Set());
      setBulkUserTargetSchool("");
      setBulkUserAllowCreateNewSchool(false);

      const refreshWarning = await notifyExternalRefresh();
      await loadSchoolsAudit(false);
      if (sourceSchool) {
        await loadSchoolUsersForBulkTransfer(sourceSchool, false);
      }

      if (!mountedRef.current) {
        return;
      }

      const detailLines = [
        `Jumlah pemilik ID dipindahkan: ${formatNumber(movedCount)} akaun`,
        `Sekolah asal: ${sourceSchool || "-"}`,
        `Sekolah destinasi: ${newSchoolLabel}`
      ];
      if (resData.school_created) {
        detailLines.push("Rekod sekolah baharu telah didaftarkan ke dalam jadual sekolah rasmi.");
      }
      if (refreshWarning) {
        detailLines.push(refreshWarning);
      }

      showFeedback(
        refreshWarning ? "warning" : "success",
        "Pemindahan pukal pemilik ID emel ke sekolah baharu berjaya dilaksanakan.",
        detailLines
      );
    } catch (err) {
      if (mountedRef.current) {
        showFeedback(
          "error",
          "Gagal memindahkan pemilik ID emel terpilih.",
          [err?.message || "Ralat pangkalan data."]
        );
      }
    } finally {
      if (mountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }

  function handleResetUserSearch() {
    if (userSearchAbortRef.current) {
      userSearchAbortRef.current.abort();
      userSearchAbortRef.current = null;
    }
    userSearchReqIdRef.current += 1;
    setIsSearchingUser(false);
    setUserSearchQuery("");
    setUserSearchResults([]);
    setSelectedUserRecord(null);
    setUserTargetSchool("");
    setAllowCreateNewSchool(false);
    setFeedback(null);
  }

  function handleSelectUser(record) {
    setSelectedUserRecord(record || null);
    setUserTargetSchool("");
    setAllowCreateNewSchool(false);
  }

  function handleCloseBulkSchoolView() {
    if (schoolUsersAbortRef.current) {
      schoolUsersAbortRef.current.abort();
      schoolUsersAbortRef.current = null;
    }
    schoolUsersReqIdRef.current += 1;
    setIsLoadingSchoolUsers(false);
    setBulkUserSchoolName("");
    setBulkSchoolUsers([]);
    setSelectedBulkUserIds(new Set());
    setBulkUserFilterQuery("");
    setBulkUserRoleFilter("all");
    setBulkUserTargetSchool("");
    setBulkUserAllowCreateNewSchool(false);
  }

  function handleToggleBulkUser(userId, forceChecked) {
    if (userId === null || userId === undefined) {
      return;
    }
    setSelectedBulkUserIds((prev) => {
      const next = new Set(prev);
      if (typeof forceChecked === "boolean") {
        if (forceChecked) {
          next.add(userId);
        } else {
          next.delete(userId);
        }
      } else if (next.has(userId)) {
        next.delete(userId);
      } else {
        next.add(userId);
      }
      return next;
    });
  }

  function handleSetBulkSelectionForIds(ids, shouldSelect) {
    if (!Array.isArray(ids) || ids.length === 0) {
      return;
    }
    setSelectedBulkUserIds((prev) => {
      const next = new Set(prev);
      for (let i = 0; i < ids.length; i += 1) {
        if (shouldSelect) {
          next.add(ids[i]);
        } else {
          next.delete(ids[i]);
        }
      }
      return next;
    });
  }

  function handleConfirmPreview() {
    if (previewMode === "delete_orphans") {
      executeDeleteOrphanSchoolsRpc(previewItems.map((item) => item.nama_lama));
    } else {
      executeBulkRenameRpc(previewItems);
    }
  }

  const activeCount = Math.max(0, schools.length - orphanSchools.length);
  const statusTone = feedback ? STATUS_STYLES[feedback.type] || STATUS_STYLES.info : null;
  const StatusIcon = statusTone?.Icon || Info;

  let totalUsersAffected = 0;
  let mergeCount = 0;
  if (previewMode === "bulk_rename") {
    for (let i = 0; i < previewItems.length; i += 1) {
      totalUsersAffected += Number(previewItems[i].affected_users || 0);
      if (previewItems[i].action_type === "GABUNG") {
        mergeCount += 1;
      }
    }
  }

  const tabItems = [
    { id: "table", label: "1. Semakan & Suntingan Jadual" },
    { id: "bulk", label: "2. Pemetaan Pukal (Teks / CSV)" },
    { id: "user_school", label: "3. Kemaskini Sekolah Pemilik ID" }
  ];

  return (
    <section
      ref={sectionRef}
      aria-labelledby={headingId}
      className="rounded-2xl border border-blue-200/80 bg-white p-5 shadow-xs transition-colors duration-150 dark:border-blue-900/70 dark:bg-slate-900 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
          >
            <Building2 className="h-4 w-4" strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id={headingId}
                className="min-w-0 break-words text-sm font-bold text-slate-900 dark:text-slate-100 sm:text-base"
              >
                Semakan &amp; Kemaskini Nama Sekolah
              </h2>
              <span className="inline-flex shrink-0 items-center rounded-full border border-blue-200/80 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300">
                Super Admin Sahaja
              </span>
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Semak senarai lengkap sekolah, audit bilangan akaun pengguna, laksanakan kemaskini pukal/penggabungan sekolah, atau klik nama sekolah untuk tanda dan pindahkan pemilik ID emel secara individu atau pukal.
            </p>
          </div>
        </div>

        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={panelId}
          onClick={handleTogglePanel}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-800 transition-colors duration-150 hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-[0.98] dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-200 dark:hover:bg-blue-900/60"
        >
          <span>{isExpanded ? "Tutup Utiliti Sekolah" : "Buka Utiliti Sekolah"}</span>
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-150 motion-reduce:transition-none ${
              isExpanded ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </button>
      </div>

      {isExpanded && (
        <div
          id={panelId}
          className="mt-5 space-y-4 border-t border-slate-100 pt-5 motion-safe:animate-fade-in dark:border-slate-800"
        >
          {feedback && feedback.title && statusTone && (
            <div
              role={feedback.type === "error" ? "alert" : "status"}
              aria-live={feedback.type === "error" ? "assertive" : "polite"}
              className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs motion-safe:animate-fade-in sm:text-sm ${statusTone.box}`}
            >
              <StatusIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{feedback.title}</p>
                {feedback.details.length > 0 && (
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs tabular-nums">
                    {feedback.details.map((line, index) => (
                      <li key={`sm-fb-${index}`} className="break-words">
                        {line}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {isLoading ? (
            <LoadingAuditBox />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3.5 dark:border-slate-700/80 dark:bg-slate-800/55">
                <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                  <span className="inline-flex items-center rounded-full bg-slate-200/85 px-3 py-1 font-semibold text-slate-800 dark:bg-slate-700 dark:text-slate-100">
                    Jumlah: {formatNumber(schools.length)} Sekolah
                  </span>
                  <span className="inline-flex items-center rounded-full bg-emerald-100 px-3 py-1 font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                    Aktif: {formatNumber(activeCount)}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full px-3 py-1 font-semibold ${
                      orphanSchools.length > 0
                        ? "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300"
                        : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    Kosong (0 Pengguna): {formatNumber(orphanSchools.length)}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full px-3 py-1 font-semibold ${
                      delimaSuggestions.length > 0
                        ? "bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300"
                        : "bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300"
                    }`}
                  >
                    {delimaSuggestions.length > 0
                      ? `Belum Selaras DELIMa: ${formatNumber(delimaSuggestions.length)}`
                      : "Selaras DELIMa"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isLoading || isSubmitting}
                    onClick={() => loadSchoolsAudit(true)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Segar Semula</span>
                  </button>

                  <button
                    type="button"
                    disabled={schools.length === 0}
                    onClick={handleCopySchoolsList}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Salin Senarai</span>
                  </button>

                  <button
                    type="button"
                    disabled={schools.length === 0}
                    onClick={handleExportSchoolsCsv}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors duration-150 hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Muat Turun CSV</span>
                  </button>

                  {delimaSuggestions.length > 0 && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleApplyAllDelima}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 tabular-nums transition-colors duration-150 hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-teal-700/80 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Auto-Isi {formatNumber(delimaSuggestions.length)} Cadangan DELIMa</span>
                    </button>
                  )}

                  {orphanSchools.length > 0 && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handlePreviewDeleteAllOrphans}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 tabular-nums transition-colors duration-150 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Padam {formatNumber(orphanSchools.length)} Sekolah Kosong</span>
                    </button>
                  )}
                </div>
              </div>

              <div
                role="tablist"
                aria-label="Utiliti Pengurusan Sekolah"
                className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-700/80"
              >
                {tabItems.map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleTabChange(tab.id)}
                      className={`min-h-[44px] rounded-xl px-4 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-[0.98] ${
                        isActive
                          ? "bg-slate-900 text-white shadow-xs dark:bg-slate-100 dark:text-slate-900"
                          : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {previewMode && previewItems.length > 0 && (
                <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50/75 p-4 motion-safe:animate-fade-in dark:border-amber-700/80 dark:bg-amber-950/40">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-amber-950 tabular-nums dark:text-amber-100 sm:text-sm">
                        {previewMode === "delete_orphans"
                          ? `Pratonton Pengesahan Pemadaman Sekolah Kosong (${formatNumber(previewItems.length)} Sekolah)`
                          : `Pratonton Impak Kemaskini Pukal (${formatNumber(previewItems.length)} Sekolah)`}
                      </h3>
                      <p className="mt-0.5 text-xs text-amber-900 tabular-nums dark:text-amber-200">
                        {previewMode === "delete_orphans"
                          ? "Hanya sekolah yang disahkan mempunyai 0 akaun pengguna akan dipadam daripada senarai rasmi."
                          : `Jumlah akaun pengguna terkesan: ${formatNumber(totalUsersAffected)}${
                              mergeCount > 0
                                ? ` (Termasuk ${formatNumber(mergeCount)} penggabungan ke nama sekolah sedia ada)`
                                : ""
                            }`}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        setPreviewItems([]);
                        setPreviewMode("");
                      }}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-900 transition-colors duration-150 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-amber-900/50"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tutup Pratonton</span>
                    </button>
                  </div>

                  <div className="custom-scrollbar max-h-64 overflow-auto rounded-lg border border-amber-200 bg-white dark:border-amber-800/80 dark:bg-slate-900">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-700/80">
                      <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        <tr>
                          <th scope="col" className="px-3 py-2 font-semibold">
                            Bil.
                          </th>
                          <th scope="col" className="px-3 py-2 font-semibold">
                            {previewMode === "delete_orphans"
                              ? "Nama Sekolah Akan Dipadam"
                              : "Nama Sekolah Asal"}
                          </th>
                          {previewMode === "delete_orphans" ? (
                            <th scope="col" className="px-3 py-2 font-semibold">
                              Jumlah Pengguna
                            </th>
                          ) : (
                            <>
                              <th scope="col" className="px-3 py-2 font-semibold">
                                Nama Sekolah Baharu
                              </th>
                              <th scope="col" className="px-3 py-2 font-semibold">
                                Operasi
                              </th>
                              <th scope="col" className="px-3 py-2 font-semibold">
                                Akaun Terkesan
                              </th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {previewItems.map((item, index) => (
                          <tr key={`${item.nama_lama}-${index}`}>
                            <td className="px-3 py-2 font-mono text-slate-500 tabular-nums dark:text-slate-400">
                              {index + 1}
                            </td>
                            <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-100">
                              {item.nama_lama}
                            </td>
                            {previewMode === "delete_orphans" ? (
                              <td className="px-3 py-2 font-mono text-slate-600 tabular-nums dark:text-slate-300">
                                0
                              </td>
                            ) : (
                              <>
                                <td className="px-3 py-2 font-semibold text-blue-800 dark:text-blue-300">
                                  {item.nama_baharu}
                                </td>
                                <td className="px-3 py-2">
                                  <span
                                    className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                      item.action_type === "GABUNG"
                                        ? "bg-purple-50 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300"
                                        : "bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
                                    }`}
                                  >
                                    {item.action_type === "GABUNG"
                                      ? "GABUNG KE SEDIA ADA"
                                      : "TUKAR NAMA"}
                                  </span>
                                </td>
                                <td className="px-3 py-2 font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                                  {formatNumber(item.affected_users)}
                                </td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleConfirmPreview}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${
                        previewMode === "delete_orphans"
                          ? "bg-red-600 hover:bg-red-700 focus-visible:ring-red-500 dark:bg-red-600 dark:hover:bg-red-500"
                          : "bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-emerald-500 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                      }`}
                    >
                      {isSubmitting && (
                        <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                      )}
                      <span>
                        {isSubmitting
                          ? "Sedang Memproses..."
                          : previewMode === "delete_orphans"
                            ? "Sahkan & Padam Sekolah Kosong"
                            : "Sahkan & Laksanakan Kemaskini Pukal"}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {activeTab === "table" && (
                <SchoolTableTab
                  schools={schools}
                  schoolsByName={schoolsByName}
                  combinedOptions={combinedOptions}
                  draftEdits={draftEdits}
                  pendingMappings={pendingMappings}
                  searchQuery={searchQuery}
                  filterMode={filterMode}
                  isSubmitting={isSubmitting}
                  onSearchQueryChange={setSearchQuery}
                  onFilterModeChange={setFilterMode}
                  onDraftChange={handleDraftChange}
                  onRevertDraft={handleRevertDraft}
                  onResetDrafts={handleResetDrafts}
                  onPreviewBulkRename={(mappings) => {
                    if (Array.isArray(mappings) && mappings.length > 0) {
                      setPreviewMode("bulk_rename");
                      setPreviewItems(mappings);
                    }
                  }}
                  onPreviewDeleteOrphan={handlePreviewDeleteSingleOrphan}
                  onOpenSchoolUsersTransfer={openSchoolUsersTransfer}
                />
              )}

              {activeTab === "bulk" && (
                <div className="space-y-4 rounded-xl border border-slate-200/90 bg-slate-50/75 p-4 dark:border-slate-700/80 dark:bg-slate-800/50">
                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    Masukkan pasangan pemetaan dua lajur dipisahkan koma (nama_lama,nama_baharu) satu baris bagi setiap sekolah, atau muat naik fail .csv pemetaan. Jika nama_baharu sudah wujud dalam pangkalan data, semua pengguna sekolah lama akan digabungkan ke sekolah sedia ada tersebut.
                  </p>

                  <div>
                    <label htmlFor={bulkFileInputId} className="sr-only">
                      Pilih fail CSV pemetaan nama sekolah
                    </label>
                    <input
                      ref={bulkFileInputRef}
                      id={bulkFileInputId}
                      type="file"
                      accept=".csv,text/csv"
                      disabled={isSubmitting}
                      onChange={handleBulkFileChange}
                      className="block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white p-1.5 text-xs text-slate-700 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    />
                  </div>

                  <div>
                    <label htmlFor={bulkTextareaId} className="sr-only">
                      Teks pemetaan nama_lama,nama_baharu
                    </label>
                    <textarea
                      id={bulkTextareaId}
                      rows={7}
                      disabled={isSubmitting}
                      value={bulkTextValue}
                      onChange={(event) => setBulkTextValue(event.target.value)}
                      placeholder={"nama_lama,nama_baharu\nSK CONTOH LAMA,SK CONTOH BAHARU\nSMK EJAAN SALAH,SMK EJAAN RASMI"}
                      className="w-full rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 transition-colors duration-150 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-400"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        setBulkTextValue("");
                        setPreviewItems([]);
                        setPreviewMode("");
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Kosongkan Teks</span>
                    </button>

                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleValidateBulkMappings}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sahkan &amp; Pratonton Pemetaan</span>
                    </button>
                  </div>
                </div>
              )}

              {activeTab === "user_school" && (
                <SchoolUserTransferTab
                  schools={schools}
                  schoolsByName={schoolsByName}
                  combinedOptions={combinedOptions}
                  isSubmitting={isSubmitting}
                  userSearchQuery={userSearchQuery}
                  userSearchResults={userSearchResults}
                  selectedUserRecord={selectedUserRecord}
                  userTargetSchool={userTargetSchool}
                  allowCreateNewSchool={allowCreateNewSchool}
                  isSearchingUser={isSearchingUser}
                  onUserSearchQueryChange={setUserSearchQuery}
                  onSearchUsers={searchIndividualUsers}
                  onResetUserSearch={handleResetUserSearch}
                  onSelectUser={handleSelectUser}
                  onUserTargetSchoolChange={setUserTargetSchool}
                  onAllowCreateNewSchoolChange={setAllowCreateNewSchool}
                  onSubmitUserSchoolUpdate={executeUpdateUserSchoolRpc}
                  bulkUserSchoolName={bulkUserSchoolName}
                  bulkSchoolUsers={bulkSchoolUsers}
                  selectedBulkUserIds={selectedBulkUserIds}
                  bulkUserFilterQuery={bulkUserFilterQuery}
                  bulkUserRoleFilter={bulkUserRoleFilter}
                  bulkUserTargetSchool={bulkUserTargetSchool}
                  bulkUserAllowCreateNewSchool={bulkUserAllowCreateNewSchool}
                  isLoadingSchoolUsers={isLoadingSchoolUsers}
                  onLoadSchoolUsers={(schoolName) => loadSchoolUsersForBulkTransfer(schoolName, true)}
                  onCloseBulkSchoolView={handleCloseBulkSchoolView}
                  onBulkUserFilterQueryChange={setBulkUserFilterQuery}
                  onBulkUserRoleFilterChange={setBulkUserRoleFilter}
                  onToggleBulkUser={handleToggleBulkUser}
                  onSetBulkSelectionForIds={handleSetBulkSelectionForIds}
                  onClearBulkSelection={() => setSelectedBulkUserIds(new Set())}
                  onBulkUserTargetSchoolChange={setBulkUserTargetSchool}
                  onBulkUserAllowCreateNewSchoolChange={setBulkUserAllowCreateNewSchool}
                  onSubmitBulkTransfer={executeBulkUsersSchoolUpdateRpc}
                />
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
});

export default SchoolManagerPanel;