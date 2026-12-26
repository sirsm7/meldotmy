import { Fragment } from "react";
import { Mail, Phone, ShieldCheck } from "lucide-react";
import { HELPDESK_CHANNELS } from "./HelpdeskSection";

export function PortalFooter() {
  return (
    <footer className="border-t border-border-subtle bg-surface-elevated transition-colors duration-150">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3.5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))] text-center text-xs text-ink-muted sm:pt-6 sm:pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pl-[calc(1.5rem+env(safe-area-inset-left))] sm:pr-[calc(1.5rem+env(safe-area-inset-right))] sm:text-left">
        <div className="flex flex-col items-center justify-between gap-2.5 sm:flex-row sm:items-start">
          <div className="min-w-0 space-y-0.5">
            <p className="font-semibold text-ink">
              Portal Rasmi Semakan &amp; Pengesahan Status Emel{" "}
              <span className="font-mono text-accent">@melaka.my</span>
            </p>
            <p className="font-mono text-[11px] text-ink-muted">
              mdm.tech4ag.my
            </p>
          </div>

          <p className="inline-flex max-w-md items-center justify-center gap-1.5 text-xs leading-relaxed text-ink-muted sm:justify-end sm:text-right">
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span>
              Portal ini tidak pernah meminta kata laluan emel pengguna &bull; Carian dilindungi privasi
            </span>
          </p>
        </div>

        <div className="flex flex-col items-center gap-2 border-t border-border-subtle/80 pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 sm:justify-start">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Helpdesk
            </span>
            {HELPDESK_CHANNELS.map((channel, index) => {
              const isEmail = channel.kind === "email";
              const IconComponent = isEmail ? Mail : Phone;

              return (
                <Fragment key={channel.id}>
                  {index > 0 && (
                    <span
                      aria-hidden="true"
                      className="hidden text-slate-300 dark:text-slate-600 sm:inline"
                    >
                      &bull;
                    </span>
                  )}
                  <a
                    href={channel.href}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 py-1 font-mono text-xs font-semibold transition-colors duration-150 hover:bg-surface-subtle hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-elevated motion-safe:active:scale-[0.98] ${
                      isEmail
                        ? "break-all text-accent hover:text-accent-hover"
                        : "tabular-nums text-ink hover:text-accent"
                    }`}
                  >
                    <IconComponent
                      className="h-3.5 w-3.5 shrink-0 opacity-80"
                      aria-hidden="true"
                    />
                    <span>{channel.value}</span>
                  </a>
                </Fragment>
              );
            })}
          </div>

          <p className="text-[11px] text-ink-muted">
            Saluran sokongan rasmi Negeri Melaka
          </p>
        </div>
      </div>
    </footer>
  );
}

export default PortalFooter;