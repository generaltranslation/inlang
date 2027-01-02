import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, expect, onTestFinished, test, vi } from "vitest";
import { createGtTranslateProvider } from "../commands/machine/providers/gt.js";
import { useProxyFromEnv } from "./proxyFromEnv.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function listen(server: http.Server) {
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  onTestFinished(
    () => new Promise<void>((resolve) => server.close(() => resolve())),
  );
  return (server.address() as AddressInfo).port;
}

test.runIf("setGlobalProxyFromEnv" in http)(
  "routes fetch through the proxy except for NO_PROXY hosts",
  async () => {
    const target = await listen(
      http.createServer((_, res) => res.end("direct")),
    );
    const proxy = http.createServer();
    const hosts: string[] = [];
    proxy.on("connect", (request, socket) => {
      hosts.push(request.url!);
      socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
    });
    const url = `http://127.0.0.1:${await listen(proxy)}`;
    vi.stubEnv("NO_PROXY", "*");
    vi.stubEnv("no_proxy", "*");
    const restore = useProxyFromEnv({
      HTTPS_PROXY: url,
      http_proxy: url,
      NO_PROXY: "127.0.0.1",
    });
    onTestFinished(restore!);

    const direct = await fetch(`http://127.0.0.1:${target}/`);
    expect(await direct.text()).toBe("direct");

    // Keep the request local even if proxy routing regresses.
    const request = globalThis.fetch;
    vi.spyOn(globalThis, "fetch").mockImplementation((_, init) =>
      request(`https://localhost:${target}/`, init),
    );
    const result = await createGtTranslateProvider({
      apiKey: "dummy",
      userAgent: "inlang-cli/test",
      unreachableHint: "Translation sends messages and code snippets.",
    }).translateBatch({
      sourceLocale: "en",
      targetLocale: "de",
      texts: { greeting: { text: "Hello" } },
    });
    expect(hosts).toEqual([`localhost:${target}`]);
    expect(result).toMatchObject({
      ok: false,
      error: expect.stringMatching(/403.*allows api\.gtx\.dev.*code snippets/),
    });
  },
);
