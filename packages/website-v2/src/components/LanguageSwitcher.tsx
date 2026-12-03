import { getLocale, setLocale } from "../paraglide/runtime";
import { m } from "../paraglide/messages";
import {
  LOCALE_LABELS,
  SUPPORTED_LOCALES,
  isSupportedLocale,
  type SupportedLocale,
} from "../i18n/config";

export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const currentLocale = getLocale();
  const activeLocale: SupportedLocale = isSupportedLocale(currentLocale)
    ? currentLocale
    : "en";

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <svg
        className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-500"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
        <path d="M2 12h20" />
      </svg>
      <select
        aria-label={m.language_switcher_label()}
        value={activeLocale}
        onChange={(event) => {
          const nextLocale = event.target.value;
          if (isSupportedLocale(nextLocale) && nextLocale !== activeLocale) {
            setLocale(nextLocale);
          }
        }}
        className="cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white py-1.5 pr-7 pl-7 text-[13px] font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus:border-cyan-700 focus:outline-none"
      >
        {SUPPORTED_LOCALES.map((locale) => (
          <option key={locale} value={locale}>
            {LOCALE_LABELS[locale]}
          </option>
        ))}
      </select>
      <svg
        className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-slate-400"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  );
}
