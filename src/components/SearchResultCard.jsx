import { useId } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Loader2
} from "lucide-react";
import {
  buildDelimaEmail,
  buildFullEmail,
  formatTimestamp,
  maskEmail,
  maskNoKp
} from "../lib/formatters";

export const EMAIL_LOGIN_URL = "https://email.melaka.my/auth/login.html";

export function SearchResultCard({
  record,
  isEmailRevealed = false,
  isCopyActive = false,
  isConfirmPending = false,
  isDelimaRevealed = false,
  copyErrorMsg = "",
  delimaErrorMsg = "",
  onCopyEmail,
  onCopyDelimaEmail,
  onConfirmToggle,
  emailLoginUrl = EMAIL_LOGIN_URL
}) {
  const checkboxId = useId();

  const recordId = record?.id;
  const fullEmail = buildFullEmail(record);
  const maskedEmail = maskEmail(fullEmail);
  const isConfirmed = Boolean(record?.sudah_maklum);
  const roleLabel = String(record?.jenis_id || "PENGGUNA").toUpperCase();
  const isGuru = roleLabel === "GURU";
  const displayEmail = isEmailRevealed ? fullEmail : maskedEmail;
  const displayUsername = isEmailRevealed
    ? record?.username || "-"
    : maskedEmail.split("@")[0];

  const rawDelimaEmail = buildDelimaEmail(record);
  const delimaStatus = String(
    record?.status_padanan_delima || "TIADA"
  ).toUpperCase();
  const delimaSchoolName = record?.sekolah_delima
    ? String(record.sekolah_delima).trim()
    : "";

  const delimaMatchLabel =
    delimaStatus === "PINDAH_SEKOLAH"
      ? delimaSchoolName
        ? `Status padanan: Padanan nama unik (Sekolah rekod DELIMa: ${delimaSchoolName})`
        : "Status padanan: Padanan nama unik rentas sekolah"
      : delimaSchoolName
        ? `Status padanan: Padanan nama & sekolah disahkan (Sekolah rekod DELIMa: ${delimaSchoolName})`
        : "Status padanan: Padanan nama & sekolah disahkan";

  return (
    <article
      data-record-id={recordId !== undefined && recordId !== null ? String(recordId) : ""}
      className={`rounded-2xl border border-border-subtle border-l-4 bg-surface-elevated p-5 shadow-xs transition-colors duration-150 motion-safe:animate-fade-up sm:p-6 ${
        isConfirmed
          ? "border-l-emerald-600 dark:border-l-emerald-500"
          : "border-l-amber-500 dark:border-l-amber-400"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-4">
        <div className="min-w-0 flex-1">
          <span
            className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${
              isGuru
                ? "border-indigo-200/80 bg-indigo-50 text-indigo-800 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300"
                : "border-sky-200/80 bg-sky-50 text-sky-800 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300"
            }`}
          >
            {roleLabel}
          </span>

          <h3 className="mt-2 break-words text-base font-bold tracking-tight text-ink sm:text-lg">
            {record?.nama_penuh || "-"}
          </h3>
          <p className="mt-1 break-words text-xs font-medium text-ink-muted sm:text-sm">
            {record?.nama_sekolah || "-"}
          </p>
          <p className="mt-1 font-mono text-xs text-ink-muted tabular-nums">
            No. KP: {maskNoKp(record?.no_kp)}
          </p>
        </div>

        <span
          className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-semibold ${
            isConfirmed
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-300"
              : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300"
          }`}
        >
          {isConfirmed ? "Sudah Maklum" : "Belum Maklum"}
        </span>
      </div>

      <div className="mt-4 rounded-xl border border-border-subtle bg-surface-subtle/60 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          Alamat Emel Rasmi Melaka dot My
        </p>

        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="break-all font-mono text-base font-bold text-accent sm:text-lg">
              {displayEmail}
            </p>
            <p className="mt-0.5 break-all text-xs text-ink-muted">
              Username: {displayUsername}
            </p>
          </div>

          <button
            type="button"
            disabled={!fullEmail}
            onClick={() => onCopyEmail?.(record)}
            className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold shadow-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-subtle motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${
              isCopyActive
                ? "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:ring-emerald-600 dark:border-emerald-500 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                : "border-slate-300 bg-surface-elevated text-ink hover:bg-surface-subtle focus-visible:ring-accent dark:border-slate-700 dark:hover:bg-slate-800"
            }`}
          >
            {isCopyActive ? (
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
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
            <span className="min-w-0 flex-1 break-words">{copyErrorMsg}</span>
          </p>
        )}

        {!isCopyActive ? (
          <p className="mt-3 rounded-lg border border-sky-200/90 bg-sky-50/90 px-3 py-2 text-xs font-medium leading-relaxed text-sky-900 dark:border-sky-800/70 dark:bg-sky-950/45 dark:text-sky-200">
            Makluman: Sila klik butang &ldquo;Salin Emel&rdquo; di atas untuk menyalin alamat emel rasmi penuh ke papan keratan serta memaparkan pautan log masuk emel @melaka.my.
          </p>
        ) : (
          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/85 p-3.5 motion-safe:animate-fade-in dark:border-emerald-800/80 dark:bg-emerald-950/45">
            <p className="text-xs font-semibold leading-relaxed text-emerald-900 dark:text-emerald-200">
              Alamat emel rasmi @melaka.my telah disalin ke papan keratan. Sila tampal (paste) alamat emel tersebut dan gunakan kata laluan yang dibekalkan oleh pentadbir sekolah/unit untuk log masuk:
            </p>
            <a
              href={emailLoginUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-50 motion-safe:active:scale-[0.98] dark:text-slate-950 dark:focus-visible:ring-offset-slate-900 sm:w-auto sm:text-sm"
            >
              <span>Log Masuk Emel @melaka.my</span>
              <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
          </div>
        )}
      </div>

      {rawDelimaEmail ? (
        <div className="mt-3 rounded-xl border border-teal-200/90 bg-teal-50/55 p-4 dark:border-teal-800/70 dark:bg-teal-950/35">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300">
            Alamat Emel DELIMa (Padanan Rekod Harian)
          </p>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="break-all font-mono text-sm font-bold text-teal-800 dark:text-teal-300 sm:text-base">
                {isDelimaRevealed ? rawDelimaEmail : maskEmail(rawDelimaEmail)}
              </p>
              <p className="mt-0.5 break-words text-xs text-ink-muted">
                {delimaMatchLabel}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onCopyDelimaEmail?.(record)}
              className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold shadow-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 focus-visible:ring-offset-teal-50 motion-safe:active:scale-[0.98] dark:focus-visible:ring-offset-slate-900 ${
                isDelimaRevealed
                  ? "border-teal-600 bg-teal-600 text-white hover:bg-teal-700 dark:border-teal-500 dark:hover:bg-teal-500"
                  : "border-teal-300 bg-surface-elevated text-teal-800 hover:bg-teal-100/80 dark:border-teal-700 dark:text-teal-300 dark:hover:bg-teal-950/60"
              }`}
            >
              {isDelimaRevealed ? (
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {isDelimaRevealed ? "Emel DELIMa Disalin" : "Salin Emel DELIMa"}
              </span>
            </button>
          </div>

          {delimaErrorMsg && (
            <p
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-700/80 dark:bg-amber-950/60 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words">{delimaErrorMsg}</span>
            </p>
          )}
        </div>
      ) : delimaStatus === "NAMA_BERTINDIH" ? (
        <div className="mt-3 rounded-xl border border-rose-200/90 bg-rose-50/75 p-4 dark:border-rose-800/70 dark:bg-rose-950/40">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-800 dark:text-rose-300">
            Alamat Emel DELIMa
          </p>
          <p className="mt-1.5 text-xs font-medium leading-relaxed text-rose-900 dark:text-rose-200">
            Padanan nama penuh bertindih dengan rekod di sekolah lain. Atas faktor keselamatan privasi, sila hubungi pentadbir sekolah atau Helpdesk untuk pengesahan ID DELIMa anda.
          </p>
        </div>
      ) : (
        <div className="mt-3 rounded-xl border border-dashed border-slate-300/90 bg-surface-subtle/40 p-4 dark:border-slate-700/80">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Alamat Emel DELIMa
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Tiada padanan rekod emel DELIMa ditemui dalam salinan harian semasa.
          </p>
        </div>
      )}

      <div className="mt-4 border-t border-border-subtle pt-4">
        <label
          htmlFor={checkboxId}
          className={`flex min-h-[44px] items-start gap-3 rounded-xl border border-border-subtle bg-surface-elevated p-3 transition-colors duration-150 ${
            isConfirmPending
              ? "cursor-wait opacity-75"
              : "cursor-pointer hover:border-sky-300 hover:bg-sky-50/40 dark:hover:border-sky-700/70 dark:hover:bg-sky-950/30"
          }`}
        >
          <input
            id={checkboxId}
            type="checkbox"
            checked={isConfirmed}
            disabled={isConfirmPending}
            onChange={(event) => onConfirmToggle?.(record, event.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 accent-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-elevated dark:border-slate-600 dark:accent-sky-400"
          />
          <span className="min-w-0 flex-1 text-sm leading-snug text-ink">
            <span className="font-semibold">
              Saya mengesahkan bahawa saya telah maklum akan username emel @melaka.my saya di atas.
            </span>
            {isConfirmPending && (
              <span className="mt-1 flex items-center gap-1.5 text-xs font-medium text-accent">
                <Loader2
                  className="h-3.5 w-3.5 shrink-0 motion-safe:animate-spin"
                  aria-hidden="true"
                />
                <span>Menyimpan pengesahan...</span>
              </span>
            )}
            {!isConfirmPending && isConfirmed && record?.tarikh_maklum && (
              <span className="mt-1 block text-xs font-medium text-emerald-700 tabular-nums dark:text-emerald-300">
                Disahkan pada: {formatTimestamp(record.tarikh_maklum)}
              </span>
            )}
          </span>
        </label>
      </div>
    </article>
  );
}

export default SearchResultCard;