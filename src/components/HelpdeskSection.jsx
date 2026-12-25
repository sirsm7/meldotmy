import { useId } from "react";
import { Headphones, Mail, Phone } from "lucide-react";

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
      className="rounded-2xl border border-blue-200/80 bg-white p-5 shadow-xs transition-colors duration-150 dark:border-blue-900/70 dark:bg-slate-900 sm:p-6"
    >
      <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
            >
              <Headphones className="h-4 w-4" strokeWidth={2} />
            </span>
            <h2
              id={headingId}
              className="min-w-0 break-words text-base font-bold text-slate-900 dark:text-slate-100 sm:text-lg"
            >
              Helpdesk &amp; Bantuan Pengguna
            </h2>
          </div>

          <span className="inline-flex shrink-0 items-center rounded-full border border-blue-200/80 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300">
            Saluran Rasmi
          </span>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
          Sekiranya anda mempunyai sebarang persoalan atau memerlukan bantuan berkaitan akaun emel{" "}
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
            @melaka.my
          </span>
          , sila hubungi pasukan Helpdesk melalui saluran berikut:
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {HELPDESK_CHANNELS.map((channel) => {
          const isEmail = channel.kind === "email";
          const IconComponent = isEmail ? Mail : Phone;

          return (
            <a
              key={channel.id}
              href={channel.href}
              className="group flex min-h-[44px] min-w-0 items-center gap-3 rounded-xl border border-slate-200/90 bg-slate-50/80 p-4 transition-colors duration-150 hover:border-blue-300 hover:bg-blue-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-[0.98] dark:border-slate-700/80 dark:bg-slate-800/60 dark:hover:border-blue-600/70 dark:hover:bg-blue-950/40"
            >
              <span
                aria-hidden="true"
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors duration-150 ${
                  isEmail
                    ? "bg-blue-100/80 text-blue-700 group-hover:bg-blue-600 group-hover:text-white dark:bg-blue-950/80 dark:text-blue-300 dark:group-hover:bg-blue-600 dark:group-hover:text-white"
                    : "bg-slate-200/80 text-slate-700 group-hover:bg-blue-600 group-hover:text-white dark:bg-slate-700/80 dark:text-slate-200 dark:group-hover:bg-blue-600 dark:group-hover:text-white"
                }`}
              >
                <IconComponent className="h-4 w-4" strokeWidth={2} />
              </span>

              <span className="flex min-w-0 flex-1 flex-col justify-center">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {channel.label}
                </span>
                <span
                  className={`mt-0.5 font-mono text-sm font-bold ${
                    isEmail
                      ? "break-all text-blue-700 dark:text-blue-300"
                      : "tabular-nums text-slate-900 dark:text-slate-100"
                  }`}
                >
                  {channel.value}
                </span>
              </span>
            </a>
          );
        })}
      </div>
    </section>
  );
}

export default HelpdeskSection;