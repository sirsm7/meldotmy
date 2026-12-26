import { useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Database,
  Download,
  Info,
  Loader2,
  Upload,
  X
} from "lucide-react";
import {
  MAX_JSON_FILE_BYTES,
  cancelActiveOperation,
  exportBackupJson,
  importBackupJson,
  isBusy as isMigrationBusy
} from "../lib/migration";
import { formatNumber } from "../lib/formatters";

const STATUS_STYLES = Object.freeze({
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
  const mb = num / (1024 * 1024);
  return Number.isInteger(mb) ? `${mb} MB` : `${mb.toFixed(2)} MB`;
}

function validateBackupFileSelection(file) {
  if (!file) {
    return {
      ok: false,
      title: "Tiada fail dipilih.",
      details: ["Sila pilih fail sandaran berformat .json terlebih dahulu."]
    };
  }
  const fileName = typeof file.name === "string" ? file.name.trim() : "";
  const fileType = typeof file.type === "string" ? file.type.trim().toLowerCase() : "";
  const hasJsonExt = /\.json$/i.test(fileName);
  const hasJsonMime =
    fileType === "" || fileType === "application/json" || fileType === "text/json";

  if (!hasJsonExt || !hasJsonMime) {
    return {
      ok: false,
      title: "Format fail bukan .json.",
      details: ["Hanya fail sandaran berformat .json (application/json) dibenarkan."]
    };
  }
  if (typeof file.size === "number" && file.size <= 0) {
    return {
      ok: false,
      title: "Fail sandaran JSON kosong.",
      details: ["Fail yang dipilih tidak mengandungi sebarang data (0 B). Sila pilih fail lain."]
    };
  }
  if (typeof file.size === "number" && file.size > MAX_JSON_FILE_BYTES) {
    return {
      ok: false,
      title: `Saiz fail melebihi had maksimum (${formatFileSize(MAX_JSON_FILE_BYTES)}).`,
      details: [
        `Saiz fail dipilih ialah ${formatFileSize(file.size)}. Sila gunakan fail sandaran yang sah dan tidak melebihi ${formatFileSize(MAX_JSON_FILE_BYTES)}.`
      ]
    };
  }
  return { ok: true };
}

function clampPercent(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function MigrationPanel({
  isAdmin = false,
  onDataUpdated
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [activeAction, setActiveAction] = useState("");
  const [isCancelling, setIsCancelling] = useState(false);
  const [progress, setProgress] = useState(null);
  const [status, setStatus] = useState(null);

  const fileInputRef = useRef(null);
  const mountedRef = useRef(true);
  const busyRef = useRef(false);

  const headingId = useId();
  const panelId = useId();
  const fileInputId = useId();
  const progressTextId = useId();

  const isBusy = activeAction !== "";

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (busyRef.current) {
        cancelActiveOperation();
      }
    };
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      if (busyRef.current) {
        cancelActiveOperation();
      }
      setIsExpanded(false);
      setSelectedFile(null);
      setActiveAction("");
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
    if (!file) {
      setStatus(null);
      return;
    }
    const check = validateBackupFileSelection(file);
    if (!check.ok) {
      setStatus({
        type: "warning",
        title: check.title,
        details: check.details
      });
    } else {
      setStatus(null);
    }
  }

  async function handleExportClick() {
    if (busyRef.current || isMigrationBusy()) {
      return;
    }

    if (!isAdmin) {
      setStatus({
        type: "error",
        title: "Akses tidak dibenarkan.",
        details: ["Hanya Super Admin berdaftar dan aktif dibenarkan mengeksport sandaran JSON."]
      });
      return;
    }

    busyRef.current = true;
    setActiveAction("export");
    setIsCancelling(false);
    setProgress({ message: "Memulakan eksport sandaran JSON...", percent: 0 });
    setStatus({
      type: "info",
      title: "Memulakan eksport sandaran JSON...",
      details: []
    });

    try {
      const result = await exportBackupJson({
        onProgress: (info) => {
          if (!mountedRef.current || !info) {
            return;
          }
          setProgress({
            message: info.message || "Memproses...",
            percent: clampPercent(info.percent)
          });
        }
      });

      if (!mountedRef.current) {
        return;
      }

      setStatus({
        type: "success",
        title: "Eksport sandaran JSON berjaya dimuat turun.",
        details: [
          `Nama fail: ${result?.filename || "meldotmy-backup.json"}`,
          `Jumlah sekolah: ${formatNumber(result?.counts?.meldotmy_sekolah || 0)}`,
          `Jumlah pengguna: ${formatNumber(result?.counts?.meldotmy_pengguna || 0)}`
        ]
      });
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
      const isAbort = err?.name === "AbortError";
      const message = err?.message || "Eksport gagal.";
      setStatus({
        type: isAbort ? "warning" : "error",
        title: isAbort ? "Eksport sandaran dibatalkan." : "Eksport sandaran gagal.",
        details: [message]
      });
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setActiveAction("");
        setIsCancelling(false);
      }
    }
  }

  async function handleImportClick() {
    if (busyRef.current || isMigrationBusy()) {
      return;
    }

    if (!isAdmin) {
      setStatus({
        type: "error",
        title: "Akses tidak dibenarkan.",
        details: ["Hanya Super Admin berdaftar dan aktif dibenarkan memulihkan sandaran JSON."]
      });
      return;
    }

    const file = selectedFile || (fileInputRef.current?.files ? fileInputRef.current.files[0] : null);
    const check = validateBackupFileSelection(file);
    if (!check.ok) {
      setStatus({
        type: "error",
        title: check.title,
        details: check.details
      });
      return;
    }

    busyRef.current = true;
    setActiveAction("import");
    setIsCancelling(false);
    setProgress({ message: "Mengesahkan fail sandaran JSON...", percent: 0 });
    setStatus({
      type: "info",
      title: "Mengesahkan dan memulihkan fail JSON...",
      details: []
    });

    let refreshWarning = "";

    try {
      const result = await importBackupJson(file, {
        onProgress: (info) => {
          if (!mountedRef.current || !info) {
            return;
          }
          setProgress({
            message: info.message || "Memproses...",
            percent: clampPercent(info.percent)
          });
        },
        onCompleted: async (restoredCounts) => {
          if (typeof onDataUpdated === "function") {
            try {
              await onDataUpdated(restoredCounts);
            } catch {
              refreshWarning = "Data telah dipulihkan, tetapi penyegaran paparan gagal. Sila klik Segar Semula.";
            }
          }
        }
      });

      if (!mountedRef.current) {
        return;
      }

      clearFileInput();
      const details = [
        `Rekod sekolah dipulihkan: ${formatNumber(result?.counts?.meldotmy_sekolah || 0)}`,
        `Rekod pengguna dipulihkan: ${formatNumber(result?.counts?.meldotmy_pengguna || 0)}`,
        "Jujukan ID pangkalan data telah diselaraskan semula."
      ];
      if (refreshWarning) {
        details.push(refreshWarning);
      }

      setStatus({
        type: refreshWarning ? "warning" : "success",
        title: refreshWarning
          ? "Pemulihan data selesai dengan amaran penyegaran."
          : "Pemulihan data 1-ke-1 selesai sepenuhnya.",
        details
      });
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
      const isAbort = err?.name === "AbortError";
      const message = err?.message || "Pemulihan gagal.";
      setStatus({
        type: isAbort ? "warning" : "error",
        title: isAbort ? "Pemulihan sandaran JSON dibatalkan." : "Pemulihan sandaran JSON gagal.",
        details: [message]
      });
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setActiveAction("");
        setIsCancelling(false);
      }
    }
  }

  function handleCancelClick() {
    if (!busyRef.current || isCancelling) {
      return;
    }
    setIsCancelling(true);
    cancelActiveOperation();
  }

  const maxJsonSizeLabel = formatFileSize(MAX_JSON_FILE_BYTES);
  const selectedFileValidation = selectedFile
    ? validateBackupFileSelection(selectedFile)
    : { ok: true };
  const statusTone = status ? STATUS_STYLES[status.type] || STATUS_STYLES.info : null;
  const StatusIcon = statusTone?.Icon || Info;
  const progressPercent = progress ? clampPercent(progress.percent) : 0;

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-colors duration-150 dark:border-slate-800 dark:bg-slate-900 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            <Database className="h-4 w-4" strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id={headingId}
                className="min-w-0 break-words text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-base"
              >
                Pengurusan Sandaran &amp; Pemulihan Data (JSON)
              </h2>
              <span className="inline-flex shrink-0 items-center rounded-full border border-slate-200/80 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Super Admin Sahaja
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Eksport dan import 1-ke-1 pangkalan data menggunakan format fail tunggal{" "}
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                .json
              </span>{" "}
              sahaja.
            </p>
          </div>
        </div>

        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={panelId}
          onClick={() => setIsExpanded((prev) => !prev)}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-sky-400"
        >
          <span>{isExpanded ? "Tutup Panel Sandaran" : "Buka Panel Sandaran"}</span>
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
          className="mt-5 space-y-5 border-t border-slate-200/80 pt-5 motion-safe:animate-fade-in dark:border-slate-800"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:grid-rows-[auto_1fr_auto] md:gap-x-4 md:gap-y-3">
            <div className="flex flex-col rounded-xl border border-slate-200/80 bg-slate-50/75 p-4 dark:border-slate-700/80 dark:bg-slate-800/50 sm:p-5 md:row-span-3 md:grid md:grid-rows-subgrid">
              <div>
                <h3 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  1. Eksport Sandaran Penuh (.json)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Muat turun semua jadual sistem mengikut susunan kebergantungan ke dalam satu fail{" "}
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    .json
                  </span>
                  .
                </p>
              </div>

              <div className="mt-3 md:mt-0">
                <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-600 dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-slate-300">
                  Merangkumi jadual{" "}
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    meldotmy_sekolah
                  </span>{" "}
                  dan{" "}
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    meldotmy_pengguna
                  </span>{" "}
                  (versi skema{" "}
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    1.0
                  </span>
                  ).
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-700/70 md:mt-0">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleExportClick}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:ring-offset-1 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white dark:focus-visible:ring-sky-400 dark:focus-visible:ring-offset-slate-900 sm:w-auto"
                >
                  {activeAction === "export" ? (
                    <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{activeAction === "export" ? "Mengeksport..." : "Eksport Fail JSON"}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col rounded-xl border border-slate-200/80 bg-slate-50/75 p-4 dark:border-slate-700/80 dark:bg-slate-800/50 sm:p-5 md:row-span-3 md:grid md:grid-rows-subgrid">
              <div>
                <h3 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  2. Import &amp; Pulih Data (.json)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Pilih fail sandaran{" "}
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    .json
                  </span>{" "}
                  untuk pengesahan skema, pemulihan upsert, dan penyelarasan jujukan ID. Had saiz maksimum fail ialah{" "}
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {maxJsonSizeLabel}
                  </span>
                  .
                </p>
              </div>

              <div className="mt-3 space-y-2.5 md:mt-0">
                <label htmlFor={fileInputId} className="sr-only">
                  Pilih fail sandaran JSON
                </label>
                <input
                  ref={fileInputRef}
                  id={fileInputId}
                  type="file"
                  accept=".json,application/json"
                  disabled={isBusy}
                  onChange={handleFileChange}
                  className="block min-h-[44px] w-full min-w-0 rounded-xl border border-slate-300 bg-white p-1.5 text-xs text-slate-700 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:focus-visible:ring-sky-400"
                />

                {selectedFile && !isBusy && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                      !selectedFileValidation.ok
                        ? "border-rose-200/90 bg-rose-50/75 text-rose-900 dark:border-rose-800/80 dark:bg-rose-950/40 dark:text-rose-200"
                        : "border-slate-200/80 bg-white text-slate-700 dark:border-slate-700/80 dark:bg-slate-900/80 dark:text-slate-200"
                    }`}
                  >
                    <span className="min-w-0 break-all font-medium">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {selectedFile.name}
                      </span>{" "}
                      <span className="tabular-nums opacity-80">
                        ({formatFileSize(selectedFile.size)} / maks {maxJsonSizeLabel})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={clearFileInput}
                      aria-label="Buang fail JSON yang dipilih"
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-sky-400"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Buang</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-700/70 md:mt-0">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleImportClick}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:ring-offset-1 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-sky-400 dark:text-slate-950 dark:hover:bg-sky-300 dark:focus-visible:ring-sky-400 dark:focus-visible:ring-offset-slate-900 sm:w-auto"
                >
                  {activeAction === "import" ? (
                    <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{activeAction === "import" ? "Memulihkan..." : "Import & Pulihkan"}</span>
                </button>

                {isBusy && (
                  <button
                    type="button"
                    disabled={isCancelling}
                    onClick={handleCancelClick}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 transition-colors duration-150 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/60 sm:w-auto"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isCancelling ? "Membatalkan..." : "Batal Operasi"}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {progress && (
            <div className="space-y-1.5">
              <progress
                max={100}
                value={progressPercent}
                aria-labelledby={progressTextId}
                className="progress-track progress-track-accent block h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800"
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
                      <li key={`mig-status-${index}`} className="break-words">
                        {line}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default MigrationPanel;