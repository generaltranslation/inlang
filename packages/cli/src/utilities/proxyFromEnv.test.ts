import { afterEach, describe, expect, test, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { createGtTranslateProvider } from "../commands/machine/providers/gt.js";
import { log } from "./log.js";
import { useProxyFromEnv } from "./proxyFromEnv.js";

const nodeSetGlobalProxyFromEnv = (
  http as {
    setGlobalProxyFromEnv?: (
      env: Record<string, string | undefined>,
    ) => () => void;
  }
).setGlobalProxyFromEnv;

const cleanups: Array<() => unknown> = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

/**
 * A proxy, as a sandbox runs one, that records the hosts asked for and
 * refuses them all.
 */
async function refusingProxy() {
  const hosts: string[] = [];
  const server = http.createServer();
  server.on("connect", (request, socket) => {
    hosts.push(request.url ?? "");
    socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  cleanups.push(() => new Promise((resolve) => server.close(resolve)));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, hosts };
}

/** Node's setter, undone after the test. */
function setGlobalProxyFromEnv(env: Record<string, string | undefined>) {
  const restore = nodeSetGlobalProxyFromEnv!(env);
  cleanups.push(restore);
  return restore;
}

describe.skipIf(!nodeSetGlobalProxyFromEnv)("with Node's proxy setter", () => {
  test("sends fetch through the proxy in HTTPS_PROXY", async () => {
    const proxy = await refusingProxy();
    expect(
      useProxyFromEnv({ HTTPS_PROXY: proxy.url }, setGlobalProxyFromEnv),
    ).toBe("on");
    await fetch("https://inlang-proxy-test.invalid/").catch(() => undefined);
    expect(proxy.hosts).toEqual(["inlang-proxy-test.invalid:443"]);
  });

  test("a General Translation request that the proxy refuses says so", async () => {
    const proxy = await refusingProxy();
    useProxyFromEnv({ HTTPS_PROXY: proxy.url }, setGlobalProxyFromEnv);
    const result = await createGtTranslateProvider({
      apiKey: "gtx-dev-key",
      userAgent: "inlang-cli/test",
    }).translateBatch({
      sourceLocale: "en",
      targetLocale: "de",
      texts: { 0: { text: "Hello" } },
    });
    expect(proxy.hosts).toEqual(["api.gtx.dev:443"]);
    expect(result).toEqual({
      ok: false,
      error:
        "General Translation could not be reached: the network proxy refused the connection to api.gtx.dev (HTTP 403). Allow api.gtx.dev in that proxy, such as in your coding agent's sandbox network settings.",
    });
  });

  test("connects directly to hosts in NO_PROXY", async () => {
    const proxy = await refusingProxy();
    useProxyFromEnv(
      { https_proxy: proxy.url, NO_PROXY: "inlang-proxy-test.invalid" },
      setGlobalProxyFromEnv,
    );
    await fetch("https://inlang-proxy-test.invalid/").catch(() => undefined);
    expect(proxy.hosts).toEqual([]);
  });
});

test("changes nothing without a proxy variable", () => {
  const setter = vi.fn(() => () => undefined);
  expect(useProxyFromEnv({ NO_PROXY: "example.com" }, setter)).toBe("none");
  expect(setter).not.toHaveBeenCalled();
});

describe("without Node's proxy setter", () => {
  test("tells a coding agent how to send its requests through the proxy", () => {
    const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
    expect(
      useProxyFromEnv(
        { HTTPS_PROXY: "http://127.0.0.1:1", CLAUDECODE: "1" },
        null,
      ),
    ).toBe("unsupported");
    expect(warn).toHaveBeenCalledWith(
      `HTTPS_PROXY is set, but Node.js ${process.version} doesn't send this command's requests through that proxy, so they connect directly. If your sandbox allows network access only through the proxy, run this command with Node.js 24.14 or later, or with NODE_USE_ENV_PROXY=1 on Node.js 22.21 or later.`,
    );
  });

  test("says nothing to a person, who knows their proxy setup", () => {
    const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
    expect(useProxyFromEnv({ HTTP_PROXY: "http://127.0.0.1:1" }, null)).toBe(
      "unsupported",
    );
    expect(warn).not.toHaveBeenCalled();
  });

  test("leaves it to Node when started with NODE_USE_ENV_PROXY=1", () => {
    const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
    expect(
      useProxyFromEnv(
        {
          HTTPS_PROXY: "http://127.0.0.1:1",
          NODE_USE_ENV_PROXY: "1",
          CURSOR_AGENT: "1",
        },
        null,
      ),
    ).toBe("node");
    expect(warn).not.toHaveBeenCalled();
  });
});
