// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CookieBanner from "./CookieBanner";
import { COOKIE_CONSENT_NAME, cookieConsentGiven } from "../cookies";

const analyticsMocks = vi.hoisted(() => ({
  applyAnalyticsConsent: vi.fn(),
  captureEvent: vi.fn(),
}));

vi.mock("../analytics", () => analyticsMocks);

function clearConsentCookie() {
  document.cookie = `${COOKIE_CONSENT_NAME}=; path=/; max-age=0`;
}

describe("CookieBanner", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearConsentCookie();
  });

  afterEach(() => {
    cleanup();
    clearConsentCookie();
  });

  it("renders when consent is undecided and captures cookie_banner_shown", () => {
    render(<CookieBanner />);
    expect(screen.getByText("We value your privacy")).toBeTruthy();
    expect(analyticsMocks.captureEvent).toHaveBeenCalledWith(
      "cookie_banner_shown",
    );
  });

  it("does not render when consent was already saved", () => {
    document.cookie = `${COOKIE_CONSENT_NAME}=yes; path=/`;
    render(<CookieBanner />);
    expect(screen.queryByText("We value your privacy")).toBeNull();
    expect(analyticsMocks.captureEvent).not.toHaveBeenCalled();
  });

  it("persists consent and applies analytics config on Accept", () => {
    render(<CookieBanner />);
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));

    expect(cookieConsentGiven()).toBe("yes");
    expect(analyticsMocks.captureEvent).toHaveBeenCalledWith(
      "cookie_consent_selected",
      { consent: "yes", source: "banner" },
    );
    expect(analyticsMocks.applyAnalyticsConsent).toHaveBeenCalledWith("yes");
    expect(screen.queryByText("We value your privacy")).toBeNull();
  });

  it("persists rejection and applies analytics config on Reject all", () => {
    render(<CookieBanner />);
    fireEvent.click(screen.getByRole("button", { name: "Reject all" }));

    expect(cookieConsentGiven()).toBe("no");
    expect(analyticsMocks.captureEvent).toHaveBeenCalledWith(
      "cookie_consent_selected",
      { consent: "no", source: "banner" },
    );
    expect(analyticsMocks.applyAnalyticsConsent).toHaveBeenCalledWith("no");
    expect(screen.queryByText("We value your privacy")).toBeNull();
  });

  it("allows customizing analytics cookies via CookieSettingsDialog and manages focus", () => {
    render(<CookieBanner />);
    fireEvent.click(screen.getByRole("button", { name: "Customize" }));

    const dialog = screen.getByRole("dialog", { name: "Cookie Settings" });
    expect(dialog).toBeTruthy();
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.click(
      screen.getByRole("switch", { name: "Toggle analytics cookies" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(cookieConsentGiven()).toBe("yes");
    expect(analyticsMocks.captureEvent).toHaveBeenCalledWith(
      "cookie_consent_selected",
      { consent: "yes", source: "settings_dialog" },
    );
    expect(analyticsMocks.applyAnalyticsConsent).toHaveBeenCalledWith("yes");
    expect(screen.queryByText("We value your privacy")).toBeNull();
  });
});
