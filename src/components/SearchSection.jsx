import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  RotateCcw,
  Search,
  ShieldCheck
} from "lucide-react";
import { envReady, getSupabase } from "../lib/config";
import {
  buildDelimaEmail,
  buildFullEmail,
  formatNumber,
  formatTimestamp,
  maskEmail,
  maskNoKp,
  sanitizeNoKp,
  writeTextToClipboard
} from "../lib/formatters";
import {
  getTurnstileSiteKey,
  loadTurnstileScript,
  removeTurnstileWidget,
  renderTurnstileWidget,
  resetTurnstileWidget,
  verifyTurnstileServerSide
} from "../lib/turnstile";

const EMAIL_LOGIN_URL = "https://email.melaka.my/auth/login.html";

const FEEDBACK_STYLES = Object.freeze({
  info: {
    box: "border-blue-200 bg-blue-50/90 text-blue-900 dark:border-blue-800/80 dark:bg-blue-950/50 dark:text-blue-200",
    Icon: Info
  },
  success: {
    box: "border-emerald-200 bg-emerald-50/90 text-emerald-900 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-200",
    Icon: CheckCircle2
  },
  warning: {
    box: "border-amber-200 bg-amber-50/90 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200",
    Icon: AlertTriangle
  },
  error: {
    box: "border-red-200 bg-red-50/90 text-red-900 dark:border-red-800/80 dark:bg-red-950/50 dark:text-red-200",
    Icon: AlertCircle
  }
});

function FeedbackBanner({ feedback }) {
  if (!feedback || !feedback.message) {
    return null;
  }
  const style = FEEDBACK_STYLES[feedback.type] || FEEDBACK_STYLES.info;
  const IconComponent = style.Icon;
  const isError = feedback.type === "error";

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      className={`mt-4 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium leading-relaxed motion-safe:animate-fade-in sm:text-sm ${style.box}`}
    >
      <IconComponent className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 break-words tabular-nums">{feedback.message}</p>
    </div>
  );
}

function ResultSkeletonCard() {
  return (
    <div
      aria-hidden="true"
      className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className="flex-1 space-y-2">
          <div className="h-5 w-16 rounded-md bg-slate-200/80 motion-safe:skeleton-shimmer dark:bg-slate-700/70" />
          <div className="h-5 w-52 rounded-lg bg-slate-200/80 motion-safe:skeleton-shimmer dark:bg-slate-700/70" />
          <div className="h-4 w-64 rounded-lg bg-slate-200/80 motion-safe:skeleton-shimmer dark:bg-slate-700/70" />
        </div>
        <div className="h-6 w-24 rounded-full bg-slate-200/80 motion-safe:skeleton-shimmer dark:bg-slate-700/70" />
      </div>
      <div className="mt-4 h-24 w-full rounded-xl bg-slate-100 motion-safe:skeleton-shimmer dark:bg-slate-800/70" />
      <div className="mt-3 h-16 w-full rounded-xl bg-slate-100 motion-safe:skeleton-shimmer dark:bg-slate-800/70" />
    </div>
  );
}

