import { Component } from "react";
import { AlertTriangle, Mail, RefreshCw, RotateCcw } from "lucide-react";

const HELPDESK_EMAIL = "support@melaka.my";

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false
    };
    this.handleRetry = this.handleRetry.bind(this);
    this.handleReload = this.handleReload.bind(this);
  }

  static getDerivedStateFromError() {
    return {
      hasError: true
    };
  }

  handleRetry() {
    this.setState({
      hasError: false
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
      <div className="flex min-h-dvh items-center justify-center bg-surface px-4 py-10 text-ink">
        <div
          role="alert"
          aria-live="assertive"
          className="w-full max-w-lg rounded-2xl border border-border-subtle bg-surface-elevated p-6 shadow-xs motion-safe:animate-fade-up sm:p-8"
        >
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                Ralat Aplikasi
              </p>
              <h1 className="mt-1 text-lg font-bold tracking-tight text-ink sm:text-xl">
                Paparan tidak dapat dimuatkan
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                Satu ralat tidak dijangka telah berlaku semasa memaparkan portal ini. Anda boleh mencuba semula atau memuat semula halaman.
              </p>
            </div>
          </div>

          

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-elevated motion-safe:active:scale-[0.98] dark:text-slate-950"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Cuba Semula</span>
            </button>

            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-surface-elevated px-4 py-2.5 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-elevated motion-safe:active:scale-[0.98] dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Muat Semula Halaman</span>
            </button>
          </div>

          <div className="mt-5 border-t border-border-subtle pt-4 text-xs text-ink-muted">
            <a
              href={"mailto:" + HELPDESK_EMAIL}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-1 font-medium text-accent transition-colors hover:text-accent-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-elevated"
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