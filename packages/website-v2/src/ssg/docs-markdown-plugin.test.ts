import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "@opral/markdown-wc";
import { expect, it } from "vitest";
import blogToc from "../../../../blog/table_of_contents.json";
import docsToc from "../../../../docs/table_of_contents.json";
import { getParaglideBlogRedirect } from "../blog/paraglideBlogRedirects";
import { pageMarkdown } from "../documentation/pageMarkdown";
import { SUPPORTED_LOCALES } from "../i18n/config";
import { buildDocsMarkdown, parseFrontmatter } from "./docs-markdown-plugin";

const docs = docsToc.flatMap((section) => section.pages);

it("publishes every doc and post in each language and one English entry in llms-full", async () => {
  const files = await buildDocsMarkdown(
    fileURLToPath(new URL("../../", import.meta.url)),
  );
  const full = files.get("/llms-full.txt")!;
  expect(full.startsWith("# inlang documentation\n")).toBe(true);
  const paths = [
    ...docs.map(({ slug }) => `/docs/${slug}`),
    ...blogToc
      .filter(({ slug }) => !getParaglideBlogRedirect(slug))
      .map(({ slug }) => `/blog/${slug}`),
  ];
  for (const path of paths) {
    for (const locale of SUPPORTED_LOCALES) {
      const markdown = files.get(`/${locale}${path}.md`);
      const source = `Source: https://inlang.com/${locale}${path}\n`;
      expect(markdown?.startsWith(source)).toBe(true);
      expect(markdown).toMatch(/^# /m);
      expect(full.split(source).length).toBe(locale === "en" ? 2 : 1);
    }
  }
  expect(files.size).toBe(paths.length * SUPPORTED_LOCALES.length + 2);
  // Cloudflare allows 100 header rules, so keep one for all Markdown files.
  expect(files.get("/_headers")).toBe(
    "/*.md\n  Content-Type: text/markdown; charset=utf-8\n",
  );
  // Posts that moved to paraglidejs.com are published there.
  expect(files.has("/en/blog/tanstack-ci.md")).toBe(false);
});

it.each([
  "---\nog:title: Hello\n---\n\nText\n\n---\n\nMore",
  "---\r\nog:title: Hello\r\n---\r\n\r\nText",
  "--- \nog:title: Hello\n---\t\nText",
  "\uFEFF---\nog:title: Hello\n---\nText",
  "---\nog:title: Hello\n---",
  "---\n---\nText",
  "Text\n\n---\nog:title: Hello\n---",
  "---\nog:title: Hello",
])("reads the same title from frontmatter as the full parser: %j", async (raw) => {
  expect((await parseFrontmatter(raw))?.["og:title"]).toBe(
    (await parse(raw)).frontmatter?.["og:title"],
  );
});

it("localizes Markdown links without altering fenced examples", () => {
  const example = "~~~md\n[Code](/docs/example)\n![Code](./example.png)\n~~~";
  const raw = `---\ntitle: Intro\n---\n# Bonjour\n[Lire](/docs/settings#test)\n${example}`;
  expect(pageMarkdown(raw, "/docs/introduction", "fr")).toBe(
    `Source: https://inlang.com/fr/docs/introduction\n\n# Bonjour\n[Lire](https://inlang.com/fr/docs/settings#test)\n${example}\n`,
  );
});

it("adds a post's date, missing title and absolute image URLs", () => {
  const raw =
    "---\nog:title: Hello\n---\n\n![Cover](./assets/cover.png)\n![Old](/blog/old/cover.png)";
  expect(
    pageMarkdown(raw, "/blog/hello", "fr", {
      title: "Hello",
      date: "2026-01-13",
    }),
  ).toBe(
    "Source: https://inlang.com/fr/blog/hello\nPublished: 2026-01-13\n\n# Hello\n\n![Cover](https://inlang.com/blog/hello/assets/cover.png)\n![Old](/blog/old/cover.png)\n",
  );
  expect(
    pageMarkdown("# Hello", "/blog/hello", "en", { title: "Other" }),
  ).not.toContain("Other");
});

it("uses the same translated pages and English fallback as the HTML loader", async () => {
  const root = mkdtempSync(join(tmpdir(), "inlang-markdown-"));
  const write = (file: string, content: string) => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  };
  try {
    const website = join(root, "packages/website-v2");
    for (const page of docs) write(join(root, "docs", page.path), "# English");
    for (const post of blogToc) write(join(root, "blog", post.path), "# English");
    write(join(website, "content-i18n/fr/docs/introduction.md"), "# Bonjour");
    write(
      join(website, "content-i18n/fr/blog/inlang-check/index.md"),
      "# Vérifier",
    );
    const files = await buildDocsMarkdown(website);
    expect(files.get("/fr/docs/introduction.md")).toContain("# Bonjour");
    expect(files.get("/fr/docs/settings.md")).toContain("# English");
    expect(files.get("/fr/blog/inlang-check.md")).toContain("# Vérifier");
    expect(files.get("/llms-full.txt")).not.toMatch(/Bonjour|Vérifier/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
