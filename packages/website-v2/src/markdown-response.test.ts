import { expect, it, vi } from "vitest";
import { prefersMarkdown } from "./markdown-response";
vi.mock("@tanstack/react-start/server", () => ({
  createStartHandler: () => async () => new Response("ssr"),
  defaultStreamHandler: {},
}));
import worker from "./worker";

it.each([
  [null, false],
  ["*/*", false],
  ["text/*", false],
  ["text/markdownish", false],
  ["text/markdown;q=0", false],
  ["text/markdown;q=bad", false],
  ["text/markdown;q=0.4, */*;q=0.9", false],
  ["text/markdown, text/html", false],
  ["text/html, text/markdown;q=0.8", false],
  ["Text/Markdown; charset=utf-8", true],
  ["text/markdown, */*", true],
  ["text/markdown;charset=utf-8;q=0, text/markdown, text/html;q=0.8", false],
  ["text/markdown, text/markdown;charset=utf-8;q=0, text/html;q=0.8", false],
  ['text/markdown; charset="UTF-8";q=1, text/markdown;q=0', true],
  ["text/markdown;charset=iso-8859-1", false],
  ["text/markdown;variant=other", false],
  ["text/html;charset=utf-8, text/html;q=0, text/markdown;q=0.8", false],
  ["text/markdown;q=0, text/markdown", false],
  ["text/markdown, text/html;q=0.7", true],
])("negotiates %s", (value, expected) => {
  expect(prefersMarkdown(value)).toBe(expected);
});

async function request(
  path: string,
  accept: string,
  method = "GET",
  missing = false,
) {
  const assets = {
    async fetch(req: Request) {
      const target = new URL(req.url).pathname;
      const markdown = target.endsWith(".md");
      if (missing && markdown) return new Response(null, { status: 404 });
      return new Response(req.method === "HEAD" ? null : target, {
        headers: {
          "Content-Type": markdown ? "text/markdown" : "text/html",
          Vary: "Accept-Encoding",
        },
      });
    },
  };
  const env = { ASSETS: assets, POSTHOG_KEY: "" };
  return worker.fetch(
    new Request("https://preview.example" + path, {
      method,
      headers: {
        accept,
        "user-agent": "Claude-SearchBot",
        "accept-language": "ja",
      },
    }),
    env,
    { waitUntil() {} },
  );
}

it("keeps default HTML separate from a negotiated Markdown response", async () => {
  const html = await request("/fr/docs/introduction", "*/*");
  expect(await html.text()).toBe("/fr/docs/introduction");
  expect(html.headers.get("vary")).toBe("Accept-Encoding, Accept");
  const markdown = await request("/fr/docs/introduction?q=1", "text/markdown");
  expect(await markdown.text()).toBe("/fr/docs/introduction.md");
  expect(markdown.headers.get("content-type")).toContain("text/markdown");
  expect(markdown.headers.get("content-location")).toBe(
    "/fr/docs/introduction.md",
  );
  expect(markdown.headers.get("vary")).toContain("Accept");
  expect(markdown.headers.get("cache-control")).toContain("no-store");
  const head = await request("/fr/docs/introduction", "text/markdown", "HEAD");
  expect(head.headers.get("content-location")).toBe("/fr/docs/introduction.md");
  expect(head.body).toBeNull();
  expect(
    await (await request("/fr/docs/introduction.md", "text/html")).text(),
  ).toBe("/fr/docs/introduction.md");
  expect(
    await (
      await request("/fr/docs/introduction", "text/markdown", "GET", true)
    ).text(),
  ).toBe("/fr/docs/introduction");
});

it("keeps short Markdown URLs in English and routes retired rules to the localized guide", async () => {
  expect(await (await request("/docs/introduction.md", "*/*")).text()).toBe(
    "/en/docs/introduction.md",
  );
  const rules = await request("/fr/c/lint-rules?source=docs", "*/*");
  expect(rules.headers.get("location")).toBe(
    "https://preview.example/fr/blog/inlang-check?source=docs",
  );
});
