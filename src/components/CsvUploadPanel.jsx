import { useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Info,
  Loader2,
  Upload,
  X
} from "lucide-react";
import {
  REQUIRED_HEADERS,
  cancelActiveImport,
  importCsvFile,
  isBusy as isCsvImporterBusy
} from "../lib/csv-importer";
import { formatNumber } from "../lib/formatters";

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

function formatFileSize(bytes) {
  const num = Number(bytes || 0);
  if (!Number.isFinite(num) || num <= 0) {
    return "0 B";
  }
  if (num < 1024) {
    return `${formatNumber(num)} B`;
  }
  if (num < 1024 * 1024) {
    return `${(num / 1024).toFixed(1)} KB`;
  }
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

function clampPercent(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function CsvUploadPanel({
  isAdmin = false,
  onDataUpdated
}) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [progress, setProgress] = useState(null);
  const [status, setStatus] = useState(null);

  const fileInputRef = useRef(null);
  const mountedRef = useRef(true);
  const busyRef = useRef(false);

  const headingId = useId();
  const fileInputId = useId();
  const progressTextId = useId();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (busyRef.current) {
        cancelActiveImport();
      }
    };
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      if (busyRef.current) {
        cancelActiveImport();
      }
      setSelectedFile(null);
      setIsCancelling(false);
      setProgress(null);
      setStatus(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }, [isAdmin]);

  function clearFileInput() {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleFileChange(event) {
    const file = event.target.files && event.target.files[0] ? event.target.files[0] : null;
    setSelectedFile(file);
    if (file) {
      const fileName = typeof file.name === "string" ? file.name.trim() : "";
      if (!/\.csv$/i.test(fileName)) {
        setStatus({
          type: "warning",
          title: "Format fail bukan .csv.",
          details: ["Sila pilih fail berformat .csv sahaja sebelum memulakan muat naik."]
        });
      } else {
        setStatus(null);
      }
    }
  }

  async function handleImportClick() {
    if (busyRef.current || isCsvImporterBusy()) {
      return;
    }

    if (!isAdmin) {
      setStatus({
        type: "error",
        title: "Akses tidak dibenarkan.",
        details: ["Hanya Super Admin berdaftar dan aktif dibenarkan memuat naik CSV."]
      });
      return;
    }

    const file = selectedFile || (fileInputRef.current?.files ? fileInputRef.current.files[0] : null);
    if (!file) {
      setStatus({
        type: "error",
        title: "Tiada fail CSV dipilih.",
        details: ["Sila pilih fail berformat .csv terlebih dahulu."]
      });
      return;
    }

    busyRef.current = true;
    setIsBusy(true);
    setIsCancelling(false);
    setProgress({ message: "Memulakan muat naik CSV...", percent: 0 });
    setStatus({
      type: "info",
      title: "Memulakan muat naik dan kemas kini CSV...",
      details: []
    });

    let refreshWarning = "";

    try {
      const result = await importCsvFile(file, {
        onProgress: (info) => {
          if (!mountedRef.current || !info) {
            return;
          }
          setProgress({
            message: info.message || "Memproses...",
            percent: clampPercent(info.percent)
          });
        },
        onCompleted: async (summary) => {
          if (typeof onDataUpdated === "function") {
            try {
              await onDataUpdated(summary);
            } catch {
              refreshWarning = "Data CSV telah disimpan, tetapi penyegaran paparan gagal. Sila klik Segar Semula.";
            }
          }
        }
      });

      if (!mountedRef.current) {
        return;
      }

      clearFileInput();
      const details = [
        `Jumlah baris CSV diproses: ${formatNumber(result?.rows_processed || 0)}`,
        `Sekolah baharu ditambah: ${formatNumber(result?.schools_inserted || 0)}`,
        `Rekod pengguna dikemas kini: ${formatNumber(result?.users_upserted || 0)}`
      ];
      if (refreshWarning) {
        details.push(refreshWarning);
      }

      setStatus({
        type: refreshWarning ? "warning" : "success",
        title: refreshWarning
          ? "Kemas kini CSV selesai dengan amaran penyegaran."
          : "Kemas kini data CSV selesai sepenuhnya.",
        details
      });
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
      const isAbort = err?.name === "AbortError";
      const message = err?.message || "Muat naik CSV gagal.";
      setStatus({
        type: isAbort ? "warning" : "error",
        title: isAbort ? "Muat naik CSV dibatalkan." : "Muat naik CSV gagal.",
        details: [message]
      });
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setIsBusy(false);
        setIsCancelling(false);
      }
    }
  }

  function handleCancelClick() {
    if (!busyRef.current || isCancelling) {
      return;
    }
    setIsCancelling(true);
    cancelActiveImport();
  }

  const requiredHeadersLabel = Array.isArray(REQUIRED_HEADERS)
    ? REQUIRED_HEADERS.join(", ")
    : "nama_penuh, no_kp, username, jenis_id, nama_sekolah";

  const statusTone = status ? STATUS_STYLES[status.type] || STATUS_STYLES.info : null;
  const StatusIcon = statusTone?.Icon || Info;
  const progressPercent = progress ? clampPercent(progress.percent) : 0;

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-2xl border border-blue-200/80 bg-white p-5 shadow-xs transition-colors duration-150 dark:border-blue-900/70 dark:bg-slate-900 sm:p-6"
    >
      <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
            >
              <FileSpreadsheet className="h-4 w-4" strokeWidth={2} />
            </span>
            <h2
              id={headingId}
              className="min-w-0 break-words text-sm font-bold text-slate-900 dark:text-slate-100 sm:text-base"
            >
              Muat Naik &amp; Kemas Kini Data Pukal (CSV)
            </h2>
          </div>

          <span className="inline-flex shrink-0 items-center rounded-full border border-blue-200/80 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300">
            Super Admin Sahaja
          </span>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Muat naik fail{" "}
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
            .csv
          </span>{" "}
          (lajur wajib:{" "}
          <span className="break-words font-mono text-slate-800 dark:text-slate-200">
            {requiredHeadersLabel}
          </span>
          ) untuk menambah rekod baharu atau mengemas kini maklumat sedia ada tanpa memadam status pengesahan pengguna.
        </p>
      </div>

      <div className="mt-4 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label htmlFor={fileInputId} className="sr-only">
            Pilih fail CSV untuk muat naik
          </label>
          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            accept=".csv,text/csv"
            disabled={isBusy}
            onChange={handleFileChange}
            className="block min-h-[44px] w-full min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50/70 p-1.5 text-xs text-slate-700 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={handleImportClick}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isBusy ? "Memproses..." : "Muat Naik & Kemas Kini CSV"}</span>
            </button>

            {isBusy && (
              <button
                type="button"
                disabled={isCancelling}
                onClick={handleCancelClick}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700 transition-colors duration-150 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-800/80 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-900/60"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isCancelling ? "Membatalkan..." : "Batal CSV"}</span>
              </button>
            )}
          </div>
        </div>

        {selectedFile && !isBusy && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2 text-xs text-slate-700 dark:border-slate-700/80 dark:bg-slate-800/50 dark:text-slate-200">
            <span className="min-w-0 break-all font-medium">
              Fail dipilih:{" "}
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {selectedFile.name}
              </span>{" "}
              <span className="text-slate-500 tabular-nums dark:text-slate-400">
                ({formatFileSize(selectedFile.size)})
              </span>
            </span>
            <button
              type="button"
              onClick={clearFileInput}
              aria-label="Buang fail CSV yang dipilih"
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Buang</span>
            </button>
          </div>
        )}

        {progress && (
          <div className="space-y-1.5">
            <progress
              max={100}
              value={progressPercent}
              aria-labelledby={progressTextId}
              className="progress-track-blue block h-2.5 w-full overflow-hidden rounded-full"
            />
            <p
              id={progressTextId}
              className="text-xs font-medium text-slate-600 tabular-nums dark:text-slate-300"
            >
              {progress.message} ({progressPercent}%)
            </p>
          </div>
        )}

        {status && status.title && statusTone && (
          <div
            role={status.type === "error" ? "alert" : "status"}
            aria-live={status.type === "error" ? "assertive" : "polite"}
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs motion-safe:animate-fade-in sm:text-sm ${statusTone.box}`}
          >
            <StatusIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{status.title}</p>
              {Array.isArray(status.details) && status.details.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs tabular-nums">
                  {status.details.map((line, index) => (
                    <li key={`csv-status-${index}`} className="break-words">
                      {line}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default CsvUploadPanel;