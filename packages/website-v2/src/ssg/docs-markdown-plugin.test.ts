import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { docsMarkdown } from "../documentation/docsMarkdown";
import { buildDocsMarkdown } from "./docs-markdown-plugin";
import { SUPPORTED_LOCALES } from "../i18n/config";
import toc from "../../../../docs/table_of_contents.json";

it("publishes every doc with its localized canonical and one English entry in llms-full", () => {
  const files = buildDocsMarkdown(
    fileURLToPath(new URL("../../", import.meta.url)),
  );
  const full = files.get("/llms-full.txt")!;
  expect(full.startsWith("# inlang documentation\n")).toBe(true);
  for (const { slug } of toc.flatMap((section) => section.pages)) {
    for (const locale of SUPPORTED_LOCALES) {
      const path = `/${locale}/docs/${slug}`;
      const source = `Source: https://inlang.com${path}\n`;
      expect(files.get(path + ".md")?.startsWith(source)).toBe(true);
      expect(full.split(source).length).toBe(locale === "en" ? 2 : 1);
      expect(files.get("/_headers")).toContain(
        `<https://inlang.com${path}>; rel="canonical"`,
      );
    }
  }
});

it("localizes Markdown links without altering fenced examples", () => {
  const example = "~~~md\n[Code](/docs/example)\n~~~";
  const raw = `---\ntitle: Intro\n---\n# Bonjour\n[Lire](/docs/settings#test)\n${example}`;
  expect(docsMarkdown(raw, "introduction", "fr")).toBe(
    `Source: https://inlang.com/fr/docs/introduction\n\n# Bonjour\n[Lire](https://inlang.com/fr/docs/settings#test)\n${example}\n`,
  );
});

it("uses the same translated docs and English fallback as the HTML loader", () => {
  const root = mkdtempSync(join(tmpdir(), "inlang-markdown-"));
  try {
    const website = join(root, "packages/website-v2");
    const dir = join(website, "content-i18n/fr/docs");
    mkdirSync(dir, { recursive: true });
    mkdirSync(join(root, "docs"));
    for (const page of toc.flatMap((section) => section.pages)) {
      writeFileSync(join(root, "docs", page.path), "# English");
    }
    writeFileSync(join(dir, "introduction.md"), "# Bonjour");
    const files = buildDocsMarkdown(website);
    expect(files.get("/fr/docs/introduction.md")).toContain("# Bonjour");
    expect(files.get("/fr/docs/settings.md")).toContain("# English");
    expect(files.get("/llms-full.txt")).not.toContain("Bonjour");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
