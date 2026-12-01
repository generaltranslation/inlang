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

async function get(path: string, userAgent = CHROME) {
  const fetchMock = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response("ok"),
  );
  vi.stubGlobal("fetch", fetchMock);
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
      headers: { "user-agent": userAgent },
    }),
    env,
    { waitUntil: (promise) => pending.push(promise) },
  );
  await Promise.all(pending);
  const events = fetchMock.mock.calls.map(([, init]) =>
    JSON.parse(init!.body as string),
  );
  return { response, events };
}

describe("worker", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("serves a static asset when it exists", async () => {
    const { response } = await get("/llms.txt");
    expect(await response.text()).toBe("# inlang");
  });

  it("renders on the server when there is no static asset", async () => {
    const { response } = await get("/m/abc/plugin-foo");
    expect(await response.text()).toBe("ssr");
  });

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

  it.each([
    ["/", 1],
    ["/blog/inlang-check", 1],
    ["/robots.txt", 1],
    ["/sitemap.xml", 1],
    ["/blog/inlang-check/cover.png", 0],
    ["/favicon.ico", 0],
    ["/manifest.json", 0],
  ])("logs %s %i times", async (path, count) => {
    const { events } = await get(path, GPTBOT);
    expect(events).toHaveLength(count);
  });
});
