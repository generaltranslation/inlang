import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const websiteDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const clientDist = path.join(websiteDir, "dist/client");
const settings = JSON.parse(
  readFileSync(path.join(websiteDir, "project.inlang/settings.json"), "utf8"),
);
const supportedLocales = settings.locales ?? ["en"];
const defaultLocale = settings.baseLocale ?? "en";
const localePrefixRe = new RegExp(`^/(${supportedLocales.join("|")})(?=/|$)`);

// Marketplace pages that redirect to a standalone website.
// Keep in sync with `standaloneSites` in src/marketplace/legacyRedirects.ts.
const standaloneSitePaths = [
  "/m/gerre34r/library-inlang-paraglideJs",
  "/m/tdozzpar/app-inlang-finkLocalizationEditor",
];

function stripLocale(pathname) {
  const stripped = pathname.replace(localePrefixRe, "");
  return stripped || "/";
}

function withLocale(canonicalPath, locale) {
  const clean = stripLocale(canonicalPath);
  return clean === "/" ? `/${locale}` : `/${locale}${clean}`;
}

function isRedirectedPath(pathname) {
  const unprefixed = stripLocale(pathname);

  if (
    standaloneSitePaths.some(
      (basePath) =>
        unprefixed === basePath ||
        unprefixed === `${basePath}/` ||
        unprefixed.startsWith(`${basePath}/`),
    )
  ) {
    return true;
  }

  if (
    unprefixed.startsWith("/m/dxnzrydw/") ||
    unprefixed.startsWith("/m/osslbuzt/") ||
    unprefixed.startsWith("/m/iljlwzfs/")
  ) {
    return true;
  }

  return (
    unprefixed === "/blog/tanstack-ci" ||
    unprefixed === "/blog/tanstack-ci/" ||
    unprefixed === "/blog/dont-lazy-load" ||
    unprefixed === "/blog/dont-lazy-load/" ||
    unprefixed === "/c/apps" ||
    unprefixed === "/docs" ||
    unprefixed === "/docs/" ||
    unprefixed === "/documentation" ||
    unprefixed.startsWith("/documentation/")
  );
}

const pagesPath = path.join(clientDist, "pages.json");
if (existsSync(pagesPath)) {
  const pagesData = JSON.parse(readFileSync(pagesPath, "utf8"));
  pagesData.pages = pagesData.pages?.filter(
    (page) => !isRedirectedPath(page.path),
  );
  writeFileSync(pagesPath, `${JSON.stringify(pagesData, null, 2)}\n`);
}

const sitemapPath = path.join(clientDist, "sitemap.xml");
if (existsSync(sitemapPath)) {
  // TanStack emits HTTPS here. XML namespace identifiers must match the
  // Sitemaps protocol exactly, independently of the page URLs.
  let sitemap = readFileSync(sitemapPath, "utf8").replace(
    /(<urlset\b[^>]*?\sxmlns=")https:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/,
    '$1http://www.sitemaps.org/schemas/sitemap/0.9"',
  );
  if (!sitemap.includes("xmlns:xhtml=")) {
    sitemap = sitemap.replace(
      "<urlset ",
      '<urlset xmlns:xhtml="http://www.w3.org/1999/xhtml" ',
    );
  }
  const cleaned = sitemap.replace(
    /\s*<url>\s*<loc>([^<]+)<\/loc>([\s\S]*?)<\/url>/g,
    (entry, loc, rest) => {
      try {
        const parsed = new URL(loc);
        if (parsed.hash) return "";
        const pathname = parsed.pathname;
        if (isRedirectedPath(pathname)) return "";
        if (!localePrefixRe.test(pathname)) return "";
        if (rest.includes("xhtml:link")) return entry;

        const origin = parsed.origin;
        const canonicalPath = stripLocale(pathname);
        const alternates = [
          ...supportedLocales.map(
            (locale) =>
              `    <xhtml:link rel="alternate" hreflang="${locale}" href="${origin}${withLocale(canonicalPath, locale)}" />`,
          ),
          `    <xhtml:link rel="alternate" hreflang="x-default" href="${origin}${withLocale(canonicalPath, defaultLocale)}" />`,
        ].join("\n");
        return `\n  <url>\n    <loc>${loc}</loc>${rest.trimEnd()}\n${alternates}\n  </url>`;
      } catch {
        return entry;
      }
    },
  );
  writeFileSync(sitemapPath, cleaned);

  // Keep the section sitemap at the root so it covers every locale prefix.
  // Reuse the final entries, including their exclusions and hreflang links.
  const docsSitemap = cleaned.replace(
    /\s*<url>\s*<loc>([^<]+)<\/loc>[\s\S]*?<\/url>/g,
    (entry, loc) => {
      const route = stripLocale(new URL(loc).pathname);
      return route.startsWith("/docs/") ? entry : "";
    },
  );
  writeFileSync(path.join(clientDist, "sitemap-docs.xml"), docsSitemap);
}
