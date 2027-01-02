const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-[15px] font-medium transition-colors";

/** Class names, so links, router links and buttons can share one look. */
export const button = {
  primary: `${base} bg-brand text-paper hover:bg-brand-strong`,
  secondary: `${base} border border-line-strong bg-paper text-ink hover:border-ink-faint hover:bg-surface`,
  ink: `${base} bg-ink text-paper hover:bg-ink-secondary`,
  onInk: `${base} border border-white/25 text-paper hover:border-brand-gold hover:text-brand-gold`,
};

/** Arrow that points along the reading direction. */
export function Arrow({ className = "" }: { className?: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 rtl:-scale-x-100 ${className}`}
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}
