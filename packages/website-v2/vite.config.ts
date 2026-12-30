import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import viteTsConfigPaths from "vite-tsconfig-paths";
import tailwindcss from "@tailwindcss/vite";
import { registry } from "@inlang/marketplace-registry";
import { cloudflare } from "@cloudflare/vite-plugin";
import { docsMarkdownPlugin } from "./src/ssg/docs-markdown-plugin";
import { githubStarsPlugin } from "./src/ssg/github-stars-plugin";
import { viteStaticCopy } from "vite-plugin-static-copy";
import { getStandaloneSiteRedirectForPath } from "./src/marketplace/legacyRedirects";
import { getParaglideBlogRedirectForPath } from "./src/blog/paraglideBlogRedirects";
import {
  SUPPORTED_LOCALES,
  extractLocaleFromPathname,
  isNonLocalizedPath,
  stripLocalePrefix,
  withLocalePrefix,
} from "./src/i18n/config";

const websiteDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(websiteDir, "../..");

const config = defineConfig(({ mode, command }) => {
  const isTest = process.env.VITEST === "true" || mode === "test";
  const env = loadEnv(mode, process.cwd(), "");
  const githubToken =
    process.env.INLANG_WEBSITE_GITHUB_TOKEN ?? env.INLANG_WEBSITE_GITHUB_TOKEN;

  return {
    build: {
      rollupOptions: {
        external: ["node:stream", "node:stream/web", "node:async_hooks"],
      },
    },
    plugins: [
      paraglideVitePlugin({
        project: "./project.inlang",
        outdir: "./src/paraglide",
        emitTsDeclarations: true,
        cookieName: "PARAGLIDE_LOCALE",
        strategy: ["url", "cookie", "preferredLanguage", "baseLocale"],
        urlPatterns: [
          {
            pattern: "/schema/:path(.*)?",
            localized: SUPPORTED_LOCALES.map((locale) => [
              locale,
              "/schema/:path(.*)?",
            ]),
          },
          {
            pattern: "/relay/:path(.*)?",
            localized: SUPPORTED_LOCALES.map((locale) => [
              locale,
              "/relay/:path(.*)?",
            ]),
          },
          {
            pattern: "/",
            localized: SUPPORTED_LOCALES.map((locale) => [
              locale,
              `/${locale}`,
            ]),
          },
          {
            pattern: "/:path(.*)?",
            localized: SUPPORTED_LOCALES.map((locale) => [
              locale,
              `/${locale}/:path(.*)?`,
            ]),
          },
        ],
      }),
      !isTest && docsMarkdownPlugin(websiteDir),
      !isTest && cloudflare({ viteEnvironment: { name: "ssr" } }),
      // this is the plugin that enables path aliases
      viteTsConfigPaths({
        projects: ["./tsconfig.json"],
      }),
      tailwindcss(),
      !isTest &&
        viteStaticCopy({
          targets: [
            {
              src: "../../blog/**",
              dest: command === "serve" ? "blog" : "../client/blog",
            },
            {
              src: "node_modules/inter-ui/LICENSE.txt",
              dest: command === "serve" ? "assets" : "../client/assets",
              rename: "inter-license.txt",
            },
          ],
          watch: command === "serve" ? { reloadPageOnChange: true } : undefined,
        }),
      !isTest &&
        tanstackStart({
          prerender: {
            enabled: true,
            autoSubfolderIndex: false,
            autoStaticPathsDiscovery: true,
            // The TOCs and registry already enumerate the localized pages.
            // Crawling old links also publishes redirects and soft 404s as pages.
            crawlLinks: false,
            concurrency: 8,
            retryCount: 2,
            retryDelay: 1000,
            maxRedirects: 5,
            failOnError: true,
            filter: filterPrerenderPage,
          },
          sitemap: {
            enabled: true,
            host: "https://inlang.com",
          },
          pages: getLocalizedStaticPages(),
        }),
      viteReact(),
      !isTest && githubStarsPlugin({ token: githubToken }),
    ].filter(Boolean),
  };
});

export default config;

