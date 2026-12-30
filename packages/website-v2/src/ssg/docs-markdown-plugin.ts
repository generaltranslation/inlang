import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import toc from "../../../../docs/table_of_contents.json";
import {
  DEFAULT_LOCALE,
  SITE_URL,
  SUPPORTED_LOCALES,
} from "../i18n/config";
import { docsMarkdown } from "../documentation/docsMarkdown";

const LLMS_FULL_INTRO = `# inlang documentation

> inlang keeps translations in Git alongside your code. This file contains the English documentation from ${SITE_URL}. Each page is also available as Markdown, for example ${SITE_URL}/en/docs/introduction.md. A shorter index is at ${SITE_URL}/llms.txt.

General Translation (https://generaltranslation.com/?utm_source=inlang&utm_medium=llms-full) maintains inlang and Paraglide JS. For the Paraglide JS documentation, see https://paraglidejs.com/llms-full.txt.
`;

export function buildDocsMarkdown(websiteDir: string) {
  const files = new Map<string, string>();
  const english: string[] = [];
  const headers: string[] = [];
  for (const page of toc.flatMap((section) => section.pages)) {
    const original = join(websiteDir, "../../docs", page.path);
    for (const locale of SUPPORTED_LOCALES) {
      const localized = join(
        websiteDir,
        "content-i18n",
        locale,
        "docs",
        page.path,
      );
      const file =
        locale !== DEFAULT_LOCALE && existsSync(localized)
          ? localized
          : original;
      const path = `/${locale}/docs/${page.slug}`;
      const markdown = docsMarkdown(
        readFileSync(file, "utf8"),
        page.slug,
        locale,
      );
      files.set(path + ".md", markdown);
      headers.push(
        `${path}.md\n  Content-Type: text/markdown; charset=utf-8\n  Link: <${SITE_URL}${path}>; rel="canonical"`,
      );
      if (locale === DEFAULT_LOCALE) english.push(markdown);
    }
  }
  files.set("/llms-full.txt", [LLMS_FULL_INTRO, ...english].join("\n---\n\n"));
  files.set("/_headers", headers.join("\n\n") + "\n");
  return files;
}

export function docsMarkdownPlugin(websiteDir: string): Plugin {
  return {
    name: "inlang-docs-markdown",
    generateBundle() {
      if (this.environment.name !== "client") return;
      for (const [path, source] of buildDocsMarkdown(websiteDir)) {
        this.emitFile({ type: "asset", fileName: path.slice(1), source });
      }
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split("?")[0];
        if (!path || (!path.endsWith(".md") && path !== "/llms-full.txt"))
          return next();
        const asset = path.startsWith("/docs/")
          ? "/" + DEFAULT_LOCALE + path
          : path;
        const body = buildDocsMarkdown(websiteDir).get(asset);
        if (!body) return next();
        if (asset.endsWith(".md")) {
          response.setHeader("Content-Type", "text/markdown; charset=utf-8");
          response.setHeader(
            "Link",
            `<${SITE_URL}${asset.slice(0, -3)}>; rel="canonical"`,
          );
        } else response.setHeader("Content-Type", "text/plain; charset=utf-8");
        response.end(body);
      });
    },
  };
}
