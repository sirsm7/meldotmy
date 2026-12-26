import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

const ToastContext = createContext(null);

const MAX_TOASTS = 5;

const DEFAULT_DURATIONS = Object.freeze({
  success: 4500,
  info: 4500,
  warning: 6500,
  error: 8000
});

const TONE_CONFIG = Object.freeze({
  success: {
    container: "border-emerald-200/90 border-l-4 border-l-emerald-600 dark:border-emerald-800/80 dark:border-l-emerald-500",
    iconWrap: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300",
    title: "text-emerald-950 dark:text-emerald-100",
    Icon: CheckCircle2
  },
  error: {
    container: "border-rose-200/90 border-l-4 border-l-rose-600 dark:border-rose-800/80 dark:border-l-rose-500",
    iconWrap: "bg-rose-50 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300",
    title: "text-rose-950 dark:text-rose-100",
    Icon: AlertCircle
  },
  warning: {
    container: "border-amber-200/90 border-l-4 border-l-amber-500 dark:border-amber-800/80 dark:border-l-amber-400",
    iconWrap: "bg-amber-50 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300",
    title: "text-amber-950 dark:text-amber-100",
    Icon: AlertTriangle
  },
  info: {
    container: "border-sky-200/90 border-l-4 border-l-sky-700 dark:border-sky-800/80 dark:border-l-sky-400",
    iconWrap: "bg-sky-50 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300",
    title: "text-sky-950 dark:text-sky-100",
    Icon: Info
  }
});

function normalizeType(rawType) {
  if (rawType === "success" || rawType === "error" || rawType === "warning" || rawType === "info") {
    return rawType;
  }
  return "info";
}

function normalizeDetails(rawDetails) {
  if (!Array.isArray(rawDetails)) {
    return [];
  }
  const cleaned = [];
  for (let i = 0; i < rawDetails.length; i += 1) {
    const line = String(rawDetails[i] ?? "").trim();
    if (line) {
      cleaned.push(line);
    }
  }
  return cleaned;
}

function buildToastPayload(input, fallbackType = "info") {
  if (typeof input === "string") {
    const message = input.trim();
    if (!message) {
      return null;
    }
    const type = normalizeType(fallbackType);
    return {
      type,
      title: "",
      message,
      details: [],
      duration: DEFAULT_DURATIONS[type]
    };
  }

  if (!input || typeof input !== "object") {
    return null;
  }

  const type = normalizeType(input.type ?? fallbackType);
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const message = typeof input.message === "string" ? input.message.trim() : "";
  const details = normalizeDetails(input.details);

  if (!title && !message && details.length === 0) {
    return null;
  }

  let duration = DEFAULT_DURATIONS[type];
  if (input.duration === null || input.duration === 0 || input.duration === Infinity) {
    duration = 0;
  } else if (typeof input.duration === "number" && Number.isFinite(input.duration) && input.duration > 0) {
    duration = input.duration;
  }

  return {
    type,
    title,
    message,
    details,
    duration
  };
}