function getLocalizedStaticPages() {
  const canonicalPaths = new Set<string>([
    "/",
    "/blog",
    "/c/tools",
    "/c/plugins",
    "/not-found",
  ]);

  // Docs pages
  const docsToc = JSON.parse(
    readFileSync(path.join(repoRoot, "docs/table_of_contents.json"), "utf8"),
  ) as Array<{ pages: Array<{ slug: string }> }>;
  for (const section of docsToc) {
    for (const page of section.pages) {
      canonicalPaths.add(`/docs/${page.slug}`);
    }
  }

  // Blog pages (excluding posts redirected to paraglidejs.com)
  const blogToc = JSON.parse(
    readFileSync(path.join(repoRoot, "blog/table_of_contents.json"), "utf8"),
  ) as Array<{ slug: string }>;
  for (const post of blogToc) {
    const blogPath = `/blog/${post.slug}`;
    if (!getParaglideBlogRedirectForPath(blogPath)) {
      canonicalPaths.add(blogPath);
    }
  }

  // Keep old bookmarks working without advertising retired registry entries.
  const deprecatedPaths = new Set<string>();
  // Marketplace pages
  for (const entry of registry as any[]) {
    const slug = entry.slug
      ? entry.slug.replaceAll(".", "-")
      : entry.id.replaceAll(".", "-");
    const basePath = `/m/${entry.uniqueID}/${slug}`;
    if (getStandaloneSiteRedirectForPath(basePath)) continue;
    canonicalPaths.add(basePath);
    if (entry.deprecated) deprecatedPaths.add(basePath);

    if (!entry.pages) continue;
    const flatPages = flattenPages(entry.pages);

    for (const [route, filePath] of Object.entries(flatPages) as Array<
      [string, string]
    >) {
      if (!filePath || !isMarkdownPath(filePath)) continue;
      const normalized = route.startsWith("/") ? route : `/${route}`;
      const fullPath = `${basePath}${normalized === "/" ? "" : normalized}`;
      canonicalPaths.add(fullPath);
      if (entry.deprecated) deprecatedPaths.add(fullPath);
    }
  }

  const localizedPages: Array<{ path: string; sitemap?: { exclude?: boolean } }> = [];
  for (const locale of SUPPORTED_LOCALES) {
    for (const canonicalPath of canonicalPaths) {
      const localizedPath = withLocalePrefix(canonicalPath, locale);
      if (canonicalPath === "/not-found" || deprecatedPaths.has(canonicalPath)) {
        localizedPages.push({
          path: localizedPath,
          sitemap: { exclude: true },
        });
      } else {
        localizedPages.push({ path: localizedPath });
      }
    }
  }

  return localizedPages;
}

function isRedirectedPath(pathname: string) {
  const unprefixed = stripLocalePrefix(pathname);
  return (
    Boolean(getStandaloneSiteRedirectForPath(unprefixed)) ||
    Boolean(getParaglideBlogRedirectForPath(unprefixed)) ||
    unprefixed === "/c/apps" ||
    unprefixed === "/docs" ||
    unprefixed === "/docs/" ||
    unprefixed === "/documentation" ||
    unprefixed.startsWith("/documentation/")
  );
}

function filterPrerenderPage(page: {
  path: string;
  sitemap?: { exclude?: boolean };
}) {
  // Always allow schema JSON endpoints unprefixed (excluded from HTML sitemap).
  if (page.path.startsWith("/schema/")) {
    page.sitemap = { ...page.sitemap, exclude: true };
    return true;
  }

  if (isNonLocalizedPath(page.path)) {
    return true;
  }

  // Skip unprefixed page paths discovered by autoStaticPathsDiscovery;
  // at runtime, src/worker.ts redirects them to `/:locale/...`.
  const { locale } = extractLocaleFromPathname(page.path);
  if (!locale) {
    page.sitemap = { ...page.sitemap, exclude: true };
    return false;
  }

  if (isRedirectedPath(page.path)) {
    page.sitemap = { ...page.sitemap, exclude: true };
    return false;
  }

  if (stripLocalePrefix(page.path) === "/not-found") {
    page.sitemap = { ...page.sitemap, exclude: true };
  }

  return true;
}

function flattenPages(
  pages: Record<string, string> | Record<string, Record<string, string>>,
) {
  const flatPages: Record<string, string> = {};
  for (const [key, value] of Object.entries(pages) as Array<
    [string, string | Record<string, string>]
  >) {
    if (typeof value === "string") {
      flatPages[key] = value;
    } else {
      for (const [subKey, subValue] of Object.entries(value) as Array<
        [string, string]
      >) {
        flatPages[subKey] = subValue;
      }
    }
  }
  return flatPages;
}

function isMarkdownPath(filePath: string) {
  return filePath.endsWith(".md") || filePath.endsWith(".html");
}