export function SearchSection({
  refreshSignal = 0,
  onStatsChanged,
  onSearchResults
}) {
  const [noKpInput, setNoKpInput] = useState("");
  const [activeSearchNoKp, setActiveSearchNoKp] = useState("");
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [turnstileSiteKey, setTurnstileSiteKey] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");

  const [revealedEmailIds, setRevealedEmailIds] = useState(() => new Set());
  const [revealedDelimaIds, setRevealedDelimaIds] = useState(() => new Set());
  const [copyTriggeredIds, setCopyTriggeredIds] = useState(() => new Set());
  const [pendingConfirmIds, setPendingConfirmIds] = useState(() => new Set());
  const [copyErrorById, setCopyErrorById] = useState({});
  const [delimaErrorById, setDelimaErrorById] = useState({});

  const mountedRef = useRef(true);
  const inputRef = useRef(null);
  const turnstileContainerRef = useRef(null);
  const turnstileWidgetIdRef = useRef(null);
  const turnstileTokenRef = useRef("");
  const lastDarkRef = useRef(false);

  const searchAbortRef = useRef(null);
  const searchSessionRef = useRef(0);
  const activeSearchNoKpRef = useRef("");
  const copyTriggeredIdsRef = useRef(new Set());
  const pendingConfirmIdsRef = useRef(new Set());
  const lastRefreshSignalRef = useRef(refreshSignal);
  const executeSearchRef = useRef(null);

  const searchHeadingId = useId();
  const resultsHeadingId = useId();
  const inputId = useId();
  const noticeId = useId();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (searchAbortRef.current) {
        searchAbortRef.current.abort();
        searchAbortRef.current = null;
      }
      if (turnstileWidgetIdRef.current !== null) {
        removeTurnstileWidget(turnstileWidgetIdRef.current);
        turnstileWidgetIdRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    turnstileTokenRef.current = turnstileToken;
  }, [turnstileToken]);

  useEffect(() => {
    activeSearchNoKpRef.current = activeSearchNoKp;
  }, [activeSearchNoKp]);

  useEffect(() => {
    let cancelled = false;

    async function initSiteKey() {
      try {
        await envReady;
        if (cancelled) {
          return;
        }
        const siteKey = getTurnstileSiteKey();
        if (siteKey) {
          setTurnstileSiteKey(siteKey);
        }
      } catch {
        return;
      }
    }

    initSiteKey();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!turnstileSiteKey || !turnstileContainerRef.current) {
      return undefined;
    }

    let cancelled = false;
    lastDarkRef.current = document.documentElement.classList.contains("dark");

    async function mountWidget() {
      const container = turnstileContainerRef.current;
      if (!container || cancelled) {
        return;
      }

      if (turnstileWidgetIdRef.current !== null) {
        removeTurnstileWidget(turnstileWidgetIdRef.current);
        turnstileWidgetIdRef.current = null;
      }
      setTurnstileToken("");
      turnstileTokenRef.current = "";

      try {
        await loadTurnstileScript();
        if (cancelled || !turnstileContainerRef.current) {
          return;
        }
        const widgetId = await renderTurnstileWidget(turnstileContainerRef.current, {
          callback: (token) => {
            if (!mountedRef.current) {
              return;
            }
            const cleaned = String(token || "");
            turnstileTokenRef.current = cleaned;
            setTurnstileToken(cleaned);
          },
          onExpired: () => {
            if (!mountedRef.current) {
              return;
            }
            turnstileTokenRef.current = "";
            setTurnstileToken("");
          },
          onError: () => {
            if (!mountedRef.current) {
              return;
            }
            turnstileTokenRef.current = "";
            setTurnstileToken("");
          }
        });

        if (cancelled) {
          if (widgetId !== null && widgetId !== undefined) {
            removeTurnstileWidget(widgetId);
          }
          return;
        }
        turnstileWidgetIdRef.current = widgetId ?? null;
      } catch {
        if (!cancelled) {
          setFeedback({
            type: "warning",
            message: "Gagal memuatkan widget pengesahan keselamatan (CAPTCHA). Sila muat semula halaman."
          });
        }
      }
    }

    mountWidget();

    const observer = new MutationObserver(() => {
      const isDarkNow = document.documentElement.classList.contains("dark");
      if (isDarkNow !== lastDarkRef.current) {
        lastDarkRef.current = isDarkNow;
        mountWidget();
      }
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"]
    });

    return () => {
      cancelled = true;
      observer.disconnect();
      if (turnstileWidgetIdRef.current !== null) {
        removeTurnstileWidget(turnstileWidgetIdRef.current);
        turnstileWidgetIdRef.current = null;
      }
      turnstileTokenRef.current = "";
      setTurnstileToken("");
    };
  }, [turnstileSiteKey]);

  const clearTurnstile = useCallback(() => {
    turnstileTokenRef.current = "";
    setTurnstileToken("");
    if (turnstileWidgetIdRef.current !== null) {
      resetTurnstileWidget(turnstileWidgetIdRef.current);
    }
  }, []);

  const executeSearch = useCallback(async (rawNoKp, silentRefresh = false) => {
    const cleanedNoKp = sanitizeNoKp(rawNoKp);

    if (cleanedNoKp.length !== 12) {
      if (!silentRefresh) {
        setResults([]);
        onSearchResults?.([]);
        setFeedback({
          type: "error",
          message: "Sila masukkan 12 digit No. Kad Pengenalan anda tanpa tanda \"-\" atau aksara lain."
        });
      }
      return;
    }

    const activeToken = turnstileTokenRef.current;
    if (!silentRefresh && turnstileSiteKey && !activeToken) {
      setResults([]);
      onSearchResults?.([]);
      setFeedback({
        type: "warning",
        message: "Sila lengkapkan pengesahan keselamatan (CAPTCHA) terlebih dahulu sebelum membuat carian."
      });
      return;
    }

    if (searchAbortRef.current) {
      searchAbortRef.current.abort();
    }

    const controller = new AbortController();
    searchAbortRef.current = controller;
    searchSessionRef.current += 1;
    const sessionId = searchSessionRef.current;

    activeSearchNoKpRef.current = cleanedNoKp;
    setActiveSearchNoKp(cleanedNoKp);

    if (!silentRefresh) {
      setIsSearching(true);
    }

    try {
      await envReady;
      if (controller.signal.aborted || !mountedRef.current || sessionId !== searchSessionRef.current) {
        return;
      }

      if (!silentRefresh && turnstileSiteKey) {
        await verifyTurnstileServerSide(activeToken, controller.signal);
        if (controller.signal.aborted || !mountedRef.current || sessionId !== searchSessionRef.current) {
          return;
        }
      }

      const supabase = await getSupabase();
      if (controller.signal.aborted || !mountedRef.current || sessionId !== searchSessionRef.current) {
        return;
      }

      let query = supabase.rpc("meldotmy_cari_pengguna", {
        p_no_kp: cleanedNoKp,
        p_nama_sekolah: null
      });

      if (typeof query.abortSignal === "function") {
        query = query.abortSignal(controller.signal);
      }

      const response = await query;
      if (controller.signal.aborted || !mountedRef.current || sessionId !== searchSessionRef.current) {
        return;
      }

      if (response.error) {
        throw new Error(response.error.message);
      }

      const rows = Array.isArray(response.data) ? response.data : [];

      if (silentRefresh) {
        const confirmedIds = new Set(
          rows.filter((item) => item && item.sudah_maklum).map((item) => item.id)
        );
        const nextTriggered = new Set();
        copyTriggeredIdsRef.current.forEach((id) => {
          if (confirmedIds.has(id)) {
            nextTriggered.add(id);
          }
        });
        copyTriggeredIdsRef.current = nextTriggered;
        setCopyTriggeredIds(nextTriggered);
      } else {
        copyTriggeredIdsRef.current = new Set();
        setCopyTriggeredIds(new Set());
        setRevealedEmailIds(new Set());
        setRevealedDelimaIds(new Set());
        setCopyErrorById({});
        setDelimaErrorById({});
      }

      setResults(rows);
      onSearchResults?.(rows);

      if (rows.length === 0) {
        setFeedback({
          type: "warning",
          message: `Tiada rekod ditemui bagi No. KP ${cleanedNoKp}. Sila semak semula 12 digit No. Kad Pengenalan anda (tanpa tanda "-").`
        });
      } else if (!silentRefresh) {
        setFeedback({
          type: "info",
          message: "Carian berjaya. Klik butang \"Salin Emel\" untuk menyalin alamat emel rasmi penuh ke papan keratan."
        });
      }
    } catch (err) {
      if (err?.name === "AbortError" || controller.signal.aborted || !mountedRef.current || sessionId !== searchSessionRef.current) {
        return;
      }
      if (!silentRefresh) {
        setResults([]);
        onSearchResults?.([]);
        setFeedback({
          type: "error",
          message: `Ralat semasa membuat carian: ${err?.message || "Sila cuba sebentar lagi."}`
        });
      }
    } finally {
      if (searchAbortRef.current === controller) {
        searchAbortRef.current = null;
        if (mountedRef.current) {
          setIsSearching(false);
        }
      }
      if (!silentRefresh && mountedRef.current && sessionId === searchSessionRef.current) {
        clearTurnstile();
      }
    }
  }, [clearTurnstile, onSearchResults, turnstileSiteKey]);

  useEffect(() => {
    executeSearchRef.current = executeSearch;
  }, [executeSearch]);

  useEffect(() => {
    if (refreshSignal === lastRefreshSignalRef.current) {
      return;
    }
    lastRefreshSignalRef.current = refreshSignal;
    const currentIc = activeSearchNoKpRef.current;
    if (currentIc && currentIc.length === 12) {
      executeSearchRef.current?.(currentIc, true);
    }
  }, [refreshSignal]);

  function handleNoKpChange(event) {
    const digitsOnly = sanitizeNoKp(event.target.value).slice(0, 12);
    setNoKpInput(digitsOnly);
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    executeSearch(noKpInput, false);
  }

  function handleResetSearch() {
    if (searchAbortRef.current) {
      searchAbortRef.current.abort();
      searchAbortRef.current = null;
    }
    searchSessionRef.current += 1;
    activeSearchNoKpRef.current = "";
    copyTriggeredIdsRef.current = new Set();

    setNoKpInput("");
    setActiveSearchNoKp("");
    setResults([]);
    setIsSearching(false);
    setFeedback(null);
    setRevealedEmailIds(new Set());
    setRevealedDelimaIds(new Set());
    setCopyTriggeredIds(new Set());
    setCopyErrorById({});
    setDelimaErrorById({});
    clearTurnstile();
    onSearchResults?.([]);
    inputRef.current?.focus();
  }

  async function handleConfirmationToggle(record, nextChecked, emailRevealedOverride = false) {
    const recordId = record?.id;
    const activeIc = sanitizeNoKp(activeSearchNoKpRef.current);
    const activeSession = searchSessionRef.current;

    if (!recordId || activeIc.length !== 12 || pendingConfirmIdsRef.current.has(recordId)) {
      return;
    }

    pendingConfirmIdsRef.current.add(recordId);
    setPendingConfirmIds(new Set(pendingConfirmIdsRef.current));

    try {
      await envReady;
      const supabase = await getSupabase();

      const response = await supabase.rpc("meldotmy_sahkan_maklum", {
        p_id: recordId,
        p_no_kp: activeIc,
        p_sudah_maklum: Boolean(nextChecked)
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      const updatedRows = Array.isArray(response.data) ? response.data : [];
      const updated = updatedRows.length > 0 ? updatedRows[0] : null;
      if (!updated) {
        throw new Error("Rekod pengesahan tidak ditemui.");
      }

      if (!mountedRef.current || activeSession !== searchSessionRef.current) {
        return;
      }

      const confirmed = Boolean(updated.sudah_maklum);
      const nextTimestamp = updated.tarikh_maklum || null;
      const nextUpdatedAt = updated.updated_at || new Date().toISOString();

      setResults((prev) =>
        prev.map((item) =>
          item.id === recordId
            ? {
                ...item,
                sudah_maklum: confirmed,
                tarikh_maklum: nextTimestamp,
                updated_at: nextUpdatedAt
              }
            : item
        )
      );

      if (!confirmed) {
        copyTriggeredIdsRef.current.delete(recordId);
        setCopyTriggeredIds((prev) => {
          if (!prev.has(recordId)) {
            return prev;
          }
          const next = new Set(prev);
          next.delete(recordId);
          return next;
        });
      }

      await onStatsChanged?.();

      const fullEmail = buildFullEmail(record);
      const isRevealed = emailRevealedOverride || revealedEmailIds.has(recordId);
      const statusEmailLabel = isRevealed ? fullEmail : maskEmail(fullEmail);

      if (mountedRef.current && activeSession === searchSessionRef.current) {
        setFeedback({
          type: "success",
          message: confirmed
            ? `Pengesahan makluman bagi ${statusEmailLabel} telah berjaya direkodkan.`
            : `Status makluman bagi ${statusEmailLabel} telah dikemas kini kepada Belum Maklum.`
        });
      }
    } catch (err) {
      if (mountedRef.current && activeSession === searchSessionRef.current) {
        setFeedback({
          type: "error",
          message: `Gagal mengemas kini pengesahan: ${err?.message || "Ralat tidak diketahui."}`
        });
      }
    } finally {
      pendingConfirmIdsRef.current.delete(recordId);
      if (mountedRef.current) {
        setPendingConfirmIds(new Set(pendingConfirmIdsRef.current));
      }
    }
  }

  async function handleCopyEmail(record) {
    const fullEmail = buildFullEmail(record);
    if (!fullEmail) {
      return;
    }

    const activeSession = searchSessionRef.current;
    const copied = await writeTextToClipboard(fullEmail);
    if (!mountedRef.current || activeSession !== searchSessionRef.current) {
      return;
    }

    if (!copied) {
      const errorMsg = "Tidak dapat menyalin secara automatik. Sila salin alamat emel secara manual.";
      setCopyErrorById((prev) => ({ ...prev, [record.id]: errorMsg }));
      setFeedback({ type: "warning", message: errorMsg });
      return;
    }

    setCopyErrorById((prev) => {
      if (!prev[record.id]) {
        return prev;
      }
      const next = { ...prev };
      delete next[record.id];
      return next;
    });

    const isFirstCopyClick = !copyTriggeredIdsRef.current.has(record.id);

    setRevealedEmailIds((prev) => {
      if (prev.has(record.id)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(record.id);
      return next;
    });

    copyTriggeredIdsRef.current.add(record.id);
    setCopyTriggeredIds((prev) => {
      if (prev.has(record.id)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(record.id);
      return next;
    });

    if (
      isFirstCopyClick &&
      !record.sudah_maklum &&
      !pendingConfirmIdsRef.current.has(record.id)
    ) {
      await handleConfirmationToggle(record, true, true);
    }
  }

  async function handleCopyDelimaEmail(record) {
    const delimaEmail = buildDelimaEmail(record);
    if (!delimaEmail) {
      return;
    }

    const activeSession = searchSessionRef.current;
    const copied = await writeTextToClipboard(delimaEmail);
    if (!mountedRef.current || activeSession !== searchSessionRef.current) {
      return;
    }

    if (!copied) {
      const errorMsg = "Tidak dapat menyalin secara automatik. Sila salin alamat emel DELIMa secara manual.";
      setDelimaErrorById((prev) => ({ ...prev, [record.id]: errorMsg }));
      setFeedback({ type: "warning", message: errorMsg });
      return;
    }

    setDelimaErrorById((prev) => {
      if (!prev[record.id]) {
        return prev;
      }
      const next = { ...prev };
      delete next[record.id];
      return next;
    });

    setRevealedDelimaIds((prev) => {
      if (prev.has(record.id)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(record.id);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <section
        aria-labelledby={searchHeadingId}
        className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-colors duration-150 dark:border-slate-800 dark:bg-slate-900 sm:p-6"
      >
        <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
          <h2
            id={searchHeadingId}
            className="text-base font-bold text-slate-900 dark:text-slate-100 sm:text-lg"
          >
            Semakan Akaun Emel @melaka.my
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
            Atas faktor privasi, senarai penuh tidak dipaparkan secara terbuka dan alamat emel rasmi penuh disalin secara automatik apabila butang{" "}
            <strong className="font-semibold text-slate-900 dark:text-slate-100">Salin Emel</strong>{" "}
            diklik. Sila buat carian menggunakan{" "}
            <strong className="font-semibold text-slate-900 dark:text-slate-100">No. Kad Pengenalan (12 digit)</strong>{" "}
            sahaja.
          </p>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-5 space-y-4" noValidate>
          <div className="max-w-md min-w-0">
            <label
              htmlFor={inputId}
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200 sm:text-sm"
            >
              No. Kad Pengenalan{" "}
              <span className="text-red-600 dark:text-red-400" aria-hidden="true">*</span>
            </label>
            <input
              ref={inputRef}
              id={inputId}
              name="no_kp"
              type="text"
              inputMode="numeric"
              pattern="[0-9]{12}"
              maxLength={12}
              required
              autoComplete="off"
              aria-describedby={noticeId}
              value={noKpInput}
              onChange={handleNoKpChange}
              placeholder="Contoh: 060315040205"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-slate-900 tabular-nums placeholder:font-sans placeholder:text-slate-400 transition-colors duration-150 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-400"
            />
            <p
              id={noticeId}
              className="mt-2 rounded-lg border border-blue-200/90 bg-blue-50/80 px-3 py-2 text-xs font-medium leading-relaxed text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/40 dark:text-blue-200"
            >
              Makluman: Sila masukkan 12 digit No. Kad Pengenalan anda{" "}
              <strong>tanpa tanda &ldquo;-&rdquo;</strong> (Contoh:{" "}
              <span className="font-mono font-semibold tabular-nums">060315040205</span>, bukan{" "}
              <span className="font-mono line-through tabular-nums">060315-04-0205</span>).
            </p>
          </div>

          {turnstileSiteKey && (
            <div className="pt-1">
              <div className="mb-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <span>Pengesahan keselamatan pelayar</span>
              </div>
              <div ref={turnstileContainerRef} className="min-h-[65px] overflow-x-auto" />
            </div>
          )}

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={isSearching}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {isSearching ? (
                <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <Search className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isSearching ? "Mencari..." : "Semak Emel"}</span>
            </button>
            <button
              type="button"
              onClick={handleResetSearch}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Set Semula Carian</span>
            </button>
          </div>
        </form>

        <FeedbackBanner feedback={feedback} />
      </section>

      {isSearching && results.length === 0 && (
        <section aria-busy="true" aria-label="Memuatkan keputusan carian" className="space-y-4">
          <ResultSkeletonCard />
        </section>
      )}

      {results.length > 0 && (
        <section aria-labelledby={resultsHeadingId} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id={resultsHeadingId}
              className="text-base font-bold text-slate-900 dark:text-slate-100 sm:text-lg"
            >
              Keputusan Semakan Akaun
            </h2>
            <span className="inline-flex items-center rounded-full border border-blue-200/80 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 tabular-nums dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300">
              {formatNumber(results.length)} Akaun Ditemui
            </span>
          </div>

          <div className="space-y-4">
            {results.map((record) => {
              const fullEmail = buildFullEmail(record);
              const maskedEmail = maskEmail(fullEmail);
              const isEmailRevealed = revealedEmailIds.has(record.id);
              const isCopyActive = copyTriggeredIds.has(record.id);
              const isConfirmPending = pendingConfirmIds.has(record.id);
              const isConfirmed = Boolean(record.sudah_maklum);
              const isGuru = String(record.jenis_id || "").toUpperCase() === "GURU";
              const displayEmail = isEmailRevealed ? fullEmail : maskedEmail;
              const displayUsername = isEmailRevealed
                ? record.username || "-"
                : maskedEmail.split("@")[0];

              const rawDelimaEmail = buildDelimaEmail(record);
              const delimaStatus = String(record.status_padanan_delima || "TIADA").toUpperCase();
              const isDelimaRevealed = revealedDelimaIds.has(record.id);
              const delimaSchoolName = record.sekolah_delima
                ? String(record.sekolah_delima).trim()
                : "";

              const copyErrorMsg = copyErrorById[record.id] || "";
              const delimaErrorMsg = delimaErrorById[record.id] || "";
              const checkboxId = `confirm-maklum-${record.id}`;

              return (
                <article
                  key={record.id}
                  data-record-id={String(record.id)}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-colors duration-150 motion-safe:animate-fade-up dark:border-slate-800 dark:bg-slate-900 sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                    <div className="min-w-0 flex-1">
                      <span
                        className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                          isGuru
                            ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                            : "bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300"
                        }`}
                      >
                        {String(record.jenis_id || "PENGGUNA").toUpperCase()}
                      </span>

                      <h3 className="mt-2 break-words text-base font-bold text-slate-900 dark:text-slate-100 sm:text-lg">
                        {record.nama_penuh || "-"}
                      </h3>
                      <p className="mt-1 break-words text-xs font-medium text-slate-600 dark:text-slate-300 sm:text-sm">
                        {record.nama_sekolah || "-"}
                      </p>
                      <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        No. KP: {maskNoKp(record.no_kp)}
                      </p>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-semibold ${
                        isConfirmed
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300"
                      }`}
                    >
                      {isConfirmed ? "Sudah Maklum" : "Belum Maklum"}
                    </span>
                  </div>

                  <div className="mt-4 rounded-xl border border-slate-200/90 bg-slate-50/90 p-4 dark:border-slate-700/80 dark:bg-slate-800/60">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Alamat Emel Rasmi Melaka dot My
                    </p>

                    <div className="mt-2 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="break-all font-mono text-base font-bold text-blue-700 dark:text-blue-400 sm:text-lg">
                          {displayEmail}
                        </p>
                        <p className="mt-0.5 break-all text-xs text-slate-500 dark:text-slate-400">
                          Username: {displayUsername}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopyEmail(record)}
                        className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold shadow-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 active:scale-[0.98] ${
                          isCopyActive
                            ? "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:ring-emerald-500 dark:border-emerald-500 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 focus-visible:ring-blue-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                        }`}
                      >
                        {isCopyActive ? (
                          <Check className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>{isCopyActive ? "Emel Disalin" : "Salin Emel"}</span>
                      </button>
                    </div>

                    {copyErrorMsg && (
                      <p
                        role="alert"
                        className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-700/80 dark:bg-amber-950/60 dark:text-amber-200"
                      >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{copyErrorMsg}</span>
                      </p>
                    )}

                    {!isCopyActive ? (
                      <p className="mt-3 rounded-lg border border-blue-200/90 bg-blue-50/90 px-3 py-2 text-xs font-medium leading-relaxed text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/45 dark:text-blue-200">
                        Makluman: Sila klik butang &ldquo;Salin Emel&rdquo; di atas untuk menyalin alamat emel rasmi penuh ke papan keratan serta memaparkan pautan log masuk emel @melaka.my.
                      </p>
                    ) : (
                      <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/85 p-3.5 motion-safe:animate-fade-in dark:border-emerald-800/80 dark:bg-emerald-950/45">
                        <p className="text-xs font-semibold leading-relaxed text-emerald-900 dark:text-emerald-200">
                          Alamat emel rasmi @melaka.my telah disalin ke papan keratan. Sila tampal (paste) alamat emel tersebut dan gunakan kata laluan yang dibekalkan oleh pentadbir sekolah/unit untuk log masuk:
                        </p>
                        <a
                          href={EMAIL_LOGIN_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-[0.98] dark:bg-blue-600 dark:hover:bg-blue-500 sm:w-auto sm:text-sm"
                        >
                          <span>Log Masuk Emel @melaka.my</span>
                          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                        </a>
                      </div>
                    )}
                  </div>

                  {rawDelimaEmail ? (
                    <div className="mt-3 rounded-xl border border-teal-200/90 bg-teal-50/55 p-4 dark:border-teal-800/70 dark:bg-teal-950/35">
                      <p className="text-xs font-semibold uppercase tracking-wide text-teal-800 dark:text-teal-300">
                        Alamat Emel DELIMa (Padanan Rekod Harian)
                      </p>
                      <div className="mt-2 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="break-all font-mono text-sm font-bold text-teal-800 dark:text-teal-300 sm:text-base">
                            {isDelimaRevealed ? rawDelimaEmail : maskEmail(rawDelimaEmail)}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                            {delimaStatus === "PINDAH_SEKOLAH"
                              ? delimaSchoolName
                                ? `Status padanan: Padanan nama unik (Sekolah rekod DELIMa: ${delimaSchoolName})`
                                : "Status padanan: Padanan nama unik rentas sekolah"
                              : delimaSchoolName
                                ? `Status padanan: Padanan nama & sekolah disahkan (Sekolah rekod DELIMa: ${delimaSchoolName})`
                                : "Status padanan: Padanan nama & sekolah disahkan"}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCopyDelimaEmail(record)}
                          className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold shadow-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 active:scale-[0.98] ${
                            isDelimaRevealed
                              ? "border-teal-600 bg-teal-600 text-white hover:bg-teal-700 dark:border-teal-500 dark:hover:bg-teal-500"
                              : "border-teal-300 bg-white text-teal-800 hover:bg-teal-100 dark:border-teal-700 dark:bg-slate-900 dark:text-teal-300 dark:hover:bg-teal-950/60"
                          }`}
                        >
                          {isDelimaRevealed ? (
                            <Check className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Copy className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>{isDelimaRevealed ? "Emel DELIMa Disalin" : "Salin Emel DELIMa"}</span>
                        </button>
                      </div>

                      {delimaErrorMsg && (
                        <p
                          role="alert"
                          className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-700/80 dark:bg-amber-950/60 dark:text-amber-200"
                        >
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{delimaErrorMsg}</span>
                        </p>
                      )}
                    </div>
                  ) : delimaStatus === "NAMA_BERTINDIH" ? (
                    <div className="mt-3 rounded-xl border border-rose-200/90 bg-rose-50/75 p-4 dark:border-rose-800/70 dark:bg-rose-950/40">
                      <p className="text-xs font-semibold uppercase tracking-wide text-rose-800 dark:text-rose-300">
                        Alamat Emel DELIMa
                      </p>
                      <p className="mt-1.5 text-xs font-medium leading-relaxed text-rose-800 dark:text-rose-200">
                        Padanan nama penuh bertindih dengan rekod di sekolah lain. Atas faktor keselamatan privasi, sila hubungi pentadbir sekolah atau Helpdesk untuk pengesahan ID DELIMa anda.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/75 p-4 dark:border-slate-700/70 dark:bg-slate-800/45">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Alamat Emel DELIMa
                      </p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        Tiada padanan rekod emel DELIMa ditemui dalam salinan harian semasa.
                      </p>
                    </div>
                  )}

                  <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                    <label
                      htmlFor={checkboxId}
                      className={`flex min-h-[44px] items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 transition-colors duration-150 dark:border-slate-700 dark:bg-slate-900 ${
                        isConfirmPending
                          ? "cursor-wait opacity-75"
                          : "cursor-pointer hover:border-blue-300 hover:bg-blue-50/40 dark:hover:border-blue-600/70 dark:hover:bg-blue-950/30"
                      }`}
                    >
                      <input
                        id={checkboxId}
                        type="checkbox"
                        checked={isConfirmed}
                        disabled={isConfirmPending}
                        onChange={(event) => handleConfirmationToggle(record, event.target.checked)}
                        className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 accent-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-600"
                      />
                      <span className="min-w-0 flex-1 text-sm leading-snug text-slate-800 dark:text-slate-100">
                        <span className="font-semibold">
                          Saya mengesahkan bahawa saya telah maklum akan username emel @melaka.my saya di atas.
                        </span>
                        {isConfirmPending && (
                          <span className="mt-1 flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-300">
                            <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />
                            <span>Menyimpan pengesahan...</span>
                          </span>
                        )}
                        {!isConfirmPending && isConfirmed && record.tarikh_maklum && (
                          <span className="mt-1 block text-xs font-medium text-emerald-700 tabular-nums dark:text-emerald-300">
                            Disahkan pada: {formatTimestamp(record.tarikh_maklum)}
                          </span>
                        )}
                      </span>
                    </label>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

export default SearchSection;