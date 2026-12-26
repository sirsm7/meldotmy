import { useId } from "react";
import { ArrowUpRight, Headphones, Mail, Phone } from "lucide-react";

export const HELPDESK_CHANNELS = Object.freeze([
  Object.freeze({
    id: "email",
    label: "Emel Helpdesk",
    value: "support@melaka.my",
    href: "mailto:support@melaka.my",
    kind: "email"
  }),
  Object.freeze({
    id: "phone-1",
    label: "Talian Helpdesk 1",
    value: "+60166619447",
    href: "tel:+60166619447",
    kind: "phone"
  }),
  Object.freeze({
    id: "phone-2",
    label: "Talian Helpdesk 2",
    value: "+60321061606",
    href: "tel:+60321061606",
    kind: "phone"
  })
]);

export function HelpdeskSection() {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className="@container overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs transition-colors duration-150 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="px-5 py-4 sm:px-6 sm:py-5">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-400"
          >
            <Headphones className="h-4 w-4" strokeWidth={2} />
          </span>

          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
              Saluran Rasmi
            </p>
            <h2
              id={headingId}
              className="mt-0.5 break-words text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-lg"
            >
              Helpdesk &amp; Bantuan Pengguna
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
              Sekiranya anda mempunyai sebarang persoalan atau memerlukan bantuan berkaitan akaun emel{" "}
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                @melaka.my
              </span>
              , sila hubungi pasukan Helpdesk melalui saluran berikut:
            </p>
          </div>
        </div>
      </div>

      <ul
        role="list"
        className="grid grid-cols-1 divide-y divide-slate-200/80 border-t border-slate-200/80 dark:divide-slate-800 dark:border-slate-800 @4xl:grid-cols-3 @4xl:divide-x @4xl:divide-y-0"
      >
        {HELPDESK_CHANNELS.map((channel) => {
          const isEmail = channel.kind === "email";
          const IconComponent = isEmail ? Mail : Phone;

          return (
            <li key={channel.id} className="min-w-0">
              <a
                href={channel.href}
                className="group flex h-full min-h-[44px] w-full min-w-0 items-center gap-3 px-5 py-3.5 transition-colors duration-150 hover:bg-slate-50/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] dark:hover:bg-slate-800/60 dark:focus-visible:ring-sky-400 sm:px-6 @4xl:px-5 @4xl:py-4"
              >
                <span
                  aria-hidden="true"
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors duration-150 ${
                    isEmail
                      ? "bg-sky-50 text-sky-700 group-hover:bg-sky-700 group-hover:text-white dark:bg-sky-950/70 dark:text-sky-400 dark:group-hover:bg-sky-400 dark:group-hover:text-slate-950"
                      : "bg-slate-100 text-slate-600 group-hover:bg-sky-700 group-hover:text-white dark:bg-slate-800 dark:text-slate-300 dark:group-hover:bg-sky-400 dark:group-hover:text-slate-950"
                  }`}
                >
                  <IconComponent className="h-4 w-4" strokeWidth={2} />
                </span>

                <span className="flex min-w-0 flex-1 flex-col justify-center">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {channel.label}
                  </span>
                  <span
                    className={`mt-0.5 font-mono text-sm font-semibold ${
                      isEmail
                        ? "break-all text-sky-700 dark:text-sky-400"
                        : "tabular-nums text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {channel.value}
                  </span>
                </span>

                <ArrowUpRight
                  className="h-4 w-4 shrink-0 text-slate-400 transition-colors duration-150 group-hover:text-sky-700 dark:text-slate-500 dark:group-hover:text-sky-400"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default HelpdeskSection;