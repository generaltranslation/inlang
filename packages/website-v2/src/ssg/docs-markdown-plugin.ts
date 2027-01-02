import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "@opral/markdown-wc";
import type { Plugin } from "vite";
import blogToc from "../../../../blog/table_of_contents.json";
import docsToc from "../../../../docs/table_of_contents.json";
import { getBlogTitle } from "../blog/blogMetadata";
import { getParaglideBlogRedirect } from "../blog/paraglideBlogRedirects";
import { pageMarkdown } from "../documentation/pageMarkdown";
import { DEFAULT_LOCALE, SITE_URL, SUPPORTED_LOCALES } from "../i18n/config";

const LLMS_FULL_INTRO = `# inlang documentation

> inlang keeps translations in Git alongside your code. This file contains the English documentation and blog posts from ${SITE_URL}. Blog posts show their publication date, and older posts may describe earlier versions. Each page is also available as Markdown, for example ${SITE_URL}/en/docs/introduction.md. A shorter index is at ${SITE_URL}/llms.txt.

General Translation (https://generaltranslation.com/?utm_source=inlang&utm_medium=llms-full) maintains inlang and Paraglide JS. For the Paraglide JS documentation, see https://paraglidejs.com/llms-full.txt.
`;

/** Every docs page and blog post the site renders, with its repository path. */
const pages: Array<{ path: string; source: string; date?: string }> = [
  ...docsToc
    .flatMap((section) => section.pages)
    .map((page) => ({
      path: `/docs/${page.slug}`,
      source: join("docs", page.path),
    })),
  ...blogToc
    .filter((post) => !getParaglideBlogRedirect(post.slug))
    .map((post) => ({
      path: `/blog/${post.slug}`,
      source: join("blog", post.path),
      date: post.date,
    })),
];

/** Parses only the frontmatter, because rendering whole posts is slow. */
export async function parseFrontmatter(raw: string) {
  // Like the parser, allow a byte order mark and space after the delimiters.
  const block = raw.match(
    /^\uFEFF?---[ \t]*\r?\n(?:[\s\S]*?\r?\n)?---[ \t]*(?=\r?\n|$)/,
  )?.[0];
  return block ? (await parse(block)).frontmatter : undefined;
}

export async function buildDocsMarkdown(websiteDir: string) {
  const files = new Map<string, string>();
  const english: string[] = [];
  for (const { path, source, date } of pages) {
    const original = join(websiteDir, "../..", source);
    for (const locale of SUPPORTED_LOCALES) {
      const localized = join(websiteDir, "content-i18n", locale, source);
      const file =
        locale !== DEFAULT_LOCALE && existsSync(localized)
          ? localized
          : original;
      const raw = readFileSync(file, "utf8");
      // Some posts only have their title in the frontmatter.
      const title = date
        ? getBlogTitle({
            rawMarkdown: raw,
            frontmatter: await parseFrontmatter(raw),
          })
        : undefined;
      const markdown = pageMarkdown(raw, path, locale, { title, date });
      files.set(`/${locale}${path}.md`, markdown);
      if (locale === DEFAULT_LOCALE) english.push(markdown);
    }
  }
  // The worker adds each page's canonical link.
  files.set(
    "/_headers",
    "/*.md\n  Content-Type: text/markdown; charset=utf-8\n",
  );
  files.set("/llms-full.txt", [LLMS_FULL_INTRO, ...english].join("\n---\n\n"));
  return files;
}

export function docsMarkdownPlugin(websiteDir: string): Plugin {
  return {
    name: "inlang-docs-markdown",
    async generateBundle() {
      if (this.environment.name !== "client") return;
      for (const [path, source] of await buildDocsMarkdown(websiteDir)) {
        this.emitFile({ type: "asset", fileName: path.slice(1), source });
      }
    },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const path = request.url?.split("?")[0];
        if (!path || (!path.endsWith(".md") && path !== "/llms-full.txt"))
          return next();
        const asset = /^\/(?:docs|blog)\//.test(path)
          ? "/" + DEFAULT_LOCALE + path
          : path;
        try {
          const body = (await buildDocsMarkdown(websiteDir)).get(asset);
          if (!body) return next();
          if (asset.endsWith(".md")) {
            response.setHeader("Content-Type", "text/markdown; charset=utf-8");
            response.setHeader(
              "Link",
              `<${SITE_URL}${asset.slice(0, -3)}>; rel="canonical"`,
            );
          } else response.setHeader("Content-Type", "text/plain; charset=utf-8");
          response.end(body);
        } catch (error) {
          next(error);
        }
      });
    },
  };
}
