import { Inbox } from "lucide-react";

const TONE_ICON_CLASSES = Object.freeze({
  neutral: "border-border-subtle bg-surface-subtle text-ink-muted",
  accent: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/80 dark:bg-sky-950/60 dark:text-sky-300",
  warning: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300"
});

const ACTION_VARIANT_CLASSES = Object.freeze({
  secondary: "border border-slate-300 bg-surface-elevated text-ink hover:bg-surface-subtle dark:border-slate-700 dark:hover:bg-slate-800",
  primary: "border border-transparent bg-accent text-white hover:bg-accent-hover dark:text-slate-950"
});

export function EmptyState({
  icon: Icon = Inbox,
  title = "Tiada rekod ditemui",
  description = "",
  actionLabel = "",
  onAction,
  actionIcon: ActionIcon = null,
  actionVariant = "secondary",
  tone = "neutral",
  compact = false,
  className = "",
  children = null
}) {
  const iconToneClass = TONE_ICON_CLASSES[tone] || TONE_ICON_CLASSES.neutral;
  const actionClass =
    ACTION_VARIANT_CLASSES[actionVariant] || ACTION_VARIANT_CLASSES.secondary;
  const IconComponent = Icon || Inbox;
  const hasAction = Boolean(actionLabel && typeof onAction === "function");

  return (
    <div
      className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300/90 bg-surface-subtle/50 text-center motion-safe:animate-fade-in dark:border-slate-700/80 ${
        compact ? "px-4 py-6" : "px-5 py-9 sm:py-10"
      } ${className}`.trim()}
    >
      <div
        aria-hidden="true"
        className={`flex items-center justify-center rounded-xl border ${
          compact ? "h-10 w-10" : "h-11 w-11"
        } ${iconToneClass}`}
      >
        <IconComponent
          className={compact ? "h-4 w-4" : "h-5 w-5"}
          strokeWidth={1.75}
        />
      </div>

      {title && (
        <p
          className={`mt-3 max-w-md break-words font-semibold text-ink ${
            compact ? "text-xs sm:text-sm" : "text-sm sm:text-base"
          }`}
        >
          {title}
        </p>
      )}

      {description && (
        <p className="mt-1 max-w-md break-words text-xs leading-relaxed text-ink-muted sm:text-sm">
          {description}
        </p>
      )}

      {hasAction && (
        <div className="mt-4">
          <button
            type="button"
            onClick={onAction}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface motion-safe:active:scale-[0.98] sm:text-sm ${actionClass}`}
          >
            {ActionIcon && (
              <ActionIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{actionLabel}</span>
          </button>
        </div>
      )}

      {children && <div className="mt-4 w-full max-w-md">{children}</div>}
    </div>
  );
}

export default EmptyState;