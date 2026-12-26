import { useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  ShieldCheck
} from "lucide-react";
import { envReady, getSupabase, verifySuperAdminServer } from "../lib/config";
import { DialogModal } from "./DialogModal";

const GENERIC_LOGIN_ERROR =
  "Log masuk gagal. Sila semak emel dan kata laluan anda, serta pastikan akaun berdaftar sebagai Super Admin aktif.";

const GENERIC_SYSTEM_ERROR =
  "Pengesahan tidak dapat diselesaikan buat masa ini. Sila cuba sebentar lagi.";

export function AdminLoginModal({
  open = false,
  onClose,
  onSuccess
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const emailInputRef = useRef(null);
  const mountedRef = useRef(true);
  const submittingRef = useRef(false);

  const emailId = useId();
  const passwordId = useId();
  const errorId = useId();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setEmail("");
      setPassword("");
      setShowPassword(false);
      setErrorMessage("");
      setIsSubmitting(false);
      submittingRef.current = false;
    }
  }, [open]);

  function handleRequestClose() {
    if (submittingRef.current) {
      return;
    }
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setErrorMessage("");
    onClose?.();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage("Sila masukkan emel dan kata laluan Super Admin.");
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setErrorMessage("");

    try {
      await envReady;
      const supabase = await getSupabase();
      const signInRes = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password
      });

      if (signInRes.error) {
        if (mountedRef.current) {
          setPassword("");
          setShowPassword(false);
          setErrorMessage(GENERIC_LOGIN_ERROR);
        }
        return;
      }

      const verifiedAdmin = await verifySuperAdminServer();
      if (!verifiedAdmin) {
        if (mountedRef.current) {
          setPassword("");
          setShowPassword(false);
          setErrorMessage(GENERIC_LOGIN_ERROR);
        }
        return;
      }

      if (!mountedRef.current) {
        return;
      }

      setEmail("");
      setPassword("");
      setShowPassword(false);
      setErrorMessage("");
      onSuccess?.(verifiedAdmin);
      onClose?.();
    } catch {
      if (mountedRef.current) {
        setPassword("");
        setShowPassword(false);
        setErrorMessage(GENERIC_SYSTEM_ERROR);
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }

  return (
    <DialogModal
      open={open}
      onClose={handleRequestClose}
      ariaLabel="Log Masuk Super Admin"
      hideHeader
      showCloseButton
      size="3xl"
      closeLabel="Tutup dialog log masuk"
      closeOnBackdrop={!isSubmitting}
      closeOnEscape={!isSubmitting}
      disableClose={isSubmitting}
      initialFocusRef={emailInputRef}
      bodyClassName="p-0"
      contentClassName="p-0"
    >
      <div className="grid grid-cols-1 md:grid-cols-12">
        <aside className="border-b border-slate-200/80 bg-slate-50 px-5 pt-6 pr-14 pb-5 dark:border-slate-800 dark:bg-slate-950/60 sm:px-7 md:col-span-5 md:flex md:flex-col md:justify-between md:border-r md:border-b-0 md:p-8 md:pr-7">
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <img
                src="/assets/icomelaka.png"
                alt="Logo Rasmi Portal Melaka dot My"
                width="900"
                height="700"
                className="h-10 w-auto shrink-0 object-contain sm:h-11"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                  Negeri Melaka
                </p>
                <p className="truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                  @melaka.my
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Akses Pentadbir Terkawal
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Hanya pentadbir berdaftar dan aktif dalam senarai Super Admin dibenarkan mengakses panel pengurusan data.
              </p>
            </div>
          </div>

          <ul className="mt-5 space-y-2.5 border-t border-slate-200/80 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400 md:mt-8">
            <li className="flex items-start gap-2.5">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400"
                strokeWidth={2}
                aria-hidden="true"
              />
              <span className="leading-snug">
                Pengesahan berasaskan allowlist Super Admin pada pelayan.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Lock
                className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400"
                strokeWidth={2}
                aria-hidden="true"
              />
              <span className="leading-snug">
                Sesi dihadkan dalam pelayar semasa dan dibersihkan semasa log keluar.
              </span>
            </li>
          </ul>
        </aside>

        <div className="bg-white px-5 py-6 dark:bg-slate-900 sm:px-7 md:col-span-7 md:p-8">
          <div className="border-b border-slate-200/80 pb-4 dark:border-slate-800 md:pr-12">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
              Pengesahan
            </p>
            <h2 className="mt-0.5 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-xl">
              Log Masuk Super Admin
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Masukkan emel pentadbir dan kata laluan untuk meneruskan.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            <div>
              <label
                htmlFor={emailId}
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200 sm:text-sm"
              >
                Emel Pentadbir
              </label>
              <input
                ref={emailInputRef}
                id={emailId}
                name="email"
                type="email"
                required
                disabled={isSubmitting}
                autoComplete="username"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (errorMessage) {
                    setErrorMessage("");
                  }
                }}
                aria-invalid={Boolean(errorMessage && !email.trim())}
                aria-describedby={errorMessage ? errorId : undefined}
                placeholder="admin@melaka.my"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-base text-slate-900 placeholder:font-sans placeholder:text-slate-400 transition-colors duration-150 focus:border-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-700/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-400 dark:focus:ring-sky-400/25 sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor={passwordId}
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200 sm:text-sm"
              >
                Kata Laluan
              </label>
              <div className="relative mt-1.5">
                <input
                  id={passwordId}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  disabled={isSubmitting}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (errorMessage) {
                      setErrorMessage("");
                    }
                  }}
                  aria-invalid={Boolean(errorMessage && !password)}
                  aria-describedby={errorMessage ? errorId : undefined}
                  placeholder="Masukkan kata laluan"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2 pr-12 pl-3.5 text-base text-slate-900 placeholder:text-slate-400 transition-colors duration-150 focus:border-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-700/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-400 dark:focus:ring-sky-400/25 sm:text-sm"
                />
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Sembunyikan kata laluan" : "Papar kata laluan"}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-r-xl text-slate-500 transition-colors duration-150 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-400 dark:hover:text-slate-100 dark:focus-visible:ring-sky-400"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {errorMessage && (
              <div
                id={errorId}
                role="alert"
                aria-live="assertive"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/90 px-3.5 py-3 text-xs font-medium leading-relaxed text-rose-900 motion-safe:animate-fade-in dark:border-rose-800/80 dark:bg-rose-950/50 dark:text-rose-200 sm:text-sm"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p className="min-w-0 flex-1 break-words">{errorMessage}</p>
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleRequestClose}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-sky-400 sm:w-auto"
              >
                Batal
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:ring-offset-1 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-sky-400 dark:text-slate-950 dark:hover:bg-sky-300 dark:focus-visible:ring-sky-400 dark:focus-visible:ring-offset-slate-900 sm:w-auto"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                ) : (
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{isSubmitting ? "Mengesahkan..." : "Log Masuk Admin"}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </DialogModal>
  );
}

export default AdminLoginModal;