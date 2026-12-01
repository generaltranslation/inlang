import { afterEach, describe, expect, it, vi } from "vitest";
import {
  botLogEvent,
  classifyBot,
  isLoggedPath,
  logBotRequest,
  siteSection,
} from "./botLog";

const CHATGPT_USER =
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot";
const CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

describe("classifyBot", () => {
  it("uses the categories of the AI bot access dashboard", () => {
    expect(classifyBot(CHATGPT_USER)).toEqual({
      category: "ai_assistant",
      name: "ChatGPT-User",
    });
    expect(classifyBot("Claude-User/1.0")).toEqual({
      category: "ai_assistant",
      name: "Claude-User",
    });
    expect(classifyBot("Mozilla/5.0 (compatible; OAI-SearchBot/1.0)")).toEqual({
      category: "ai_search",
      name: "OAI-SearchBot",
    });
    expect(
      classifyBot(
        "Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
      ),
    ).toEqual({ category: "ai_training", name: "ClaudeBot" });
    expect(
      classifyBot("meta-externalagent/1.1 (+https://developers.facebook.com)"),
    ).toEqual({ category: "ai_training", name: "meta-externalagent" });
    expect(classifyBot("Mozilla/5.0 OAI-Operator")).toEqual({
      category: "ai_agent",
      name: "OAI-Operator",
    });
    expect(
      classifyBot(
        "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      ),
    ).toEqual({ category: "search", name: "Googlebot" });
    expect(classifyBot("SomeCrawler/2.0")).toEqual({
      category: "other_bot",
      name: "other",
    });
  });

  it("prefers the earlier category when a user agent names several bots", () => {
    // PerplexityBot (search) also contains "Bot"; Perplexity-User is a live fetch
    expect(classifyBot("Perplexity-User/1.0 PerplexityBot")).toEqual({
      category: "ai_assistant",
      name: "Perplexity-User",
    });
  });

  it("ignores browsers and missing user agents", () => {
    expect(classifyBot(CHROME)).toBeUndefined();
    expect(classifyBot(null)).toBeUndefined();
    expect(classifyBot("")).toBeUndefined();
  });
});

describe("isLoggedPath", () => {
  it("logs documents, robots.txt, llms.txt and sitemaps", () => {
    for (const path of [
      "/",
      "/blog/inlang-check",
      "/m/gerre34r/library-inlang-paraglideJs/",
      "/robots.txt",
      "/llms.txt",
      "/llms-full.txt",
      "/sitemap.xml",
      "/blog/inlang-check/index.md",
    ]) {
      expect(isLoggedPath(new URL(path, "https://inlang.com")), path).toBe(
        true,
      );
    }
  });

  it("skips static files and the PostHog proxy", () => {
    for (const path of [
      "/assets/main-abc123.js",
      "/blog/inlang-check/cover.png",
      "/favicon.ico",
      "/manifest.json",
      "/relay/i/v0/e/",
      "/relay",
    ]) {
      expect(isLoggedPath(new URL(path, "https://inlang.com")), path).toBe(
        false,
      );
    }
  });
});

describe("siteSection", () => {
  it("groups paths into site sections", () => {
    expect(siteSection("/blog")).toBe("blog");
    expect(siteSection("/blog/inlang-check")).toBe("blog");
    expect(siteSection("/docs/introduction")).toBe("docs");
    expect(siteSection("/documentation")).toBe("docs");
    expect(siteSection("/m/abc/plugin-foo")).toBe("marketplace");
    expect(siteSection("/c/apps")).toBe("marketplace");
    expect(siteSection("/blogroll")).toBe("other");
    expect(siteSection("/")).toBe("other");
  });
});

describe("botLogEvent", () => {
  it("has the shape of the Vercel drain $http_log events", async () => {
    const event = await botLogEvent(
      new Request("https://inlang.com/blog/inlang-check?utm_source=x", {
        headers: {
          "user-agent": CHATGPT_USER,
          "cf-ray": "8f1a2b3c4d5e6f70-SJC",
        },
      }),
      new Response("<html></html>", { status: 200 }),
    );

    expect(event).toMatchObject({
      api_key: expect.stringMatching(/^phc_/),
      event: "$http_log",
      distinct_id: expect.stringMatching(/^http_log_[\w-]{22}$/),
      properties: {
        $current_url: "https://inlang.com/blog/inlang-check",
        $host: "inlang.com",
        $pathname: "/blog/inlang-check",
        $raw_user_agent: CHATGPT_USER,
        method: "GET",
        status_code: 200,
        bot_name: "ChatGPT-User",
        bot_category: "ai_assistant",
        site_section: "blog",
        environment: "production",
        request_id: "8f1a2b3c4d5e6f70-SJC",
        tracking_source: "cloudflare_inlang_worker",
        is_tracking_test: false,
        $process_person_profile: false,
        $geoip_disable: true,
      },
    });
  });

  it("uses one distinct id per user agent", async () => {
    const response = new Response(null, { status: 200 });
    const request = (path: string, ua: string) =>
      new Request(`https://inlang.com${path}`, {
        headers: { "user-agent": ua },
      });
    const a = await botLogEvent(request("/", CHATGPT_USER), response);
    const b = await botLogEvent(request("/blog", CHATGPT_USER), response);
    const c = await botLogEvent(request("/", "Claude-User/1.0"), response);
    expect(a?.distinct_id).toBe(b?.distinct_id);
    expect(a?.distinct_id).not.toBe(c?.distinct_id);
  });

  it("records the response status", async () => {
    const event = await botLogEvent(
      new Request("https://inlang.com/missing", {
        method: "HEAD",
        headers: { "user-agent": "GPTBot/1.2" },
      }),
      new Response(null, { status: 404 }),
    );
    expect(event?.properties).toMatchObject({
      method: "HEAD",
      status_code: 404,
      bot_category: "ai_training",
    });
  });

  it("skips browsers, other hosts, other methods and static files", async () => {
    const response = new Response(null, { status: 200 });
    expect(
      await botLogEvent(
        new Request("https://inlang.com/", {
          headers: { "user-agent": CHROME },
        }),
        response,
      ),
    ).toBeUndefined();
    expect(
      await botLogEvent(
        new Request("https://inlang-website.example.workers.dev/", {
          headers: { "user-agent": CHATGPT_USER },
        }),
        response,
      ),
    ).toBeUndefined();
    expect(
      await botLogEvent(
        new Request("https://inlang.com/", {
          method: "POST",
          headers: { "user-agent": CHATGPT_USER },
        }),
        response,
      ),
    ).toBeUndefined();
    expect(
      await botLogEvent(
        new Request("https://inlang.com/blog/x/cover.png", {
          headers: { "user-agent": CHATGPT_USER },
        }),
        response,
      ),
    ).toBeUndefined();
  });
});

describe("logBotRequest", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the event to PostHog after the response", async () => {
    const fetchMock = vi.fn(async () => new Response("ok"));
    vi.stubGlobal("fetch", fetchMock);
    const pending: Promise<unknown>[] = [];

    logBotRequest(
      new Request("https://inlang.com/llms.txt", {
        headers: { "user-agent": "Claude-User/1.0" },
      }),
      new Response("# inlang"),
      { waitUntil: (promise) => pending.push(promise) },
    );
    await Promise.all(pending);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://us.i.posthog.com/i/v0/e/");
    const body = JSON.parse(init.body as string);
    expect(body.event).toBe("$http_log");
    expect(body.properties.$pathname).toBe("/llms.txt");
  });

  it("sends nothing for browsers", async () => {
    const fetchMock = vi.fn(async () => new Response("ok"));
    vi.stubGlobal("fetch", fetchMock);
    const pending: Promise<unknown>[] = [];

    logBotRequest(
      new Request("https://inlang.com/", { headers: { "user-agent": CHROME } }),
      new Response("ok"),
      { waitUntil: (promise) => pending.push(promise) },
    );
    await Promise.all(pending);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("swallows PostHog errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const pending: Promise<unknown>[] = [];

    logBotRequest(
      new Request("https://inlang.com/", {
        headers: { "user-agent": "GPTBot/1.2" },
      }),
      new Response("ok"),
      { waitUntil: (promise) => pending.push(promise) },
    );

    await expect(Promise.all(pending)).resolves.toBeDefined();
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("reports events PostHog rejects", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("slow down", { status: 429 })),
    );
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const pending: Promise<unknown>[] = [];

    logBotRequest(
      new Request("https://inlang.com/", {
        headers: { "user-agent": "GPTBot/1.2" },
      }),
      new Response("ok"),
      { waitUntil: (promise) => pending.push(promise) },
    );

    await expect(Promise.all(pending)).resolves.toBeDefined();
    expect(consoleError).toHaveBeenCalledWith(
      "Failed to log bot request",
      expect.objectContaining({ message: "PostHog responded with 429" }),
    );
    consoleError.mockRestore();
  });
});
