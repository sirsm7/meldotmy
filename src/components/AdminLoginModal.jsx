import { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, Eye, EyeOff, Loader2, LogIn, ShieldCheck } from "lucide-react";
import { envReady, getSupabase, verifySuperAdminServer } from "../lib/config";
import { DialogModal } from "./DialogModal";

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
        throw new Error(`Pengesahan gagal: ${signInRes.error.message}`);
      }

      const verifiedAdmin = await verifySuperAdminServer();
      if (!verifiedAdmin) {
        throw new Error("Akaun tidak disahkan sebagai Super Admin aktif dalam pangkalan data.");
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
    } catch (err) {
      if (mountedRef.current) {
        setPassword("");
        setShowPassword(false);
        setErrorMessage(err?.message || "Gagal mengesahkan akaun Super Admin.");
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }

  const headerIcon = (
    <span
      aria-hidden="true"
      className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-200/80 bg-blue-50 text-blue-700 dark:border-blue-800/80 dark:bg-blue-950/70 dark:text-blue-300"
    >
      <ShieldCheck className="h-5 w-5" strokeWidth={2} />
    </span>
  );

  return (
    <DialogModal
      open={open}
      onClose={handleRequestClose}
      title="Log Masuk Super Admin"
      subtitle="Hanya pentadbir berdaftar dan aktif dalam senarai Super Admin dibenarkan mengakses panel pengurusan data."
      headerLeading={headerIcon}
      size="md"
      closeLabel="Tutup dialog log masuk"
      closeOnBackdrop={!isSubmitting}
      closeOnEscape={!isSubmitting}
      disableClose={isSubmitting}
      initialFocusRef={emailInputRef}
      bodyClassName="p-5 sm:p-6"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 placeholder:text-slate-400 transition-colors duration-150 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-400 sm:text-sm"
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
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2 pr-12 pl-3.5 text-base text-slate-900 placeholder:text-slate-400 transition-colors duration-150 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-400 sm:text-sm"
            />
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Sembunyikan kata laluan" : "Papar kata laluan"}
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-0 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-r-xl text-slate-500 transition-colors duration-150 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-400 dark:hover:text-slate-100"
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
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-3 text-xs font-medium leading-relaxed text-red-900 motion-safe:animate-fade-in dark:border-red-800/80 dark:bg-red-950/50 dark:text-red-200 sm:text-sm"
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
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:w-auto"
          >
            Batal
          </button>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500 sm:w-auto"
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
    </DialogModal>
  );
}

export default AdminLoginModal;