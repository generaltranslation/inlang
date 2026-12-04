import { useEffect, useRef, useState } from "react";
import { applyAnalyticsConsent, captureEvent } from "../analytics";
import {
  COOKIE_CONSENT_EVENT,
  cookieConsentGiven,
  setCookieConsent,
  type CookieConsent,
} from "../cookies";
import CookieSettingsDialog from "./CookieSettingsDialog";
import { m } from "../paraglide/messages";

export default function CookieBanner() {
  const [mounted, setMounted] = useState(false);
  const [consentGiven, setConsentGiven] = useState<CookieConsent | "undecided">(
    "undecided",
  );
  const [showCookieSettings, setShowCookieSettings] = useState(false);
  const customizeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Reading the consent cookie during render causes a hydration mismatch.
    const existing = cookieConsentGiven() ?? "undecided";
    setConsentGiven(existing);
    setMounted(true);
    if (existing === "undecided") {
      captureEvent("cookie_banner_shown");
    }

    const syncFromCookie = () => {
      const latest = cookieConsentGiven();
      if (latest) setConsentGiven(latest);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") syncFromCookie();
    };
    const onConsentChange = (event: Event) => {
      const detail = (event as CustomEvent<CookieConsent>).detail;
      if (detail === "yes" || detail === "no") {
        setConsentGiven(detail);
      }
    };
    window.addEventListener(COOKIE_CONSENT_EVENT, onConsentChange);
    window.addEventListener("focus", syncFromCookie);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(COOKIE_CONSENT_EVENT, onConsentChange);
      window.removeEventListener("focus", syncFromCookie);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const handleAcceptCookies = () => {
    captureEvent("cookie_consent_selected", {
      consent: "yes",
      source: "banner",
    });
    setCookieConsent("yes");
    setConsentGiven("yes");
    applyAnalyticsConsent("yes");
  };

  const handleDeclineCookies = () => {
    captureEvent("cookie_consent_selected", {
      consent: "no",
      source: "banner",
    });
    setCookieConsent("no");
    setConsentGiven("no");
    applyAnalyticsConsent("no");
  };

  if (!mounted || consentGiven !== "undecided") return null;

  return (
    <>
      {!showCookieSettings && (
        <div
          role="region"
          aria-label={m.cookie_banner_region_aria()}
          className="fixed right-4 bottom-4 left-4 z-50 rounded-md border border-slate-200 bg-white p-4 text-slate-900 shadow-lg sm:left-auto sm:max-w-sm"
        >
          <div className="flex flex-col gap-2 text-sm">
            <div className="text-base font-medium sm:text-lg">
              {m.cookie_banner_title()}
            </div>
            <p className="text-xs text-slate-600 sm:text-sm">
              {m.cookie_banner_body()}
            </p>
            <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:justify-between">
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                <button
                  type="button"
                  onClick={handleAcceptCookies}
                  className="w-full cursor-pointer rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 sm:w-auto"
                >
                  {m.cookie_banner_accept()}
                </button>
                <button
                  type="button"
                  onClick={handleDeclineCookies}
                  className="w-full cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:w-auto"
                >
                  {m.cookie_banner_reject_all()}
                </button>
              </div>
              <button
                ref={customizeButtonRef}
                type="button"
                onClick={() => setShowCookieSettings(true)}
                className="w-full cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:w-auto"
              >
                {m.cookie_banner_customize()}
              </button>
            </div>
          </div>
        </div>
      )}
      {showCookieSettings && (
        <CookieSettingsDialog
          onClose={() => {
            const latest = cookieConsentGiven() ?? "undecided";
            setShowCookieSettings(false);
            setConsentGiven(latest);
            if (latest === "undecided") {
              requestAnimationFrame(() => customizeButtonRef.current?.focus());
            }
          }}
        />
      )}
    </>
  );
}