function ToastItem({ item, onDismiss, onPause, onResume }) {
  const tone = TONE_CONFIG[item.type] || TONE_CONFIG.info;
  const IconComponent = tone.Icon;
  const isError = item.type === "error";

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      aria-atomic="true"
      onMouseEnter={() => onPause(item.id)}
      onMouseLeave={() => onResume(item.id)}
      onFocus={() => onPause(item.id)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          onResume(item.id);
        }
      }}
      className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border bg-surface-elevated/95 p-3.5 shadow-md backdrop-blur-sm transition-colors duration-150 motion-safe:animate-fade-up ${tone.container}`}
    >
      <div
        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${tone.iconWrap}`}
        aria-hidden="true"
      >
        <IconComponent className="h-4 w-4" strokeWidth={2} />
      </div>

      <div className="min-w-0 flex-1 space-y-1 pt-0.5">
        {item.title && (
          <p className={`break-words text-xs font-bold leading-snug sm:text-sm ${tone.title}`}>
            {item.title}
          </p>
        )}
        {item.message && (
          <p className="break-words text-xs leading-relaxed text-ink tabular-nums">
            {item.message}
          </p>
        )}
        {item.details.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-4 text-[11px] leading-snug text-ink-muted tabular-nums">
            {item.details.map((line, index) => (
              <li key={`${item.id}-d-${index}`} className="break-words">
                {line}
              </li>
            ))}
          </ul>
        )}
      </div>

      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Tutup pemberitahuan"
        className="-my-1.5 -mr-1.5 flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-ink-muted transition-colors duration-150 hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-elevated motion-safe:active:scale-[0.98]"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());
  const nextIdRef = useRef(1);

  const clearTimerById = useCallback((id) => {
    const entry = timersRef.current.get(id);
    if (!entry) {
      return;
    }
    if (entry.timerId !== null) {
      window.clearTimeout(entry.timerId);
    }
    timersRef.current.delete(id);
  }, []);

  const dismissToast = useCallback((id) => {
    clearTimerById(id);
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, [clearTimerById]);

  const clearToasts = useCallback(() => {
    timersRef.current.forEach((entry) => {
      if (entry.timerId !== null) {
        window.clearTimeout(entry.timerId);
      }
    });
    timersRef.current.clear();
    setToasts([]);
  }, []);

  const startTimer = useCallback((id, durationMs) => {
    if (!Number.isFinite(durationMs) || durationMs <= 0) {
      return;
    }
    clearTimerById(id);
    const timerId = window.setTimeout(() => {
      dismissToast(id);
    }, durationMs);
    timersRef.current.set(id, {
      timerId,
      remaining: durationMs,
      startedAt: Date.now(),
      paused: false
    });
  }, [clearTimerById, dismissToast]);

  const pauseTimer = useCallback((id) => {
    const entry = timersRef.current.get(id);
    if (!entry || entry.paused) {
      return;
    }
    if (entry.timerId !== null) {
      window.clearTimeout(entry.timerId);
    }
    const elapsed = Date.now() - entry.startedAt;
    const remaining = Math.max(1200, entry.remaining - elapsed);
    timersRef.current.set(id, {
      timerId: null,
      remaining,
      startedAt: 0,
      paused: true
    });
  }, []);

  const resumeTimer = useCallback((id) => {
    const entry = timersRef.current.get(id);
    if (!entry || !entry.paused) {
      return;
    }
    startTimer(id, entry.remaining);
  }, [startTimer]);

  const showToast = useCallback((input, fallbackType = "info") => {
    const payload = buildToastPayload(input, fallbackType);
    if (!payload) {
      return null;
    }
    const id = `toast-${nextIdRef.current}`;
    nextIdRef.current += 1;

    setToasts((prev) => {
      const next = [...prev, { ...payload, id }];
      if (next.length > MAX_TOASTS) {
        return next.slice(next.length - MAX_TOASTS);
      }
      return next;
    });

    if (payload.duration > 0) {
      startTimer(id, payload.duration);
    }

    return id;
  }, [startTimer]);

  useEffect(() => {
    const activeIds = new Set(toasts.map((item) => item.id));
    timersRef.current.forEach((_entry, id) => {
      if (!activeIds.has(id)) {
        clearTimerById(id);
      }
    });
  }, [toasts, clearTimerById]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((entry) => {
        if (entry.timerId !== null) {
          window.clearTimeout(entry.timerId);
        }
      });
      timers.clear();
    };
  }, []);

  const contextValue = useMemo(() => ({
    showToast,
    dismissToast,
    clearToasts,
    success: (input) => showToast(input, "success"),
    error: (input) => showToast(input, "error"),
    warning: (input) => showToast(input, "warning"),
    info: (input) => showToast(input, "info")
  }), [showToast, dismissToast, clearToasts]);

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      {toasts.length > 0 && (
        <div
          role="region"
          aria-label="Pemberitahuan sistem"
          className="pointer-events-none fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2.5 pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))] sm:inset-x-auto sm:right-[calc(1.25rem+env(safe-area-inset-right))] sm:bottom-[calc(1.25rem+env(safe-area-inset-bottom))] sm:items-end sm:pl-0 sm:pr-0"
        >
          {toasts.map((item) => (
            <ToastItem
              key={item.id}
              item={item}
              onDismiss={dismissToast}
              onPause={pauseTimer}
              onResume={resumeTimer}
            />
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast mesti digunakan di dalam ToastProvider.");
  }
  return ctx;
}

export default ToastProvider;