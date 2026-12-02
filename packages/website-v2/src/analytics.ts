import { cookieConsentGiven, type CookieConsent } from "./cookies";
import { POSTHOG_PROXY_PATH } from "./posthogProxy";

/** General Translation's "Cloud" PostHog project (shared with generaltranslation.com, paraglidejs.com, and fink.inlang.com). */
const POSTHOG_KEY = "phc_rH1nuPeAuDviJYOBl36xX5g5o6j41VMK8xp12bChT2i";
const PRODUCTION_HOSTNAME = "inlang.com";

type PostHogClient = typeof import("posthog-js").default;

let initPromise: Promise<PostHogClient | null> | null = null;
let client: PostHogClient | null = null;
const pendingEvents: Array<{
  event: string;
  properties?: Record<string, unknown>;
}> = [];
let pendingConsent: CookieConsent | null = null;

function isProductionHost(): boolean {
  return (
    typeof window !== "undefined" &&
    window.location.hostname === PRODUCTION_HOSTNAME
  );
}

function handleGtLinkClick(event: MouseEvent) {
  if (event.type === "auxclick" && event.button !== 1) return;
  if (!(event.target instanceof Element)) return;
  const link = event.target.closest<HTMLAnchorElement>("a[href]");
  if (!link || !/(^|\.)generaltranslation\.com$/.test(link.hostname)) return;

  captureEvent("gt_link_clicked", { href: link.href });
}

export function initAnalytics(): Promise<PostHogClient | null> {
  if (initPromise) return initPromise;
  if (!isProductionHost()) return Promise.resolve(null);

  initPromise = (async () => {
    const { default: posthog } = await import("posthog-js");
    const consented = (pendingConsent ?? cookieConsentGiven()) === "yes";

    posthog.init(POSTHOG_KEY, {
      api_host: POSTHOG_PROXY_PATH,
      ui_host: "https://us.posthog.com",
      capture_pageview: "history_change",
      capture_pageleave: true,
      persistence: consented ? "cookie" : "memory",
      person_profiles: "always",
      autocapture: false,
      disable_session_recording: !consented,
      // Set explicitly rather than relying on the SDK default.
      session_recording: { maskAllInputs: true },
    });

    client = posthog;

    if (pendingConsent) {
      applyConsentToClient(posthog, pendingConsent);
      pendingConsent = null;
    }

    for (const queued of pendingEvents.splice(0)) {
      posthog.capture(queued.event, queued.properties);
    }

    document.addEventListener("click", handleGtLinkClick, { capture: true });
    document.addEventListener("auxclick", handleGtLinkClick, { capture: true });

    return posthog;
  })();

  return initPromise;
}

function applyConsentToClient(posthog: PostHogClient, consent: CookieConsent) {
  posthog.set_config({
    persistence: consent === "yes" ? "cookie" : "memory",
  });
  if (consent === "yes") {
    posthog.startSessionRecording();
  } else {
    posthog.stopSessionRecording();
  }
}

export function captureEvent(
  event: string,
  properties?: Record<string, unknown>,
): void {
  if (!isProductionHost()) return;
  if (client) {
    client.capture(event, properties);
    return;
  }
  pendingEvents.push({ event, properties });
}

export function applyAnalyticsConsent(consent: CookieConsent): void {
  if (!isProductionHost()) return;
  if (client) {
    applyConsentToClient(client, consent);
    return;
  }
  pendingConsent = consent;
}

/** Reset module state (for unit tests). */
export function __resetAnalyticsForTest(): void {
  if (typeof document !== "undefined") {
    document.removeEventListener("click", handleGtLinkClick, { capture: true });
    document.removeEventListener("auxclick", handleGtLinkClick, {
      capture: true,
    });
  }
  initPromise = null;
  client = null;
  pendingEvents.length = 0;
  pendingConsent = null;
}
