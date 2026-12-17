import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start/server", () => ({
  createStartHandler: () => async () => new Response("ssr"),
  defaultStreamHandler: {},
}));

const { default: worker } = await import("./worker");

const GPTBOT =
  "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)";
const CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function get(
  path: string,
  userAgent = CHROME,
  send = async () => new Response("ok"),
  extraHeaders: Record<string, string> = {},
) {
  const events: unknown[] = [];
  vi.stubGlobal("fetch", (_input: RequestInfo | URL, init?: RequestInit) => {
    events.push(JSON.parse(init!.body as string));
    return send();
  });
  const pending: Promise<unknown>[] = [];
  const env = {
    ASSETS: {
      fetch: async (request: Request) =>
        new URL(request.url).pathname === "/llms.txt"
          ? new Response("# inlang")
          : new Response(null, { status: 404 }),
    },
  };
  const response = await worker.fetch(
    new Request(`https://inlang.com${path}`, {
      headers: { "user-agent": userAgent, ...extraHeaders },
    }),
    env,
    { waitUntil: (promise) => pending.push(promise) },
  );
  return { response, events, pending };
}

describe("worker", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("serves a static asset when it exists", async () => {
    const { response } = await get("/llms.txt");
    expect(await response.text()).toBe("# inlang");
  });

  it("redirects unprefixed pages to the preferred locale prefix with Vary and no-store", async () => {
    const { response: enRes } = await get("/docs/introduction");
    expect(enRes.status).toBe(307);
    expect(enRes.headers.get("location")).toBe(
      "https://inlang.com/en/docs/introduction",
    );
    expect(enRes.headers.get("cache-control")).toBe("private, no-store");
    expect(enRes.headers.get("vary")).toBe("Accept-Language, Cookie");

    const { response: zhRes } = await get("/docs/introduction", CHROME, undefined, {
      "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
    });
    expect(zhRes.status).toBe(307);
    expect(zhRes.headers.get("location")).toBe(
      "https://inlang.com/zh/docs/introduction",
    );
  });

  it.each([
    ["/docs", "/ja/docs/introduction"],
    ["/docs/", "/ja/docs/introduction"],
    ["/fr/docs", "/fr/docs/introduction"],
    ["/en/docs/", "/en/docs/introduction"],
    ["/documentation", "/ja/docs/introduction"],
    ["/fr/documentation/", "/fr/docs/introduction"],
    ["/zh-CN/docs", "/zh/docs/introduction"],
    ["/zh-CN/documentation", "/zh/docs/introduction"],
  ])("redirects %s to the first doc in one hop", async (from, to) => {
    const { response } = await get(`${from}?ref=start`, CHROME, undefined, {
      "accept-language": "ja",
    });
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(`https://inlang.com${to}?ref=start`);
  });

  it("redirects legacy marketplace UIDs in a single 301 hop", async () => {
    const { response } = await get("/m/dxnzrydw");
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe(
      "https://paraglidejs.com/sveltekit",
    );
  });

  it("redirects regional locale prefixes to the supported locale", async () => {
    const { response } = await get("/zh-CN/docs/introduction");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://inlang.com/zh/docs/introduction",
    );
  });

  it("preserves hyphenated page routes like /not-found when adding a locale prefix", async () => {
    const { response } = await get("/not-found");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://inlang.com/en/not-found",
    );
  });

  it("ignores malformed PARAGLIDE_LOCALE cookies and falls back to Accept-Language", async () => {
    const { response } = await get("/docs/introduction", CHROME, undefined, {
      cookie: "PARAGLIDE_LOCALE=%",
      "accept-language": "zh-CN,zh;q=0.9",
    });
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://inlang.com/zh/docs/introduction",
    );
  });

  it("keeps schema endpoints unprefixed", async () => {
    const { response } = await get("/schema/project-settings");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("ssr");
  });

  it("renders localized routes on the server when there is no static asset", async () => {
    const { response } = await get("/en/m/abc/plugin-foo");
    expect(await response.text()).toBe("ssr");
  });

  it.each(["/en/docs/introduction", "/fr/docs/settings", "/sitemap-docs.xml"])(
    "keeps %s directly accessible to OpenAI search",
    async (path) => {
      const { response, events } = await get(
        path,
        "Mozilla/5.0 (compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)",
        undefined,
        { "accept-language": "ja" },
      );
      expect(response.status).toBe(200);
      expect(events).toHaveLength(1);
    },
  );

  it("logs a bot's request with its status", async () => {
    const { events } = await get("/llms.txt", GPTBOT);
    expect(events).toEqual([
      expect.objectContaining({
        event: "$http_log",
        properties: expect.objectContaining({
          $host: "inlang.com",
          $pathname: "/llms.txt",
          $raw_user_agent: GPTBOT,
          status_code: 200,
          tracking_source: "cloudflare_inlang_worker",
          is_tracking_test: false,
        }),
      }),
    ]);
  });

  it("doesn't log a browser's request", async () => {
    const { events } = await get("/llms.txt");
    expect(events).toEqual([]);
  });

  it("returns the page without waiting for PostHog", async () => {
    let answer = (_response: Response) => {};
    const { response, pending } = await get(
      "/llms.txt",
      GPTBOT,
      () => new Promise<Response>((resolve) => (answer = resolve)),
    );
    expect(await response.text()).toBe("# inlang");
    answer(new Response("ok"));
    await Promise.all(pending);
  });

  it.each([
    ["fails", () => Promise.reject(new Error("offline"))],
    ["answers 500", async () => new Response(null, { status: 500 })],
  ])("serves the page when PostHog %s", async (_, send) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { response, pending } = await get("/llms.txt", GPTBOT, send);
    await Promise.all(pending);
    expect(await response.text()).toBe("# inlang");
    expect(error).toHaveBeenCalledWith(
      "Failed to log bot request",
      expect.any(Error),
    );
  });

  it.each([
    ["/", 1],
    ["/blog/inlang-check", 1],
    ["/en/blog/inlang-check", 1],
    ["/zh/blog/inlang-check", 1],
    ["/robots.txt", 1],
    ["/sitemap.xml", 1],
    ["/sitemap-docs.xml", 1],
    ["/blog/inlang-check/cover.png", 0],
    ["/favicon.ico", 0],
    ["/manifest.json", 0],
  ])("logs %s %i times", async (path, count) => {
    const { events } = await get(path, GPTBOT);
    expect(events).toHaveLength(count);
  });
});
