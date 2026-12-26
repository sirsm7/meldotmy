import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X
} from "lucide-react";
import {
  envReady,
  getSupabase,
  notifyServerLogout,
  verifySuperAdminServer
} from "./lib/config";
import { formatNumber, normalizeSchoolArray } from "./lib/formatters";
import {
  get as idbGet,
  getWithSWR,
  invalidateKey,
  invalidateStore
} from "./lib/idb-cache";
import {
  destroy as destroyRealtime,
  init as initRealtime,
  trackRecord
} from "./lib/realtime";
import { ToastProvider, useToast } from "./components/ToastProvider";
import { PortalHeader } from "./components/PortalHeader";
import { PortalFooter } from "./components/PortalFooter";
import { StatsSection } from "./components/StatsSection";
import { SearchSection } from "./components/SearchSection";
import { HelpdeskSection } from "./components/HelpdeskSection";
import { AdminLoginModal } from "./components/AdminLoginModal";
import { AdminDrilldownModal } from "./components/AdminDrilldownModal";
import { CsvUploadPanel } from "./components/CsvUploadPanel";
import { SchoolManagerPanel } from "./components/SchoolManagerPanel";
import { MigrationPanel } from "./components/MigrationPanel";

const THEME_STORAGE_KEY = "meldotmy-theme";
const SEKOLAH_CACHE_TTL_MS = 30 * 60 * 1000;
const STATS_CACHE_TTL_MS = 2 * 60 * 1000;

const BANNER_STYLES = Object.freeze({
  info: {
    box: "border-sky-200/90 bg-sky-50/90 text-sky-900 dark:border-sky-800/80 dark:bg-sky-950/50 dark:text-sky-200",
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
    box: "border-rose-200/90 bg-rose-50/90 text-rose-900 dark:border-rose-800/80 dark:bg-rose-950/50 dark:text-rose-200",
    Icon: AlertCircle
  }
});



function readInitialDarkMode() {
  if (typeof document === "undefined") {
    return false;
  }
  return document.documentElement.classList.contains("dark");
}

function applyThemeClass(isDark) {
  if (typeof document === "undefined") {
    return;
  }
  document.documentElement.classList.toggle("dark", Boolean(isDark));
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? "dark" : "light");
  } catch {
    return;
  }
}

