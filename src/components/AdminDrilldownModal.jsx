import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Building2,
  Info,
  Search,
  Users,
  X
} from "lucide-react";
import { envReady, getSupabase, verifySuperAdminServer } from "../lib/config";
import {
  buildDelimaEmail,
  buildFullEmail,
  formatNumber,
  formatTimestamp,
  maskNoKp
} from "../lib/formatters";
import { DialogModal } from "./DialogModal";
import { EmptyState } from "./EmptyState";
import { SkeletonTableRows } from "./Skeleton";

const FEEDBACK_TONES = Object.freeze({
  info: {
    box: "border-sky-200/90 bg-sky-50/90 text-sky-900 dark:border-sky-800/80 dark:bg-sky-950/50 dark:text-sky-200",
    Icon: Info
  },
  warning: {
    box: "border-amber-200 bg-amber-50/90 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200",
    Icon: AlertTriangle
  },
  error: {
    box: "border-rose-200 bg-rose-50/90 text-rose-900 dark:border-rose-800/80 dark:bg-rose-950/50 dark:text-rose-200",
    Icon: AlertCircle
  }
});



export function AdminDrilldownModal({
  open = false,
  targetStatus = true,
  schoolScope = "",
  isAdmin = false,
  refreshSignal = 0,
  onClose,
  onEditUserSchool,
  onBulkTransferSchool,
  onAdminInvalidated
}) {
  const [viewMode, setViewMode] = useState("schools");
  const [schoolScopeOverride, setSchoolScopeOverride] = useState(null);
  const [selectedSchool, setSelectedSchool] = useState("");
  const [schoolsData, setSchoolsData] = useState([]);
  const [usersData, setUsersData] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState("Memuatkan data...");
  const [feedback, setFeedback] = useState(null);

  const mountedRef = useRef(true);
  const searchInputRef = useRef(null);
  const abortRef = useRef(null);
  const requestIdRef = useRef(0);
  const lastRefreshSignalRef = useRef(refreshSignal);

  const onCloseRef = useRef(onClose);
  const onEditUserSchoolRef = useRef(onEditUserSchool);
  const onBulkTransferSchoolRef = useRef(onBulkTransferSchool);
  const onAdminInvalidatedRef = useRef(onAdminInvalidated);

  useEffect(() => {
    onCloseRef.current = onClose;
    onEditUserSchoolRef.current = onEditUserSchool;
    onBulkTransferSchoolRef.current = onBulkTransferSchool;
    onAdminInvalidatedRef.current = onAdminInvalidated;
  }, [onClose, onEditUserSchool, onBulkTransferSchool, onAdminInvalidated]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
    };
  }, []);

  const normalizedPropScope = useMemo(
    () => String(schoolScope || "").trim(),
    [schoolScope]
  );

  const activeScope = schoolScopeOverride !== null
    ? schoolScopeOverride
    : normalizedPropScope;

  const abortInFlight = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    requestIdRef.current += 1;
  }, []);

  const resetModalState = useCallback(() => {
    abortInFlight();
    setViewMode("schools");
    setSchoolScopeOverride(null);
    setSelectedSchool("");
    setSchoolsData([]);
    setUsersData([]);
    setSearchQuery("");
    setIsLoading(false);
    setFeedback(null);
  }, [abortInFlight]);

  const verifyAdminSessionActive = useCallback(async () => {
    if (!isAdmin) {
      return false;
    }
    try {
      const adminUser = await verifySuperAdminServer();
      if (!adminUser) {
        resetModalState();
        onAdminInvalidatedRef.current?.();
        onCloseRef.current?.();
        return false;
      }
      return true;
    } catch {
      resetModalState();
      onAdminInvalidatedRef.current?.();
      onCloseRef.current?.();
      return false;
    }
  }, [isAdmin, resetModalState]);

  const loadSchoolsForStatus = useCallback(async (statusBool, scopeValue) => {
    const allowed = await verifyAdminSessionActive();
    if (!allowed || !mountedRef.current) {
      return;
    }

    abortInFlight();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = requestIdRef.current;

    const cleanedScope = String(scopeValue || "").trim();
    setViewMode("schools");
    setSelectedSchool("");
    setSearchQuery("");
    setFeedback(null);
    setIsLoading(true);
    setLoadingLabel("Memuatkan senarai sekolah terlibat...");

    try {
      await envReady;
      if (controller.signal.aborted || !mountedRef.current || reqId !== requestIdRef.current) {
        return;
      }

      const supabase = await getSupabase();
      let rpcCall = supabase.rpc("meldotmy_admin_senarai_sekolah_status", {
        p_sudah_maklum: Boolean(statusBool),
        p_nama_sekolah: cleanedScope || null
      });

      if (typeof rpcCall.abortSignal === "function") {
        rpcCall = rpcCall.abortSignal(controller.signal);
      }

      const response = await rpcCall;
      if (controller.signal.aborted || !mountedRef.current || reqId !== requestIdRef.current) {
        return;
      }

      if (response.error) {
        throw new Error(response.error.message);
      }

      setSchoolsData(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      if (err?.name === "AbortError" || controller.signal.aborted || !mountedRef.current || reqId !== requestIdRef.current) {
        return;
      }
      setSchoolsData([]);
      setFeedback({
        type: "error",
        message: `Gagal mendapatkan senarai sekolah terlibat: ${err?.message || "Ralat pangkalan data."}`
      });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        if (mountedRef.current) {
          setIsLoading(false);
        }
      }
    }
  }, [abortInFlight, verifyAdminSessionActive]);

  const loadSchoolUsers = useCallback(async (namaSekolah, statusBool, shouldFocusSearch = false) => {
    const cleanedSchool = String(namaSekolah || "").trim();
    if (!cleanedSchool) {
      return;
    }

    const allowed = await verifyAdminSessionActive();
    if (!allowed || !mountedRef.current) {
      return;
    }

    abortInFlight();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = requestIdRef.current;

    setViewMode("users");
    setSelectedSchool(cleanedSchool);
    setSearchQuery("");
    setFeedback(null);
    setIsLoading(true);
    setLoadingLabel(`Memuatkan senarai ID pengguna bagi ${cleanedSchool}...`);

    try {
      await envReady;
      if (controller.signal.aborted || !mountedRef.current || reqId !== requestIdRef.current) {
        return;
      }

      const supabase = await getSupabase();
      let rpcCall = supabase.rpc("meldotmy_admin_senarai_pengguna_sekolah", {
        p_nama_sekolah: cleanedSchool,
        p_sudah_maklum: Boolean(statusBool)
      });

      if (typeof rpcCall.abortSignal === "function") {
        rpcCall = rpcCall.abortSignal(controller.signal);
      }

      const response = await rpcCall;
      if (controller.signal.aborted || !mountedRef.current || reqId !== requestIdRef.current) {
        return;
      }

      if (response.error) {
        throw new Error(response.error.message);
      }

      setUsersData(Array.isArray(response.data) ? response.data : []);
      if (shouldFocusSearch) {
        window.requestAnimationFrame(() => {
          searchInputRef.current?.focus();
        });
      }
    } catch (err) {
      if (err?.name === "AbortError" || controller.signal.aborted || !mountedRef.current || reqId !== requestIdRef.current) {
        return;
      }
      setUsersData([]);
      setFeedback({
        type: "error",
        message: `Gagal mendapatkan senarai ID pengguna: ${err?.message || "Ralat pangkalan data."}`
      });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        if (mountedRef.current) {
          setIsLoading(false);
        }
      }
    }
  }, [abortInFlight, verifyAdminSessionActive]);

  useEffect(() => {
    if (!open || !isAdmin) {
      resetModalState();
      return;
    }

    setSchoolScopeOverride(null);
    setUsersData([]);
    loadSchoolsForStatus(targetStatus, normalizedPropScope);
  }, [open, isAdmin, targetStatus, normalizedPropScope, loadSchoolsForStatus, resetModalState]);

  useEffect(() => {
    if (refreshSignal === lastRefreshSignalRef.current) {
      return;
    }
    lastRefreshSignalRef.current = refreshSignal;

    if (!open || !isAdmin) {
      return;
    }

    if (viewMode === "users" && selectedSchool) {
      loadSchoolUsers(selectedSchool, targetStatus, false);
    } else {
      loadSchoolsForStatus(targetStatus, activeScope);
    }
  }, [refreshSignal, open, isAdmin, viewMode, selectedSchool, targetStatus, activeScope, loadSchoolUsers, loadSchoolsForStatus]);

  const filteredSchools = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    if (!q) {
      return schoolsData;
    }
    return schoolsData.filter((row) =>
      String(row?.nama_sekolah || "").toUpperCase().includes(q)
    );
  }, [schoolsData, searchQuery]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    if (!q) {
      return usersData;
    }
    return usersData.filter((u) => {
      const idStr = String(u?.id ?? "");
      const nameStr = String(u?.nama_penuh || "").toUpperCase();
      const kpStr = maskNoKp(u?.no_kp).toUpperCase();
      const userStr = String(u?.username || "").toUpperCase();
      const roleStr = String(u?.jenis_id || "").toUpperCase();
      const delimaStr = String(u?.emel_delima || "").toUpperCase();
      const delimaSchoolStr = String(u?.sekolah_delima || "").toUpperCase();
      const fullEmail = buildFullEmail(u);
      const emailStr = fullEmail && fullEmail !== "-" ? fullEmail.toUpperCase() : "";

      return (
        idStr.includes(q) ||
        nameStr.includes(q) ||
        kpStr.includes(q) ||
        userStr.includes(q) ||
        roleStr.includes(q) ||
        delimaStr.includes(q) ||
        delimaSchoolStr.includes(q) ||
        emailStr.includes(q)
      );
    });
  }, [usersData, searchQuery]);

  function handleRequestClose() {
    resetModalState();
    onCloseRef.current?.();
  }

  function handleShowAllSchools() {
    setSchoolScopeOverride("");
    loadSchoolsForStatus(targetStatus, "");
  }

  function handleBackToSchools() {
    loadSchoolsForStatus(targetStatus, activeScope);
  }

  function handleEditUserSchool(rec) {
    if (!isAdmin || !rec) {
      return;
    }
    const queryVal = rec.username
      ? String(rec.username).trim()
      : rec.no_kp
        ? String(rec.no_kp).trim()
        : "";
    if (!queryVal) {
      return;
    }
    resetModalState();
    onCloseRef.current?.();
    onEditUserSchoolRef.current?.(queryVal, rec);
  }

  function handleBulkTransferSchool() {
    if (!isAdmin || !selectedSchool) {
      return;
    }
    const targetSchool = selectedSchool.trim();
    if (!targetSchool) {
      return;
    }
    resetModalState();
    onCloseRef.current?.();
    onBulkTransferSchoolRef.current?.(targetSchool);
  }

  const statusLabel = targetStatus ? "Sudah Maklum" : "Belum Maklum";
  const isSchoolsView = viewMode === "schools";
  const modalTitle = isSchoolsView
    ? `Senarai Sekolah Terlibat — ${statusLabel}`
    : selectedSchool || "Senarai ID Terlibat";
  const modalSubtitle = isSchoolsView
    ? "Klik pada mana-mana sekolah untuk memaparkan senarai ID pengguna yang terlibat."
    : `Senarai ID pengguna yang terlibat bagi status: ${statusLabel}`;

  const countLabel = isSchoolsView
    ? `${formatNumber(filteredSchools.length)} / ${formatNumber(schoolsData.length)} Sekolah`
    : `${formatNumber(filteredUsers.length)} / ${formatNumber(usersData.length)} ID`;

  const searchPlaceholder = isSchoolsView
    ? "Cari nama sekolah terlibat..."
    : "Cari ID, nama penuh, No. KP, username, emel atau sekolah DELIMa...";

  const backButton = !isSchoolsView ? (
    <button
      type="button"
      onClick={handleBackToSchools}
      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-sky-400"
    >
      <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Senarai Sekolah</span>
    </button>
  ) : null;

  const subheaderContent = (
    <div className="space-y-3">
      {isSchoolsView && activeScope && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200/80 bg-sky-50/75 px-3.5 py-2 text-xs text-sky-900 dark:border-sky-800/80 dark:bg-sky-950/45 dark:text-sky-200">
          <span className="min-w-0 break-words font-medium">
            Tapisan skop sekolah aktif:{" "}
            <strong className="font-semibold">{activeScope}</strong>
          </span>
          <button
            type="button"
            onClick={handleShowAllSchools}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-sky-300 bg-white px-3.5 py-2 text-xs font-semibold text-sky-800 transition-colors duration-150 hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] dark:border-sky-700 dark:bg-slate-900 dark:text-sky-300 dark:hover:bg-sky-950/60 dark:focus-visible:ring-sky-400"
          >
            Papar Semua Sekolah
          </button>
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative min-w-0 flex-1">
          <label htmlFor="admin-drilldown-search" className="sr-only">
            Carian dalam paparan terperinci
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            id="admin-drilldown-search"
            type="search"
            autoComplete="off"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={searchPlaceholder}
            className={`min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 text-base text-slate-900 placeholder:text-slate-400 transition-colors duration-150 focus:border-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-700/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-400 dark:focus:ring-sky-400/25 sm:text-sm ${
              searchQuery ? "pr-11" : "pr-3.5"
            }`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                searchInputRef.current?.focus();
              }}
              aria-label="Kosongkan carian"
              className="absolute top-1/2 right-0 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-r-xl text-slate-400 transition-colors duration-150 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 dark:text-slate-400 dark:hover:text-slate-100 dark:focus-visible:ring-sky-400"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <span className="inline-flex shrink-0 items-center self-start rounded-full border border-sky-200/80 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 tabular-nums dark:border-sky-800/80 dark:bg-sky-950/60 dark:text-sky-400 sm:self-center">
          {countLabel}
        </span>
      </div>
    </div>
  );

  const feedbackTone = feedback ? FEEDBACK_TONES[feedback.type] || FEEDBACK_TONES.info : null;
  const FeedbackIcon = feedbackTone?.Icon || Info;

  return (
    <DialogModal
      open={Boolean(open && isAdmin)}
      onClose={handleRequestClose}
      title={modalTitle}
      badge="Super Admin Sahaja"
      subtitle={modalSubtitle}
      headerLeading={backButton}
      subheader={subheaderContent}
      size="4xl"
      closeLabel="Tutup paparan terperinci"
      initialFocusRef={searchInputRef}
      bodyClassName="space-y-4 p-4 sm:p-6"
    >
      {feedback && feedback.message && feedbackTone && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          aria-live={feedback.type === "error" ? "assertive" : "polite"}
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium leading-relaxed motion-safe:animate-fade-in sm:text-sm ${feedbackTone.box}`}
        >
          <FeedbackIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0 flex-1 break-words">{feedback.message}</p>
        </div>
      )}

      {isLoading ? (
        <SkeletonTableRows rows={4} label={loadingLabel} />
      ) : isSchoolsView ? (
        filteredSchools.length === 0 ? (
          schoolsData.length === 0 ? (
            <EmptyState
              icon={Building2}
              title={`Tiada sekolah bagi kategori ${statusLabel}`}
              description="Tiada rekod sekolah ditemui buat masa ini."
              tone="neutral"
              compact
            />
          ) : (
            <EmptyState
              icon={Search}
              title="Tiada sekolah sepadan ditemui"
              description="Tiada nama sekolah sepadan dengan kata kunci carian anda."
              actionLabel="Kosongkan Carian"
              actionIcon={X}
              onAction={() => {
                setSearchQuery("");
                searchInputRef.current?.focus();
              }}
              tone="accent"
              compact
            />
          )
        ) : (
          <div className="custom-scrollbar overflow-x-auto rounded-xl border border-slate-200/90 dark:border-slate-700/80">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-700/80 sm:text-sm">
              <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300">
                <tr>
                  <th scope="col" className="w-12 px-3.5 py-3 font-semibold">
                    Bil.
                  </th>
                  <th scope="col" className="px-3.5 py-3 font-semibold">
                    Nama Sekolah
                  </th>
                  <th scope="col" className="px-3.5 py-3 text-right font-semibold">
                    Guru
                  </th>
                  <th scope="col" className="px-3.5 py-3 text-right font-semibold">
                    Pelajar
                  </th>
                  <th scope="col" className="px-3.5 py-3 text-right font-semibold">
                    Jumlah ID
                  </th>
                  <th scope="col" className="px-3.5 py-3 text-right font-semibold">
                    Tindakan
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
                {filteredSchools.map((item, index) => {
                  const schoolName = String(item?.nama_sekolah || "-");
                  return (
                    <tr
                      key={`${schoolName}-${index}`}
                      onClick={() => loadSchoolUsers(schoolName, targetStatus, true)}
                      className="cursor-pointer transition-colors duration-150 hover:bg-sky-50/60 dark:hover:bg-sky-950/35"
                    >
                      <td className="whitespace-nowrap px-3.5 py-3 font-mono text-slate-500 tabular-nums dark:text-slate-400">
                        {index + 1}
                      </td>
                      <td className="min-w-[200px] px-3.5 py-3 font-semibold text-slate-900 dark:text-slate-100">
                        {schoolName}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-right font-mono text-indigo-700 tabular-nums dark:text-indigo-300">
                        {formatNumber(item?.guru_terlibat)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-right font-mono text-sky-700 tabular-nums dark:text-sky-400">
                        {formatNumber(item?.pelajar_terlibat)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-right">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums ${
                            targetStatus
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                          }`}
                        >
                          {formatNumber(item?.jumlah_terlibat)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-right">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            loadSchoolUsers(schoolName, targetStatus, true);
                          }}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 transition-colors duration-150 hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] dark:border-sky-800/80 dark:bg-sky-950/60 dark:text-sky-400 dark:hover:bg-sky-900/60 dark:focus-visible:ring-sky-400"
                        >
                          Lihat Senarai ID
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="space-y-3">
          {selectedSchool && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200/80 bg-sky-50/75 px-3.5 py-2.5 text-xs text-sky-900 dark:border-sky-800/80 dark:bg-sky-950/45 dark:text-sky-200">
              <span className="font-medium">
                Perlu pindahkan ramai pemilik ID bagi sekolah ini secara serentak?
              </span>
              <button
                type="button"
                onClick={handleBulkTransferSchool}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] dark:bg-sky-400 dark:text-slate-950 dark:hover:bg-sky-300 dark:focus-visible:ring-sky-400"
              >
                <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Urus / Pindah Pukal ID Sekolah Ini</span>
              </button>
            </div>
          )}

          {filteredUsers.length === 0 ? (
            usersData.length === 0 ? (
              <EmptyState
                icon={Users}
                title="Tiada rekod ID pengguna ditemui"
                description="Tiada rekod ID pengguna ditemui bagi sekolah dan status ini."
                tone="neutral"
                compact
              />
            ) : (
              <EmptyState
                icon={Search}
                title="Tiada rekod ID sepadan ditemui"
                description="Tiada rekod ID pengguna sepadan dengan kata kunci carian anda."
                actionLabel="Kosongkan Carian"
                actionIcon={X}
                onAction={() => {
                  setSearchQuery("");
                  searchInputRef.current?.focus();
                }}
                tone="accent"
                compact
              />
            )
          ) : (
            <div className="custom-scrollbar overflow-x-auto rounded-xl border border-slate-200/90 dark:border-slate-700/80">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-700/80 sm:text-sm">
                <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300">
                  <tr>
                    <th scope="col" className="w-20 px-3.5 py-3 font-semibold">
                      ID
                    </th>
                    <th scope="col" className="px-3.5 py-3 font-semibold">
                      Nama Penuh
                    </th>
                    <th scope="col" className="px-3.5 py-3 font-semibold">
                      No. KP
                    </th>
                    <th scope="col" className="px-3.5 py-3 font-semibold">
                      Username &amp; Emel
                    </th>
                    <th scope="col" className="px-3.5 py-3 font-semibold">
                      Emel DELIMa
                    </th>
                    <th scope="col" className="px-3.5 py-3 font-semibold">
                      Kategori
                    </th>
                    <th scope="col" className="px-3.5 py-3 font-semibold">
                      Status / Tarikh
                    </th>
                    <th scope="col" className="px-3.5 py-3 text-right font-semibold">
                      Tindakan
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
                  {filteredUsers.map((rec, index) => {
                    const fullEmail = buildFullEmail(rec) || "-";
                    const delimaEmail = buildDelimaEmail(rec) || "";
                    const delimaStatus = String(rec?.status_padanan_delima || "TIADA").toUpperCase();
                    const delimaSchoolName = rec?.sekolah_delima
                      ? String(rec.sekolah_delima).trim()
                      : "";
                    const roleVal = String(rec?.jenis_id || "PENGGUNA").toUpperCase();
                    const isGuru = roleVal === "GURU";

                    return (
                      <tr
                        key={rec?.id ?? `${rec?.username || "row"}-${index}`}
                        className="transition-colors duration-150 hover:bg-slate-50/90 dark:hover:bg-slate-800/50"
                      >
                        <td className="whitespace-nowrap px-3.5 py-3">
                          <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                            #{String(rec?.id ?? "-")}
                          </span>
                        </td>
                        <td className="min-w-[180px] px-3.5 py-3 font-semibold text-slate-900 dark:text-slate-100">
                          {rec?.nama_penuh || "-"}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 font-mono text-slate-700 tabular-nums dark:text-slate-300">
                          {maskNoKp(rec?.no_kp)}
                        </td>
                        <td className="min-w-[190px] px-3.5 py-3">
                          <p className="break-all font-mono text-xs font-semibold text-sky-700 dark:text-sky-400">
                            {fullEmail}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            Username: {rec?.username || "-"}
                          </p>
                        </td>
                        <td className="min-w-[210px] px-3.5 py-3">
                          {delimaEmail ? (
                            <>
                              <p className="break-all font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                                {delimaEmail}
                              </p>
                              {delimaStatus === "PINDAH_SEKOLAH" ? (
                                <span className="mt-1 inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300">
                                  {delimaSchoolName
                                    ? `Pindah Sekolah: ${delimaSchoolName}`
                                    : "Padanan Nama Unik (Pindah Sekolah)"}
                                </span>
                              ) : delimaSchoolName ? (
                                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                                  Sekolah DELIMa: {delimaSchoolName}
                                </p>
                              ) : null}
                            </>
                          ) : delimaStatus === "NAMA_BERTINDIH" ? (
                            <span className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300">
                              Nama Bertindih (Perlu Semakan)
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-slate-500">
                              Tiada padanan
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3">
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${
                              isGuru
                                ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                                : "bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-400"
                            }`}
                          >
                            {roleVal}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-xs">
                          {rec?.sudah_maklum ? (
                            <span className="font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                              {formatTimestamp(rec?.tarikh_maklum)}
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300">
                              Belum Maklum
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleEditUserSchool(rec)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 transition-colors duration-150 hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] dark:border-sky-800/80 dark:bg-sky-950/60 dark:text-sky-400 dark:hover:bg-sky-900/60 dark:focus-visible:ring-sky-400"
                          >
                            <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>Tukar Sekolah</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </DialogModal>
  );
}

export default AdminDrilldownModal;