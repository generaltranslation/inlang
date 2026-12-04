import { useEffect, useId, useRef, useState } from "react";
import { getLocale, setLocale } from "../paraglide/runtime";
import { m } from "../paraglide/messages";
import {
  LOCALE_LABELS,
  SUPPORTED_LOCALES,
  isSupportedLocale,
  type SupportedLocale,
} from "../i18n/config";

type LanguageSwitcherProps = {
  className?: string;
  dropdownPosition?: "above" | "below";
  align?: "start" | "end";
};

function LanguagesIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m5 8 6 6" />
      <path d="m4 14 6-6 2-3" />
      <path d="M2 5h12" />
      <path d="M7 2h1" />
      <path d="m22 22-5-10-5 10" />
      <path d="M14 18h6" />
    </svg>
  );
}

function ChevronDownIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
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
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function LanguageSwitcher({
  className = "",
  dropdownPosition = "below",
  align = "end",
}: LanguageSwitcherProps) {
  const currentLocale = getLocale();
  const activeLocale: SupportedLocale = isSupportedLocale(currentLocale)
    ? currentLocale
    : "en";

  const [open, setOpen] = useState(false);
  const [resolvedPosition, setResolvedPosition] = useState<"above" | "below">(
    dropdownPosition,
  );
  const [maxHeight, setMaxHeight] = useState<number | undefined>(undefined);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const listboxId = useId();

  useEffect(() => {
    setResolvedPosition(dropdownPosition);
  }, [dropdownPosition]);

  useEffect(() => {
    if (!open) return;

    const updateLayout = () => {
      const trigger = triggerRef.current;
      if (!trigger || typeof window === "undefined" || window.innerHeight <= 0) {
        return;
      }
      const rect = trigger.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      const margin = 16;
      const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - margin);
      const spaceAbove = Math.max(0, rect.top - margin);
      const minComfortHeight = 220;

      let nextPosition: "above" | "below" = dropdownPosition;
      if (
        dropdownPosition === "below" &&
        spaceBelow < minComfortHeight &&
        spaceAbove > spaceBelow
      ) {
        nextPosition = "above";
      } else if (
        dropdownPosition === "above" &&
        spaceAbove < minComfortHeight &&
        spaceBelow > spaceAbove
      ) {
        nextPosition = "below";
      }

      const availableSpace =
        nextPosition === "above" ? spaceAbove : spaceBelow;
      setResolvedPosition(nextPosition);
      setMaxHeight(Math.min(288, Math.max(96, Math.floor(availableSpace))));
    };

    updateLayout();

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("resize", updateLayout);
    window.addEventListener("scroll", updateLayout, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("resize", updateLayout);
      window.removeEventListener("scroll", updateLayout, true);
    };
  }, [open, dropdownPosition]);

  const handleContainerBlur = (event: React.FocusEvent<HTMLDivElement>) => {
    if (
      open &&
      !containerRef.current?.contains(event.relatedTarget as Node | null)
    ) {
      setOpen(false);
    }
  };

  const handleContainerKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>,
  ) => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }
  };

  const handleSelect = (nextLocale: SupportedLocale) => {
    setOpen(false);
    if (nextLocale !== activeLocale) {
      setLocale(nextLocale);
    } else {
      triggerRef.current?.focus();
    }
  };

  const handleTriggerKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
  ) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const targetIndex =
        event.key === "ArrowDown" ? 0 : SUPPORTED_LOCALES.length - 1;
      requestAnimationFrame(() => {
        optionRefs.current[targetIndex]?.focus();
      });
    }
  };

  const handleOptionKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = (index + 1) % SUPPORTED_LOCALES.length;
      optionRefs.current[next]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const prev =
        (index - 1 + SUPPORTED_LOCALES.length) % SUPPORTED_LOCALES.length;
      optionRefs.current[prev]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      optionRefs.current[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      optionRefs.current[SUPPORTED_LOCALES.length - 1]?.focus();
    }
  };

  const positionClass =
    resolvedPosition === "above" ? "bottom-full mb-1.5" : "top-full mt-1.5";
  const alignClass = align === "start" ? "left-0" : "right-0";

  return (
    <div
      ref={containerRef}
      onBlur={handleContainerBlur}
      onKeyDown={handleContainerKeyDown}
      className={`relative inline-flex items-center ${className}`}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label={m.language_switcher_label()}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700 ${
          open
            ? "bg-slate-100 text-slate-900"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        }`}
      >
        <LanguagesIcon className="h-4 w-4 shrink-0 text-slate-500" />
        <span>{LOCALE_LABELS[activeLocale]}</span>
        <ChevronDownIcon
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 ${
            open ? "rotate-180 text-slate-600" : ""
          }`}
        />
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={m.language_switcher_label()}
          style={maxHeight ? { maxHeight: `${maxHeight}px` } : undefined}
          className={`absolute z-50 max-h-72 min-w-[180px] overflow-y-auto rounded-xl border border-slate-200/90 bg-white/95 p-1 shadow-lg ring-1 ring-slate-900/5 backdrop-blur-md ${positionClass} ${alignClass}`}
        >
          <div className="flex flex-col gap-0.5">
            {SUPPORTED_LOCALES.map((locale, index) => {
              const isActive = locale === activeLocale;
              return (
                <button
                  key={locale}
                  ref={(el) => {
                    optionRefs.current[index] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handleSelect(locale)}
                  onKeyDown={(event) => handleOptionKeyDown(event, index)}
                  className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-cyan-700/40 ${
                    isActive
                      ? "bg-slate-100 font-medium text-slate-900"
                      : "text-slate-700 hover:bg-slate-100/80 hover:text-slate-900"
                  }`}
                >
                  <span
                    className={`w-5 shrink-0 font-mono text-[11px] font-medium tracking-wider uppercase ${
                      isActive ? "text-cyan-700" : "text-slate-400"
                    }`}
                  >
                    {locale}
                  </span>
                  <span>{LOCALE_LABELS[locale]}</span>
                  {isActive && (
                    <CheckIcon className="ml-auto h-3.5 w-3.5 shrink-0 text-cyan-700" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
