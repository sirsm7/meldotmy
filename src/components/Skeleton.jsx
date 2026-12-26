import { Loader2 } from "lucide-react";

const LINE_WIDTH_CLASSES = Object.freeze([
  "w-full",
  "w-11/12",
  "w-4/5",
  "w-3/4",
  "w-5/6",
  "w-2/3"
]);

export function Skeleton({ className = "h-4 w-full", rounded = "rounded-lg" }) {
  return (
    <div
      aria-hidden="true"
      className={`skeleton-shimmer ${rounded} ${className}`.trim()}
    />
  );
}

export function SkeletonText({ lines = 3, className = "" }) {
  const safeCount = Number.isFinite(lines)
    ? Math.max(1, Math.min(8, Math.round(lines)))
    : 3;

  return (
    <div aria-hidden="true" className={`space-y-2 ${className}`.trim()}>
      {Array.from({ length: safeCount }).map((_, index) => {
        const widthClass = LINE_WIDTH_CLASSES[index % LINE_WIDTH_CLASSES.length];
        return (
          <Skeleton
            key={`sk-line-${index}`}
            className={`h-3.5 ${widthClass}`}
          />
        );
      })}
    </div>
  );
}

export function SkeletonStat({
  valueClassName = "h-7 w-24",
  metaClassName = "h-3.5 w-20",
  showBar = false
}) {
  return (
    <div aria-hidden="true" className="mt-2 space-y-2">
      <Skeleton className={valueClassName} />
      <Skeleton
        rounded={showBar ? "rounded-full" : "rounded-lg"}
        className={showBar ? "h-2 w-full" : metaClassName}
      />
    </div>
  );
}

export function SkeletonResultCard({ className = "" }) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-2xl border border-border-subtle bg-surface-elevated p-5 shadow-xs sm:p-6 ${className}`.trim()}
    >
      <div className="flex items-start justify-between gap-3 border-b border-border-subtle pb-4">
        <div className="min-w-0 flex-1 space-y-2.5">
          <Skeleton rounded="rounded-md" className="h-5 w-16" />
          <Skeleton className="h-5 w-3/4 max-w-56" />
          <Skeleton className="h-4 w-5/6 max-w-72" />
          <Skeleton className="h-3.5 w-36" />
        </div>
        <Skeleton rounded="rounded-full" className="h-6 w-24 shrink-0" />
      </div>

      <div className="mt-4 space-y-3 rounded-xl border border-border-subtle bg-surface-subtle/60 p-4">
        <Skeleton className="h-3 w-44" />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-52 max-w-full" />
            <Skeleton className="h-3.5 w-28" />
          </div>
          <Skeleton
            rounded="rounded-xl"
            className="h-11 w-full shrink-0 sm:w-32"
          />
        </div>
      </div>

      <div className="mt-3 space-y-2 rounded-xl border border-border-subtle bg-surface-subtle/40 p-4">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-4 w-3/5 max-w-60" />
      </div>
    </div>
  );
}

export function SkeletonTableRows({
  rows = 3,
  label = "Memuatkan data...",
  compact = false,
  className = ""
}) {
  const safeRows = Number.isFinite(rows)
    ? Math.max(1, Math.min(8, Math.round(rows)))
    : 3;
  const rowHeight = compact ? "h-8" : "h-10";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`space-y-3 rounded-xl border border-border-subtle bg-surface-subtle/60 ${
        compact ? "p-4" : "p-5"
      } ${className}`.trim()}
    >
      <div className="flex items-center justify-center gap-2 py-1 text-center text-xs font-medium text-ink-muted sm:text-sm">
        <Loader2
          className="h-4 w-4 shrink-0 text-accent motion-safe:animate-spin"
          aria-hidden="true"
        />
        <span>{label}</span>
      </div>
      <div aria-hidden="true" className="space-y-2.5">
        {Array.from({ length: safeRows }).map((_, index) => (
          <Skeleton
            key={`sk-row-${index}`}
            className={`${rowHeight} w-full`}
          />
        ))}
      </div>
    </div>
  );
}

export default Skeleton;