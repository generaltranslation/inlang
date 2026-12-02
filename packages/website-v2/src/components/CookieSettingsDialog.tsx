import { useEffect, useState } from "react";
import { applyAnalyticsConsent, captureEvent } from "../analytics";
import {
  cookieConsentGiven,
  setCookieConsent,
  type CookieConsent,
} from "../cookies";

const DEFAULT_COOKIE_POLICY_HREF =
  "https://generaltranslation.com/legal/cookie-policy";

type CookieSettingsDialogProps = {
  onClose: () => void;
  cookiePolicyHref?: string;
};

export default function CookieSettingsDialog({
  onClose,
  cookiePolicyHref = DEFAULT_COOKIE_POLICY_HREF,
}: CookieSettingsDialogProps) {
  const [consentValue, setConsentValue] = useState<CookieConsent | undefined>(
    undefined,
  );
  const [essentialOpen, setEssentialOpen] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(false);

  useEffect(() => {
    setConsentValue(cookieConsentGiven());
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleSave = () => {
    const resolved: CookieConsent = consentValue ?? "no";
    if (resolved !== cookieConsentGiven()) {
      captureEvent("cookie_consent_selected", {
        consent: resolved,
        source: "settings_dialog",
      });
    }
    setCookieConsent(resolved);
    applyAnalyticsConsent(resolved);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cookie-settings-title"
        aria-describedby="cookie-settings-description"
        className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 text-slate-900 shadow-xl"
      >
        <div className="space-y-2">
          <h2 id="cookie-settings-title" className="text-lg font-semibold">
            Cookie Settings
          </h2>
          <p
            id="cookie-settings-description"
            className="text-sm text-slate-600"
          >
            We use cookies to improve your browsing experience and to understand
            how you use our website. See our{" "}
            <a
              href={cookiePolicyHref}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-cyan-700 underline underline-offset-2 hover:text-cyan-800"
              onClick={onClose}
            >
              Cookie Policy
            </a>{" "}
            for more information.
          </p>
        </div>

        <div className="space-y-5 py-5">
          <div>
            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                aria-expanded={trackingOpen}
                onClick={() => setTrackingOpen((open) => !open)}
                className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-900 hover:underline"
              >
                <span>Analytics Cookies</span>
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
                  className={`transition-transform ${trackingOpen ? "rotate-180" : ""}`}
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={consentValue === "yes"}
                aria-label="Toggle analytics cookies"
                onClick={() =>
                  setConsentValue((prev) => (prev === "yes" ? "no" : "yes"))
                }
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                  consentValue === "yes" ? "bg-cyan-700" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    consentValue === "yes" ? "translate-x-5" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>
            {trackingOpen && (
              <p className="pt-2 text-sm text-slate-600">
                These cookies help us understand how you use our website. We use
                this data to improve our services and enhance your experience.
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                aria-expanded={essentialOpen}
                onClick={() => setEssentialOpen((open) => !open)}
                className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-900 hover:underline"
              >
                <span>Essential Cookies</span>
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
                  className={`transition-transform ${essentialOpen ? "rotate-180" : ""}`}
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={true}
                disabled={true}
                aria-label="Essential cookies always enabled"
                className="relative inline-flex h-6 w-11 shrink-0 cursor-not-allowed items-center rounded-full bg-cyan-700/60 opacity-60"
              >
                <span className="inline-block h-5 w-5 translate-x-5 rounded-full bg-white shadow" />
              </button>
            </div>
            {essentialOpen && (
              <p className="pt-2 text-sm text-slate-600">
                These cookies are necessary for the website to function
                properly. They enable core functionality such as page navigation
                and preferences. These cookies cannot be disabled.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="cursor-pointer rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
