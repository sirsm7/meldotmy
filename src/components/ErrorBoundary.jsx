import { Component } from "react";
import { AlertTriangle, Mail, RefreshCw, RotateCcw } from "lucide-react";

const HELPDESK_EMAIL = "support@melaka.my";
const MAX_ERROR_MESSAGE_LENGTH = 240;

function sanitizeErrorMessage(error) {
  const raw = error && typeof error.message === "string" ? error.message.trim() : "";
  if (!raw) {
    return "";
  }
  if (raw.length <= MAX_ERROR_MESSAGE_LENGTH) {
    return raw;
  }
  return raw.slice(0, MAX_ERROR_MESSAGE_LENGTH) + "...";
}

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: ""
    };
    this.handleRetry = this.handleRetry.bind(this);
    this.handleReload = this.handleReload.bind(this);
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: sanitizeErrorMessage(error)
    };
  }

  handleRetry() {
    this.setState({
      hasError: false,
      errorMessage: ""
    });
  }

  handleReload() {
    if (typeof window !== "undefined" && window.location) {
      window.location.reload();
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-10 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
        <div
          role="alert"
          aria-live="assertive"
          className="animate-fade-up w-full max-w-lg rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-700/80 dark:bg-slate-800"
        >
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-400">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                Ralat Aplikasi
              </p>
              <h1 className="mt-1 text-lg font-bold text-slate-900 sm:text-xl dark:text-slate-100">
                Paparan tidak dapat dimuatkan
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Satu ralat tidak dijangka telah berlaku semasa memaparkan portal ini. Anda boleh mencuba semula atau memuat semula halaman.
              </p>
            </div>
          </div>

          {this.state.errorMessage ? (
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-900/70">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Butiran ringkas
              </p>
              <p className="mt-1 break-words font-mono text-xs text-slate-800 dark:text-slate-200">
                {this.state.errorMessage}
              </p>
            </div>
          ) : null}

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-blue-700 motion-safe:active:scale-[0.98] dark:bg-blue-500 dark:hover:bg-blue-600"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Cuba Semula</span>
            </button>

            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 motion-safe:active:scale-[0.98] dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Muat Semula Halaman</span>
            </button>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            <a
              href={"mailto:" + HELPDESK_EMAIL}
              className="inline-flex min-h-[44px] items-center gap-1.5 font-medium text-blue-700 transition-colors hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
            >
              <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Hubungi Helpdesk ({HELPDESK_EMAIL}) jika masalah berterusan</span>
            </a>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;