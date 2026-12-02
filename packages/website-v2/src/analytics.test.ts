// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetAnalyticsForTest,
  applyAnalyticsConsent,
  captureEvent,
  initAnalytics,
} from "./analytics";
import {
  COOKIE_CONSENT_NAME,
  cookieConsentGiven,
  isInlangDomain,
  setCookieConsent,
} from "./cookies";

const posthogMock = vi.hoisted(() => ({
  init: vi.fn(),
  capture: vi.fn(),
  set_config: vi.fn(),
  startSessionRecording: vi.fn(),
  stopSessionRecording: vi.fn(),
}));

vi.mock("posthog-js", () => ({
  default: posthogMock,
}));

function clearConsentCookie() {
  document.cookie = `${COOKIE_CONSENT_NAME}=; path=/; max-age=0`;
}

function setHostname(hostname: string, protocol = "https:") {
  vi.stubGlobal("location", {
    ...window.location,
    hostname,
    protocol,
    origin: `${protocol}//${hostname}`,
    href: `${protocol}//${hostname}/`,
  });
}

describe("cookies", () => {
  beforeEach(() => {
    clearConsentCookie();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearConsentCookie();
  });

  it("parses cookie_consent accurately without matching substrings", () => {
    expect(cookieConsentGiven("")).toBeUndefined();
    expect(cookieConsentGiven("other_cookie_consent=yes")).toBeUndefined();
    expect(cookieConsentGiven("foo=1; cookie_consent=yes; bar=2")).toBe("yes");
    expect(cookieConsentGiven("foo=1; cookie_consent=no")).toBe("no");
  });

  it("matches inlang.com and subdomains only", () => {
    expect(isInlangDomain("inlang.com")).toBe(true);
    expect(isInlangDomain("fink.inlang.com")).toBe(true);
    expect(isInlangDomain("localhost")).toBe(false);
    expect(isInlangDomain("evil-inlang.com")).toBe(false);
  });

  it("writes shared .inlang.com domain on inlang hosts and omits it on localhost", () => {
    const writes: string[] = [];
    const cookieSpy = vi
      .spyOn(document, "cookie", "set")
      .mockImplementation((value: string) => {
        writes.push(value);
      });

    setHostname("inlang.com", "https:");
    setCookieConsent("yes");
    expect(writes.at(-1)).toContain("cookie_consent=yes");
    expect(writes.at(-1)).toContain("domain=.inlang.com");
    expect(writes.at(-1)).toContain("Secure");

    setHostname("localhost", "http:");
    setCookieConsent("no");
    expect(writes.at(-1)).toContain("cookie_consent=no");
    expect(writes.at(-1)).not.toContain("domain=.inlang.com");
    expect(writes.at(-1)).not.toContain("Secure");

    cookieSpy.mockRestore();
  });
});

describe("analytics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetAnalyticsForTest();
    clearConsentCookie();
  });

  afterEach(() => {
    __resetAnalyticsForTest();
    vi.unstubAllGlobals();
    clearConsentCookie();
  });

  it("does not initialize off inlang.com", async () => {
    setHostname("localhost", "http:");
    await initAnalytics();
    expect(posthogMock.init).not.toHaveBeenCalled();
  });

  it("initializes in memory mode with recording disabled when consent is undecided", async () => {
    setHostname("inlang.com");
    await initAnalytics();

    expect(posthogMock.init).toHaveBeenCalledTimes(1);
    expect(posthogMock.init).toHaveBeenCalledWith(
      "phc_rH1nuPeAuDviJYOBl36xX5g5o6j41VMK8xp12bChT2i",
      expect.objectContaining({
        api_host: "/relay",
        ui_host: "https://us.posthog.com",
        capture_pageview: "history_change",
        capture_pageleave: true,
        persistence: "memory",
        person_profiles: "always",
        autocapture: false,
        disable_session_recording: true,
        session_recording: { maskAllInputs: true },
      }),
    );
  });

  it("initializes with cookie persistence and session recording enabled when consent is yes", async () => {
    setHostname("inlang.com");
    document.cookie = `${COOKIE_CONSENT_NAME}=yes; path=/`;

    await initAnalytics();

    expect(posthogMock.init).toHaveBeenCalledWith(
      "phc_rH1nuPeAuDviJYOBl36xX5g5o6j41VMK8xp12bChT2i",
      expect.objectContaining({
        persistence: "cookie",
        disable_session_recording: false,
      }),
    );
  });

  it("switches persistence and session recording when consent changes", async () => {
    setHostname("inlang.com");
    await initAnalytics();

    applyAnalyticsConsent("yes");
    expect(posthogMock.set_config).toHaveBeenCalledWith({
      persistence: "cookie",
    });
    expect(posthogMock.startSessionRecording).toHaveBeenCalledTimes(1);

    applyAnalyticsConsent("no");
    expect(posthogMock.set_config).toHaveBeenCalledWith({
      persistence: "memory",
    });
    expect(posthogMock.stopSessionRecording).toHaveBeenCalledTimes(1);
  });

  it("re-reads shared cookie consent when the tab regains focus", async () => {
    setHostname("inlang.com");
    document.cookie = `${COOKIE_CONSENT_NAME}=yes; path=/`;
    await initAnalytics();

    document.cookie = `${COOKIE_CONSENT_NAME}=no; path=/`;
    window.dispatchEvent(new Event("focus"));

    expect(posthogMock.set_config).toHaveBeenCalledWith({
      persistence: "memory",
    });
    expect(posthogMock.stopSessionRecording).toHaveBeenCalledTimes(1);
  });

  it("flushes events captured before PostHog finishes loading", async () => {
    setHostname("inlang.com");
    captureEvent("cookie_banner_shown");
    expect(posthogMock.capture).not.toHaveBeenCalled();

    await initAnalytics();
    expect(posthogMock.capture).toHaveBeenCalledWith(
      "cookie_banner_shown",
      undefined,
    );
  });

  it("tracks left and middle clicks on generaltranslation.com links only", async () => {
    setHostname("inlang.com");
    await initAnalytics();

    const gtLink = document.createElement("a");
    gtLink.href = "https://dash.generaltranslation.com/?utm_source=inlang";
    gtLink.addEventListener("click", (event) => event.preventDefault());
    const otherLink = document.createElement("a");
    otherLink.href = "https://example.com/";
    otherLink.addEventListener("click", (event) => event.preventDefault());
    document.body.append(gtLink, otherLink);

    gtLink.dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
    gtLink.dispatchEvent(
      new MouseEvent("auxclick", { bubbles: true, button: 1 }),
    );
    gtLink.dispatchEvent(
      new MouseEvent("auxclick", { bubbles: true, button: 2 }),
    );
    otherLink.dispatchEvent(
      new MouseEvent("click", { bubbles: true, button: 0 }),
    );

    expect(posthogMock.capture).toHaveBeenCalledTimes(2);
    expect(posthogMock.capture).toHaveBeenCalledWith("gt_link_clicked", {
      href: "https://dash.generaltranslation.com/?utm_source=inlang",
    });

    gtLink.remove();
    otherLink.remove();
  });
});
