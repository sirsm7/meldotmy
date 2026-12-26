import {
  Loader2,
  LogIn,
  LogOut,
  Moon,
  ShieldCheck,
  Sun
} from "lucide-react";

export const REALTIME_STATUS_CONFIG = Object.freeze({
  connected: {
    label: "Segerak Langsung",
    badge: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-300",
    dot: "bg-emerald-600 dark:bg-emerald-400"
  },
  connecting: {
    label: "Menyambung...",
    badge: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300",
    dot: "bg-amber-500 motion-safe:animate-pulse dark:bg-amber-400"
  },
  offline: {
    label: "Luar Talian",
    badge: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300",
    dot: "bg-rose-600 dark:bg-rose-400"
  },
  disconnected: {
    label: "Mod Standard",
    badge: "border-border-subtle bg-surface-elevated text-ink-muted",
    dot: "bg-slate-400 dark:bg-slate-500"
  },
  error: {
    label: "Mod Standard",
    badge: "border-border-subtle bg-surface-elevated text-ink-muted",
    dot: "bg-slate-400 dark:bg-slate-500"
  },
  idle: {
    label: "Sedia",
    badge: "border-border-subtle bg-surface-elevated text-ink-muted",
    dot: "bg-slate-400 dark:bg-slate-500"
  }
});

export function PortalHeader({
  realtimeStatus = "idle",
  isDark = false,
  onToggleTheme,
  adminUser = null,
  isLoggingOut = false,
  onOpenLogin,
  onLogout
}) {
  const realtimeMeta =
    REALTIME_STATUS_CONFIG[realtimeStatus] || REALTIME_STATUS_CONFIG.idle;

  return (
    <header className="border-t-2 border-t-accent border-b border-border-subtle bg-surface-elevated pt-[env(safe-area-inset-top)] transition-colors duration-150">
      <div className="border-b border-border-subtle/80 bg-surface-subtle/50">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 py-1.5 pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))] sm:pl-[calc(1.5rem+env(safe-area-inset-left))] sm:pr-[calc(1.5rem+env(safe-area-inset-right))]">
          <p className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-wider text-accent">
            <span>Portal Rasmi Negeri Melaka</span>
            <span className="hidden font-mono font-normal normal-case tracking-normal text-ink-muted sm:inline">
              {" "}&bull; mdm.tech4ag.my
            </span>
          </p>

          <span
            role="status"
            aria-live="polite"
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors duration-150 ${realtimeMeta.badge}`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${realtimeMeta.dot}`}
            />
            <span>{realtimeMeta.label}</span>
          </span>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 py-4 pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))] sm:flex-row sm:items-center sm:justify-between sm:py-5 sm:pl-[calc(1.5rem+env(safe-area-inset-left))] sm:pr-[calc(1.5rem+env(safe-area-inset-right))]">
        <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
          <img
            src="/assets/icomelaka.png"
            alt="Logo Rasmi Portal Melaka dot My"
            width="900"
            height="700"
            decoding="async"
            className="h-11 w-auto shrink-0 object-contain sm:h-14"
          />

          <span
            aria-hidden="true"
            className="hidden h-10 w-px shrink-0 bg-border-subtle sm:block"
          />

          <div className="min-w-0 flex-1">
            <h1 className="break-words text-lg font-bold leading-tight tracking-tight text-ink sm:text-2xl">
              Portal Semakan &amp; Pengesahan Emel{" "}
              <span className="whitespace-nowrap font-mono text-base font-bold text-accent sm:text-xl">
                @melaka.my
              </span>
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted sm:text-sm">
              Semakan akaun dan pengesahan makluman rasmi warga sekolah Negeri Melaka.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
          <button
            type="button"
            onClick={() => onToggleTheme?.()}
            aria-label={isDark ? "Tukar ke mod cerah" : "Tukar ke mod gelap"}
            aria-pressed={isDark}
            title={isDark ? "Mod Cerah" : "Mod Gelap"}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-surface-elevated text-ink transition-colors duration-150 hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-elevated motion-safe:active:scale-[0.98] dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            )}
          </button>

          {!adminUser ? (
            <button
              type="button"
              onClick={() => onOpenLogin?.()}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-surface-elevated px-3.5 py-2 text-xs font-semibold text-ink transition-colors duration-150 hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-elevated motion-safe:active:scale-[0.98] dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <LogIn className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>Log Masuk Admin</span>
            </button>
          ) : (
            <div className="flex max-w-full flex-wrap items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/80 px-3 py-1 dark:border-sky-800/80 dark:bg-sky-950/50">
              <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-sky-800 dark:text-sky-200">
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <span>Admin:</span>
                <span className="max-w-[150px] truncate font-mono text-sky-950 dark:text-sky-100 sm:max-w-[200px]">
                  {adminUser.email || "auth.users"}
                </span>
              </span>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => onLogout?.()}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-sky-300 bg-surface-elevated px-3 py-1 text-xs font-semibold text-sky-800 transition-colors duration-150 hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-elevated motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-sky-700 dark:text-sky-200 dark:hover:bg-sky-900/60"
              >
                {isLoggingOut ? (
                  <Loader2
                    className="h-3.5 w-3.5 motion-safe:animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>Log Keluar</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export default PortalHeader;