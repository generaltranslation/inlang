import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ssr = vi.hoisted(() => vi.fn(async () => new Response("ssr")));
vi.mock("@tanstack/react-start/server", () => ({
  createStartHandler: () => ssr,
  defaultStreamHandler: {},
}));

const { default: worker } = await import("./worker");

const GPTBOT =
  "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)";

function setup(assets: Record<string, Response> = {}) {
  const pending: Promise<unknown>[] = [];
  const env = {
    ASSETS: {
      fetch: vi.fn(async (request: Request) => {
        const path = new URL(request.url).pathname;
        return assets[path] ?? new Response(null, { status: 404 });
      }),
    },
  };
  const ctx = {
    waitUntil: (promise: Promise<unknown>) => pending.push(promise),
  };
  const fetchMock = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response("ok"),
  );
  vi.stubGlobal("fetch", fetchMock);
  return { env, ctx, fetchMock, flush: () => Promise.all(pending) };
}

function posthogCalls(fetchMock: ReturnType<typeof setup>["fetchMock"]) {
  return fetchMock.mock.calls.filter(
    ([url]) => String(url) === "https://us.i.posthog.com/i/v0/e/",
  );
}

describe("worker", () => {
  beforeEach(() => ssr.mockClear());
  afterEach(() => vi.unstubAllGlobals());

  it("serves prerendered pages from the static assets", async () => {
    const { env, ctx } = setup({ "/blog": new Response("<html>blog</html>") });

    const response = await worker.fetch(
      new Request("https://inlang.com/blog"),
      env,
      ctx,
    );

    expect(await response.text()).toBe("<html>blog</html>");
    expect(ssr).not.toHaveBeenCalled();
  });

  it("keeps the static assets' redirects", async () => {
    const { env, ctx } = setup({
      "/blog/": new Response(null, {
        status: 307,
        headers: { location: "/blog" },
      }),
    });

    const response = await worker.fetch(
      new Request("https://inlang.com/blog/"),
      env,
      ctx,
    );

    expect(response.status).toBe(307);
    expect(ssr).not.toHaveBeenCalled();
  });

  it("renders pages without a static asset on the server", async () => {
    const { env, ctx } = setup();

    const response = await worker.fetch(
      new Request("https://inlang.com/m/abc/plugin-foo"),
      env,
      ctx,
    );

    expect(await response.text()).toBe("ssr");
  });

  it("passes non-GET requests to the server without checking the assets", async () => {
    const { env, ctx } = setup();

    await worker.fetch(
      new Request("https://inlang.com/_serverFn/abc", { method: "POST" }),
      env,
      ctx,
    );

    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
    expect(ssr).toHaveBeenCalledTimes(1);
  });

  it("redirects standalone sites before checking the assets", async () => {
    const { env, ctx } = setup();

    const response = await worker.fetch(
      new Request(
        "https://inlang.com/m/gerre34r/library-inlang-paraglideJs?x=1",
      ),
      env,
      ctx,
    );

    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe(
      "https://paraglidejs.com/?x=1",
    );
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("proxies /relay to PostHog and doesn't log it", async () => {
    const { env, ctx, fetchMock, flush } = setup();

    await worker.fetch(
      new Request("https://inlang.com/relay/i/v0/e/", {
        method: "POST",
        body: "{}",
        headers: { "user-agent": GPTBOT },
      }),
      env,
      ctx,
    );
    await flush();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]![0])).toBe(
      "https://us.i.posthog.com/i/v0/e/",
    );
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("logs bot requests for static pages with their status", async () => {
    const { env, ctx, fetchMock, flush } = setup({
      "/llms.txt": new Response("# inlang"),
    });

    await worker.fetch(
      new Request("https://inlang.com/llms.txt", {
        headers: { "user-agent": GPTBOT },
      }),
      env,
      ctx,
    );
    await flush();

    const calls = posthogCalls(fetchMock);
    expect(calls).toHaveLength(1);
    const body = JSON.parse((calls[0]![1] as RequestInit).body as string);
    expect(body.properties).toMatchObject({
      $pathname: "/llms.txt",
      status_code: 200,
      bot_name: "GPTBot",
      bot_category: "ai_training",
    });
  });

  it("doesn't log browsers", async () => {
    const { env, ctx, fetchMock, flush } = setup({
      "/": new Response("<html></html>"),
    });

    await worker.fetch(
      new Request("https://inlang.com/", {
        headers: { "user-agent": "Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36" },
      }),
      env,
      ctx,
    );
    await flush();

    expect(posthogCalls(fetchMock)).toHaveLength(0);
  });
});
