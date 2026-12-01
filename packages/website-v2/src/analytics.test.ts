// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const posthog = vi.hoisted(() => ({ init: vi.fn(), capture: vi.fn() }));
vi.mock("posthog-js", () => ({ default: posthog }));

const listeners: Array<[string, EventListenerOrEventListenerObject]> = [];

/** A fresh copy of the module, so its `initialized` flag starts out false. */
async function loadAnalytics(hostname: string) {
  vi.resetModules();
  vi.stubGlobal("location", { ...window.location, hostname });
  const add = document.addEventListener.bind(document);
  vi.spyOn(document, "addEventListener").mockImplementation(
    (type, listener, options) => {
      listeners.push([type, listener]);
      add(type, listener, options);
    },
  );
  return import("./analytics");
}

function clickLink(
  href: string,
  init: MouseEventInit & { type?: string } = {},
) {
  const link = document.createElement("a");
  link.href = href;
  // jsdom can't navigate; the capture listener on document still runs
  link.addEventListener("click", (event) => event.preventDefault());
  // a click on a child element of the link still counts
  const label = document.createElement("span");
  link.append(label);
  document.body.append(link);
  label.dispatchEvent(
    new MouseEvent(init.type ?? "click", {
      bubbles: true,
      cancelable: true,
      ...init,
    }),
  );
  link.remove();
}

describe("initAnalytics", () => {
  beforeEach(() => {
    posthog.init.mockClear();
    posthog.capture.mockClear();
  });

  afterEach(() => {
    for (const [type, listener] of listeners.splice(0)) {
      document.removeEventListener(type, listener, { capture: true });
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("tracks inlang.com cookielessly through the /relay proxy", async () => {
    const { initAnalytics } = await loadAnalytics("inlang.com");
    await initAnalytics();

    expect(posthog.init).toHaveBeenCalledTimes(1);
    const [key, config] = posthog.init.mock.calls[0]!;
    expect(key).toMatch(/^phc_/);
    expect(config).toMatchObject({
      api_host: "/relay",
      cookieless_mode: "always",
      person_profiles: "identified_only",
      capture_pageview: "history_change",
      autocapture: false,
      disable_session_recording: true,
    });
  });

  it("does nothing on other hosts", async () => {
    for (const hostname of [
      "localhost",
      "www.inlang.com",
      "inlang-website.example.workers.dev",
    ]) {
      const { initAnalytics } = await loadAnalytics(hostname);
      await initAnalytics();
    }

    expect(posthog.init).not.toHaveBeenCalled();
  });

  it("initializes once", async () => {
    const { initAnalytics } = await loadAnalytics("inlang.com");
    await Promise.all([initAnalytics(), initAnalytics()]);
    await initAnalytics();

    expect(posthog.init).toHaveBeenCalledTimes(1);
    clickLink("https://generaltranslation.com/");
    expect(posthog.capture).toHaveBeenCalledTimes(1);
  });

  it("captures clicks and middle-clicks on General Translation links", async () => {
    const { initAnalytics } = await loadAnalytics("inlang.com");
    await initAnalytics();

    clickLink("https://generaltranslation.com/en/docs");
    clickLink("https://dash.generaltranslation.com/", {
      type: "auxclick",
      button: 1,
    });

    expect(posthog.capture.mock.calls).toEqual([
      ["gt_link_clicked", { href: "https://generaltranslation.com/en/docs" }],
      ["gt_link_clicked", { href: "https://dash.generaltranslation.com/" }],
    ]);
  });

  it("ignores right-clicks and other links", async () => {
    const { initAnalytics } = await loadAnalytics("inlang.com");
    await initAnalytics();

    clickLink("https://generaltranslation.com/", {
      type: "auxclick",
      button: 2,
    });
    clickLink("https://github.com/opral/inlang");
    clickLink("https://notgeneraltranslation.com/");

    expect(posthog.capture).not.toHaveBeenCalled();
  });
});