async function fetchSchoolsFromSupabase() {
  const supabase = await getSupabase();

  try {
    const rpcRes = await supabase.rpc("meldotmy_get_schools");
    if (!rpcRes.error && Array.isArray(rpcRes.data)) {
      return normalizeSchoolArray(rpcRes.data);
    }
  } catch {
    void 0;
  }

  const allSchools = [];
  const pageSize = 1000;
  let offset = 0;

  while (true) {
    const response = await supabase
      .from("meldotmy_sekolah")
      .select("nama_sekolah")
      .order("nama_sekolah", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (response.error) {
      throw new Error(`Gagal memuatkan senarai sekolah: ${response.error.message}`);
    }

    const rows = Array.isArray(response.data) ? response.data : [];
    for (let i = 0; i < rows.length; i += 1) {
      if (rows[i] && rows[i].nama_sekolah) {
        allSchools.push(String(rows[i].nama_sekolah).trim());
      }
    }

    if (rows.length < pageSize) {
      break;
    }
    offset += pageSize;
  }

  return normalizeSchoolArray(allSchools);
}

async function fetchDashboardStatsFromSupabase(namaSekolah) {
  const supabase = await getSupabase();
  const cleaned = namaSekolah && String(namaSekolah).trim() !== ""
    ? String(namaSekolah).trim()
    : null;

  const response = await supabase.rpc("meldotmy_get_dashboard_stats", {
    p_nama_sekolah: cleaned
  });

  if (response.error) {
    throw new Error(`Gagal memuatkan statistik papan pemuka: ${response.error.message}`);
  }

  return response.data || {};
}

function AppContent() {
  const toast = useToast();
  const workspaceHeadingId = useId();

  const [isDark, setIsDark] = useState(readInitialDarkMode);
  const [realtimeStatus, setRealtimeStatus] = useState("idle");
  const [globalBanner, setGlobalBanner] = useState(null);

  const [schools, setSchools] = useState([]);
  const [selectedSchool, setSelectedSchool] = useState("");
  const [stats, setStats] = useState(null);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [isRefreshingStats, setIsRefreshingStats] = useState(false);

  const [adminUser, setAdminUser] = useState(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [drilldownOpen, setDrilldownOpen] = useState(false);
  const [drilldownStatus, setDrilldownStatus] = useState(true);

  const [searchRefreshSignal, setSearchRefreshSignal] = useState(0);
  const [drilldownRefreshSignal, setDrilldownRefreshSignal] = useState(0);
  const [schoolManagerRefreshSignal, setSchoolManagerRefreshSignal] = useState(0);

  const mountedRef = useRef(true);
  const selectedSchoolRef = useRef("");
  const statsReqIdRef = useRef(0);
  const schoolsReqIdRef = useRef(0);
  const authCheckSeqRef = useRef(0);
  const logoutInProgressRef = useRef(false);
  const schoolManagerRef = useRef(null);
  const toastRef = useRef(toast);

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  useEffect(() => {
    selectedSchoolRef.current = selectedSchool;
  }, [selectedSchool]);

  const showBanner = useCallback((type, message) => {
    if (!mountedRef.current) {
      return;
    }
    if (!message) {
      setGlobalBanner(null);
      return;
    }
    setGlobalBanner({
      type: type || "info",
      message: String(message)
    });
  }, []);

  const applySchoolsState = useCallback((rawList) => {
    const normalized = normalizeSchoolArray(rawList);
    if (!mountedRef.current) {
      return normalized;
    }
    setSchools(normalized);
    const activeScope = selectedSchoolRef.current;
    if (activeScope && !normalized.includes(activeScope)) {
      selectedSchoolRef.current = "";
      setSelectedSchool("");
    }
    return normalized;
  }, []);

  const loadSchools = useCallback(async (forceRefresh = false) => {
    schoolsReqIdRef.current += 1;
    const reqId = schoolsReqIdRef.current;

    let effectiveForce = Boolean(forceRefresh);
    if (!effectiveForce) {
      try {
        const cachedEntry = await idbGet("meldotmy_sekolah", "all_schools");
        if (cachedEntry && (!Array.isArray(cachedEntry.data) || cachedEntry.data.length === 0)) {
          await invalidateKey("meldotmy_sekolah", "all_schools");
          effectiveForce = true;
        }
      } catch {
        void 0;
      }
    }

    const result = await getWithSWR(
      "meldotmy_sekolah",
      "all_schools",
      fetchSchoolsFromSupabase,
      {
        ttlMs: SEKOLAH_CACHE_TTL_MS,
        forceRefresh: effectiveForce,
        onUpdate: (freshList) => {
          if (!mountedRef.current || reqId !== schoolsReqIdRef.current) {
            return;
          }
          if (Array.isArray(freshList) && freshList.length > 0) {
            applySchoolsState(freshList);
          }
        }
      }
    );

    const list = Array.isArray(result?.data) ? result.data : [];
    if (list.length === 0) {
      try {
        await invalidateKey("meldotmy_sekolah", "all_schools");
      } catch {
        void 0;
      }
    }

    if (mountedRef.current && reqId === schoolsReqIdRef.current) {
      return applySchoolsState(list);
    }
    return list;
  }, [applySchoolsState]);

  const loadDashboardStats = useCallback(async (scopeOverride, forceRefresh = false) => {
    const scopeSchool = typeof scopeOverride === "string"
      ? scopeOverride
      : selectedSchoolRef.current;
    const scopeKey = scopeSchool ? `school::${scopeSchool}` : "all";

    statsReqIdRef.current += 1;
    const reqId = statsReqIdRef.current;

    const result = await getWithSWR(
      "meldotmy_stats",
      scopeKey,
      () => fetchDashboardStatsFromSupabase(scopeSchool),
      {
        ttlMs: STATS_CACHE_TTL_MS,
        forceRefresh: Boolean(forceRefresh),
        onUpdate: (freshStats) => {
          if (
            !mountedRef.current ||
            reqId !== statsReqIdRef.current ||
            scopeSchool !== selectedSchoolRef.current
          ) {
            return;
          }
          setStats(freshStats || {});
        }
      }
    );

    if (mountedRef.current && reqId === statsReqIdRef.current) {
      setStats(result?.data || {});
      setIsLoadingStats(false);
    }
    return result?.data || {};
  }, []);

  const applyAdminSessionState = useCallback((user) => {
    if (!mountedRef.current) {
      return;
    }
    const nextUser = user || null;
    setAdminUser(nextUser);
    if (!nextUser) {
      setDrilldownOpen(false);
    }
  }, []);

  const syncAdminSessionFromSupabase = useCallback(async () => {
    authCheckSeqRef.current += 1;
    const seq = authCheckSeqRef.current;
    try {
      const verified = await verifySuperAdminServer();
      if (!mountedRef.current || seq !== authCheckSeqRef.current) {
        return null;
      }
      applyAdminSessionState(verified);
      return verified;
    } catch {
      if (mountedRef.current && seq === authCheckSeqRef.current) {
        applyAdminSessionState(null);
      }
      return null;
    }
  }, [applyAdminSessionState]);

  useEffect(() => {
    mountedRef.current = true;
    let authSubscription = null;
    let cancelled = false;

    async function bootstrap() {
      try {
        await envReady;
        if (cancelled || !mountedRef.current) {
          return;
        }

        const supabase = await getSupabase();
        if (cancelled || !mountedRef.current) {
          return;
        }

        await syncAdminSessionFromSupabase();
        if (cancelled || !mountedRef.current) {
          return;
        }

        if (supabase?.auth && typeof supabase.auth.onAuthStateChange === "function") {
          const authListener = supabase.auth.onAuthStateChange((_event, session) => {
            if (!mountedRef.current) {
              return;
            }
            if (!session || !session.user) {
              authCheckSeqRef.current += 1;
              applyAdminSessionState(null);
              return;
            }
            window.setTimeout(() => {
              if (mountedRef.current && !logoutInProgressRef.current) {
                syncAdminSessionFromSupabase();
              }
            }, 0);
          });
          authSubscription = authListener?.data?.subscription || null;
        }

        await Promise.all([
          loadSchools(false),
          loadDashboardStats("", false)
        ]);

        if (cancelled || !mountedRef.current) {
          return;
        }

        initRealtime({
          onSekolahChange: () => {
            if (!mountedRef.current) {
              return;
            }
            loadSchools(true).catch(() => void 0);
            loadDashboardStats(selectedSchoolRef.current, true).catch(() => void 0);
            setSchoolManagerRefreshSignal((prev) => prev + 1);
          },
          onSyncRequired: (reason) => {
            if (!mountedRef.current) {
              return;
            }
            if (reason === "visibilitychange" || reason === "online") {
              loadDashboardStats(selectedSchoolRef.current, false).catch(() => void 0);
              setSearchRefreshSignal((prev) => prev + 1);
            }
          },
          onStatusChange: (nextStatus) => {
            if (mountedRef.current) {
              setRealtimeStatus(nextStatus || "idle");
            }
          }
        }).catch(() => {
          if (mountedRef.current) {
            setRealtimeStatus("disconnected");
          }
        });
      } catch (err) {
        if (mountedRef.current) {
          setIsLoadingStats(false);
          setRealtimeStatus("error");
          showBanner(
            "error",
            `Ralat sambungan sistem: ${err?.message || "Sila semak konfigurasi pelayan."}`
          );
        }
      }
    }

    bootstrap();

    return () => {
      cancelled = true;
      mountedRef.current = false;
      if (authSubscription && typeof authSubscription.unsubscribe === "function") {
        authSubscription.unsubscribe();
      }
      try {
        destroyRealtime();
      } catch {
        void 0;
      }
    };
  }, [applyAdminSessionState, loadDashboardStats, loadSchools, showBanner, syncAdminSessionFromSupabase]);

  function handleToggleTheme() {
    setIsDark((prev) => {
      const next = !prev;
      applyThemeClass(next);
      return next;
    });
  }

  function handleSelectSchool(nextSchool) {
    const cleaned = String(nextSchool || "");
    selectedSchoolRef.current = cleaned;
    setSelectedSchool(cleaned);
    setIsRefreshingStats(true);
    loadDashboardStats(cleaned, false)
      .catch((err) => {
        showBanner("error", err?.message || "Gagal memuatkan statistik.");
      })
      .finally(() => {
        if (mountedRef.current) {
          setIsRefreshingStats(false);
        }
      });
  }

  async function handleRefreshStats() {
    if (isRefreshingStats) {
      return;
    }
    selectedSchoolRef.current = "";
    setSelectedSchool("");
    setIsRefreshingStats(true);
    try {
      const [freshSchools] = await Promise.all([
        loadSchools(true),
        loadDashboardStats("", true)
      ]);
      const countLabel = Array.isArray(freshSchools) ? formatNumber(freshSchools.length) : "0";
      toastRef.current?.success(`Statistik disegarkan (${countLabel} sekolah).`);
    } catch (err) {
      showBanner("error", err?.message || "Gagal menyegarkan statistik.");
    } finally {
      if (mountedRef.current) {
        setIsRefreshingStats(false);
      }
    }
  }

  const handleSearchResults = useCallback((rows) => {
    if (!Array.isArray(rows)) {
      return;
    }
    for (let i = 0; i < rows.length; i += 1) {
      try {
        trackRecord("meldotmy_pengguna", rows[i]);
      } catch {
        void 0;
      }
    }
  }, []);

  const handleStatsChanged = useCallback(async () => {
    try {
      await invalidateStore("meldotmy_stats");
    } catch {
      void 0;
    }
    await loadDashboardStats(selectedSchoolRef.current, true);
  }, [loadDashboardStats]);

  const handleAdminDataUpdated = useCallback(async () => {
    await loadSchools(true);
    await loadDashboardStats(selectedSchoolRef.current, true);
    if (mountedRef.current) {
      setSearchRefreshSignal((prev) => prev + 1);
      setDrilldownRefreshSignal((prev) => prev + 1);
      setSchoolManagerRefreshSignal((prev) => prev + 1);
    }
  }, [loadDashboardStats, loadSchools]);

  const handleSchoolsUpdated = useCallback(async () => {
    await loadSchools(true);
    await loadDashboardStats(selectedSchoolRef.current, true);
    if (mountedRef.current) {
      setSearchRefreshSignal((prev) => prev + 1);
      setDrilldownRefreshSignal((prev) => prev + 1);
    }
  }, [loadDashboardStats, loadSchools]);

  function handleAdminLoginSuccess(verifiedAdmin) {
    applyAdminSessionState(verifiedAdmin);
    const label = verifiedAdmin?.email || "auth.users";
    const msg = `Log masuk Super Admin berjaya (${label}). Panel pentadbiran telah dibuka.`;
    showBanner("success", msg);
    toastRef.current?.success("Log masuk Super Admin berjaya.");
  }

  async function handleAdminLogout() {
    if (logoutInProgressRef.current) {
      return;
    }
    logoutInProgressRef.current = true;
    setIsLoggingOut(true);

    try {
      try {
        await envReady;
        const supabase = await getSupabase();
        await supabase.auth.signOut();
      } catch {
        void 0;
      }

      try {
        await notifyServerLogout();
      } catch {
        void 0;
      }
    } finally {
      authCheckSeqRef.current += 1;
      logoutInProgressRef.current = false;
      applyAdminSessionState(null);
      if (mountedRef.current) {
        setIsLoggingOut(false);
        setLoginModalOpen(false);
        showBanner("info", "Sesi Super Admin telah ditamatkan.");
        toastRef.current?.info("Sesi Super Admin telah ditamatkan.");
      }
    }
  }

  const handleAdminInvalidated = useCallback(() => {
    authCheckSeqRef.current += 1;
    applyAdminSessionState(null);
    showBanner("warning", "Sesi Super Admin telah tamat tempoh atau tidak lagi sah.");
  }, [applyAdminSessionState, showBanner]);

  function handleOpenDrilldown(targetStatus) {
    if (!adminUser) {
      return;
    }
    setDrilldownStatus(Boolean(targetStatus));
    setDrilldownOpen(true);
  }

  function handleEditUserSchoolFromDrilldown(queryVal) {
    setDrilldownOpen(false);
    schoolManagerRef.current?.openUserSchoolEditor(queryVal);
  }

  function handleBulkTransferFromDrilldown(targetSchool) {
    setDrilldownOpen(false);
    schoolManagerRef.current?.openSchoolUsersTransfer(targetSchool);
  }

  const bannerMeta = globalBanner ? BANNER_STYLES[globalBanner.type] || BANNER_STYLES.info : null;
  const BannerIcon = bannerMeta?.Icon || Info;

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-900 transition-colors duration-150 dark:bg-slate-950 dark:text-slate-100">
      <PortalHeader
        realtimeStatus={realtimeStatus}
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        adminUser={adminUser}
        isLoggingOut={isLoggingOut}
        onOpenLogin={() => setLoginModalOpen(true)}
        onLogout={handleAdminLogout}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 pt-6 pr-[max(1rem,env(safe-area-inset-right))] pb-8 pl-[max(1rem,env(safe-area-inset-left))] sm:space-y-8 sm:pt-8 sm:pr-[max(1.5rem,env(safe-area-inset-right))] sm:pb-10 sm:pl-[max(1.5rem,env(safe-area-inset-left))]">
        {globalBanner && globalBanner.message && bannerMeta && (
          <div
            role={globalBanner.type === "error" ? "alert" : "status"}
            aria-live={globalBanner.type === "error" ? "assertive" : "polite"}
            className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium leading-relaxed motion-safe:animate-fade-in sm:text-sm ${bannerMeta.box}`}
          >
            <BannerIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="min-w-0 flex-1 break-words">{globalBanner.message}</p>
            <button
              type="button"
              onClick={() => setGlobalBanner(null)}
              aria-label="Tutup mesej"
              className="-my-2 -mr-2 flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl transition-colors duration-150 hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] dark:hover:bg-white/10 dark:focus-visible:ring-sky-400"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="min-w-0 lg:col-span-7">
            <SearchSection
              refreshSignal={searchRefreshSignal}
              onStatsChanged={handleStatsChanged}
              onSearchResults={handleSearchResults}
            />
          </div>

          <aside
            aria-label="Ringkasan status dan saluran bantuan"
            className="min-w-0 space-y-6 lg:col-span-5"
          >
            <StatsSection
              schools={schools}
              selectedSchool={selectedSchool}
              onSelectSchool={handleSelectSchool}
              stats={stats}
              isLoading={isLoadingStats}
              isRefreshing={isRefreshingStats}
              onRefresh={handleRefreshStats}
              isAdmin={Boolean(adminUser)}
              onOpenDrilldown={handleOpenDrilldown}
            />

            <HelpdeskSection />
          </aside>
        </div>

        {adminUser && (
          <section
            aria-labelledby={workspaceHeadingId}
            className="space-y-6 border-t border-slate-200/80 pt-8 dark:border-slate-800"
          >
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                  Ruang Kerja Pentadbir
                </p>
                <h2
                  id={workspaceHeadingId}
                  className="mt-0.5 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-xl"
                >
                  Utiliti Pengurusan Data &amp; Sekolah
                </h2>
              </div>
              <span className="inline-flex shrink-0 items-center rounded-full border border-sky-200/80 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 dark:border-sky-800/80 dark:bg-sky-950/60 dark:text-sky-400">
                Super Admin Sahaja
              </span>
            </div>

            <div className="space-y-6">
              <CsvUploadPanel
                isAdmin={Boolean(adminUser)}
                onDataUpdated={handleAdminDataUpdated}
              />

              <SchoolManagerPanel
                ref={schoolManagerRef}
                isAdmin={Boolean(adminUser)}
                refreshSignal={schoolManagerRefreshSignal}
                onSchoolsUpdated={handleSchoolsUpdated}
                onAdminInvalidated={handleAdminInvalidated}
              />

              <MigrationPanel
                isAdmin={Boolean(adminUser)}
                onDataUpdated={handleAdminDataUpdated}
              />
            </div>
          </section>
        )}
      </main>

      <AdminLoginModal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onSuccess={handleAdminLoginSuccess}
      />

      <AdminDrilldownModal
        open={Boolean(adminUser && drilldownOpen)}
        targetStatus={drilldownStatus}
        schoolScope={selectedSchool}
        isAdmin={Boolean(adminUser)}
        refreshSignal={drilldownRefreshSignal}
        onClose={() => setDrilldownOpen(false)}
        onEditUserSchool={handleEditUserSchoolFromDrilldown}
        onBulkTransferSchool={handleBulkTransferFromDrilldown}
        onAdminInvalidated={handleAdminInvalidated}
      />

      <PortalFooter />
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
}

export default App;