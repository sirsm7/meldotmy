import { useId } from "react";
import { Loader2, X } from "lucide-react";
import { formatNumber } from "../lib/formatters";

export function SchoolPreviewPanel({
  previewMode = "",
  previewItems = [],
  isSubmitting = false,
  onClose,
  onConfirm
}) {
  const headingId = useId();

  if (!previewMode || !Array.isArray(previewItems) || previewItems.length === 0) {
    return null;
  }

  const isDeleteMode = previewMode === "delete_orphans";
  let totalUsersAffected = 0;
  let mergeCount = 0;

  if (!isDeleteMode) {
    for (let i = 0; i < previewItems.length; i += 1) {
      totalUsersAffected += Number(previewItems[i]?.affected_users || 0);
      if (previewItems[i]?.action_type === "GABUNG") {
        mergeCount += 1;
      }
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-3 rounded-xl border border-amber-300 border-l-4 border-l-amber-500 bg-amber-50/75 p-4 motion-safe:animate-fade-in dark:border-amber-700/80 dark:border-l-amber-400 dark:bg-amber-950/40"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3
            id={headingId}
            className="text-xs font-bold text-amber-950 tabular-nums dark:text-amber-100 sm:text-sm"
          >
            {isDeleteMode
              ? `Pratonton Pengesahan Pemadaman Sekolah Kosong (${formatNumber(previewItems.length)} Sekolah)`
              : `Pratonton Impak Kemaskini Pukal (${formatNumber(previewItems.length)} Sekolah)`}
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-amber-900 tabular-nums dark:text-amber-200">
            {isDeleteMode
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
          onClick={() => onClose?.()}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-amber-300 bg-surface-elevated px-3.5 py-2 text-xs font-semibold text-amber-900 transition-colors duration-150 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2 focus-visible:ring-offset-amber-50 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-amber-700 dark:text-amber-200 dark:hover:bg-amber-900/50 dark:focus-visible:ring-offset-slate-900"
        >
          <X className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Tutup Pratonton</span>
        </button>
      </div>

      <div className="custom-scrollbar max-h-64 overflow-auto rounded-xl border border-amber-200 bg-surface-elevated dark:border-amber-800/80">
        <table className="min-w-full divide-y divide-border-subtle text-left text-xs">
          <thead className="sticky top-0 z-10 bg-surface-subtle text-ink-muted">
            <tr>
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Bil.
              </th>
              <th scope="col" className="px-3 py-2.5 font-semibold">
                {isDeleteMode
                  ? "Nama Sekolah Akan Dipadam"
                  : "Nama Sekolah Asal"}
              </th>
              {isDeleteMode ? (
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Jumlah Pengguna
                </th>
              ) : (
                <>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Nama Sekolah Baharu
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Operasi
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Akaun Terkesan
                  </th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle bg-surface-elevated">
            {previewItems.map((item, index) => (
              <tr key={`${item?.nama_lama || "item"}-${index}`}>
                <td className="px-3 py-2 font-mono text-ink-muted tabular-nums">
                  {index + 1}
                </td>
                <td className="px-3 py-2 font-medium text-ink">
                  {item?.nama_lama || "-"}
                </td>
                {isDeleteMode ? (
                  <td className="px-3 py-2 font-mono text-ink-muted tabular-nums">
                    0
                  </td>
                ) : (
                  <>
                    <td className="px-3 py-2 font-semibold text-accent">
                      {item?.nama_baharu || "-"}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          item?.action_type === "GABUNG"
                            ? "bg-purple-50 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300"
                            : "bg-sky-50 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300"
                        }`}
                      >
                        {item?.action_type === "GABUNG"
                          ? "GABUNG KE SEDIA ADA"
                          : "TUKAR NAMA"}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono font-semibold text-ink tabular-nums">
                      {formatNumber(item?.affected_users || 0)}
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
          onClick={() => onConfirm?.()}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-amber-50 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:focus-visible:ring-offset-slate-900 ${
            isDeleteMode
              ? "bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-600 dark:bg-rose-600 dark:hover:bg-rose-500"
              : "bg-emerald-700 hover:bg-emerald-800 focus-visible:ring-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          }`}
        >
          {isSubmitting && (
            <Loader2
              className="h-4 w-4 shrink-0 motion-safe:animate-spin"
              aria-hidden="true"
            />
          )}
          <span>
            {isSubmitting
              ? "Sedang Memproses..."
              : isDeleteMode
                ? "Sahkan & Padam Sekolah Kosong"
                : "Sahkan & Laksanakan Kemaskini Pukal"}
          </span>
        </button>
      </div>
    </section>
  );
}

export default SchoolPreviewPanel;