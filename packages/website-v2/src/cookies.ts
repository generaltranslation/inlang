export type CookieConsent = "yes" | "no";

export const COOKIE_CONSENT_NAME = "cookie_consent";
export const COOKIE_CONSENT_EVENT = "inlang:cookie-consent-change";

const ONE_YEAR_SECONDS = 31536000;

export function cookieConsentGiven(
  cookieString?: string,
): CookieConsent | undefined {
  const source =
    cookieString ?? (typeof document !== "undefined" ? document.cookie : "");
  if (!source) return undefined;

  for (const part of source.split(";")) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(`${COOKIE_CONSENT_NAME}=`)) continue;
    const value = trimmed.slice(COOKIE_CONSENT_NAME.length + 1);
    return value === "yes" ? "yes" : "no";
  }

  return undefined;
}

export function isInlangDomain(hostname: string): boolean {
  return hostname === "inlang.com" || hostname.endsWith(".inlang.com");
}

export function setCookieConsent(consent: CookieConsent): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;

  const sharedDomain = isInlangDomain(window.location.hostname)
    ? "; domain=.inlang.com"
    : "";
  const secure = window.location.protocol === "https:" ? "; Secure" : "";

  document.cookie = `${COOKIE_CONSENT_NAME}=${consent}; path=/${sharedDomain}; max-age=${ONE_YEAR_SECONDS}; SameSite=Lax${secure}`;
  window.dispatchEvent(
    new CustomEvent<CookieConsent>(COOKIE_CONSENT_EVENT, { detail: consent }),
  );
}
