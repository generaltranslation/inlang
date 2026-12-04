export const SITE_URL = "https://inlang.com";

export const SUPPORTED_LOCALES = [
  "en",
  "es",
  "fr",
  "zh",
  "ja",
  "it",
  "ru",
] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: SupportedLocale = "en";

export const LOCALE_LABELS: Record<SupportedLocale, string> = {
  en: "English",
  es: "Español",
  fr: "Français",
  zh: "中文",
  ja: "日本語",
  it: "Italiano",
  ru: "Русский",
};

export const OG_LOCALE_MAP: Record<SupportedLocale, string> = {
  en: "en_US",
  es: "es_ES",
  fr: "fr_FR",
  zh: "zh_CN",
  ja: "ja_JP",
  it: "it_IT",
  ru: "ru_RU",
};

export const INTL_LOCALE_MAP: Record<SupportedLocale, string> = {
  en: "en-US",
  es: "es-ES",
  fr: "fr-FR",
  zh: "zh-CN",
  ja: "ja-JP",
  it: "it-IT",
  ru: "ru-RU",
};

const LOCALE_SET = new Set<string>(SUPPORTED_LOCALES);
const ROSTER_BY_TAG = new Map<string, SupportedLocale>(
  SUPPORTED_LOCALES.map((locale) => [locale.toLowerCase(), locale]),
);

export function isSupportedLocale(value: string): value is SupportedLocale {
  return LOCALE_SET.has(value);
}

/**
 * Paths that must remain unprefixed across all locales (schemas, proxy
 * endpoints, static assets, and TanStack Start internals).
 */
const NON_LOCALIZED_PREFIXES = [
  "/schema",
  "/relay",
  "/_serverFn",
  "/favicon",
  "/images",
  "/assets",
];

const NON_LOCALIZED_EXACT = new Set([
  "/llms.txt",
  "/robots.txt",
  "/sitemap.xml",
  "/pages.json",
  "/favicon.ico",
]);

export function isNonLocalizedPath(pathname: string): boolean {
  if (NON_LOCALIZED_EXACT.has(pathname)) return true;
  if (
    NON_LOCALIZED_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
    return true;
  }
  // Static file extensions (images, fonts, css, js, xml, json, etc.)
  const lastSegment = pathname.split("/").pop() ?? "";
  if (lastSegment.includes(".")) return true;
  return false;
}

/**
 * Extracts a leading supported locale segment (exact match) from a pathname.
 */
export function extractLocaleFromPathname(pathname: string): {
  locale: SupportedLocale | null;
  pathWithoutLocale: string;
} {
  const match = pathname.match(/^\/([a-zA-Z0-9-]+)(\/.*)?$/);
  if (!match) {
    return { locale: null, pathWithoutLocale: pathname || "/" };
  }
  const candidate = match[1];
  if (isSupportedLocale(candidate)) {
    return {
      locale: candidate,
      pathWithoutLocale: match[2] || "/",
    };
  }
  return { locale: null, pathWithoutLocale: pathname || "/" };
}

/**
 * Strips a leading supported locale prefix if present.
 */
export function stripLocalePrefix(pathname: string): string {
  return extractLocaleFromPathname(pathname).pathWithoutLocale;
}

/**
 * Prefixes a canonical (unprefixed) pathname with a supported locale.
 * `/` -> `/${locale}`, `/docs/intro` -> `/${locale}/docs/intro`.
 */
export function withLocalePrefix(
  pathname: string,
  locale: SupportedLocale,
): string {
  const cleanPath = stripLocalePrefix(pathname);
  if (cleanPath === "/" || cleanPath === "") {
    return `/${locale}`;
  }
  const normalized = cleanPath.startsWith("/") ? cleanPath : `/${cleanPath}`;
  return `/${locale}${normalized}`;
}

/**
 * Builds canonical + hreflang alternate link objects for a de-localized path
 * (e.g. `/`, `/docs/introduction`, `/c/tools`).
 */
export function buildLocalizedLinks(
  canonicalPath: string,
  locale: SupportedLocale,
  siteUrl: string = SITE_URL,
): Array<{ rel: string; href: string; hrefLang?: string }> {
  const cleanPath = stripLocalePrefix(canonicalPath);
  const canonicalHref = `${siteUrl}${withLocalePrefix(cleanPath, locale)}`;
  const links: Array<{ rel: string; href: string; hrefLang?: string }> = [
    { rel: "canonical", href: canonicalHref },
  ];
  for (const target of SUPPORTED_LOCALES) {
    links.push({
      rel: "alternate",
      hrefLang: target,
      href: `${siteUrl}${withLocalePrefix(cleanPath, target)}`,
    });
  }
  links.push({
    rel: "alternate",
    hrefLang: "x-default",
    href: `${siteUrl}${withLocalePrefix(cleanPath, DEFAULT_LOCALE)}`,
  });
  return links;
}

export type LocaleRedirect = {
  target: string;
  status: 301 | 307;
};

/**
 * Resolves redirects for:
 * - Case-mismatched supported locales (`/EN/docs` -> 301 `/en/docs`)
 * - Regional variants of supported locales (`/zh-CN/docs` -> 307 `/zh/docs`,
 *   `/en-US` -> 307 `/en`)
 * - Unsupported regional locale prefixes (`/fr-FR/docs` -> 301 `/en/docs`)
 *
 * Mirrors the locale redirect behavior in generaltranslation.com's proxy.
 */
// Match valid BCP-47 language + script/region subtags (e.g. zh-CN, zh-Hans,
// zh-Hans-CN, es-419, fr-FR) without colliding with hyphenated page slugs like
// `/not-found`.
const REGION_LOCALE_PREFIX_RE =
  /^\/([a-zA-Z]{2,3}(?:-[a-zA-Z]{4})?-(?:[a-zA-Z]{2}|\d{3})|[a-zA-Z]{2,3}-[a-zA-Z]{4})(\/.*)?$/;
const CASED_LOCALE_PREFIX_RE = /^\/([a-zA-Z]{2,3})(\/.*)?$/;

export function resolveLocaleVariantRedirect(
  pathname: string,
): LocaleRedirect | null {
  if (isNonLocalizedPath(pathname)) return null;

  const regionMatch = pathname.match(REGION_LOCALE_PREFIX_RE);
  if (regionMatch) {
    const tag = regionMatch[1];
    const rest = regionMatch[2] ?? "";
    const exact = ROSTER_BY_TAG.get(tag.toLowerCase());
    if (exact) {
      return exact === tag ? null : { target: `/${exact}${rest}`, status: 301 };
    }
    const baseLang = ROSTER_BY_TAG.get(tag.split("-")[0]?.toLowerCase() ?? "");
    if (baseLang) {
      return { target: `/${baseLang}${rest}`, status: 307 };
    }
    return { target: `/${DEFAULT_LOCALE}${rest}`, status: 301 };
  }

  const casedMatch = pathname.match(CASED_LOCALE_PREFIX_RE);
  if (casedMatch) {
    const tag = casedMatch[1];
    const rest = casedMatch[2] ?? "";
    const exact = ROSTER_BY_TAG.get(tag.toLowerCase());
    if (exact && exact !== tag) {
      return { target: `/${exact}${rest}`, status: 301 };
    }
  }

  return null;
}

/**
 * Parses an Accept-Language header and picks the best matching supported locale.
 */
export function pickLocaleFromAcceptLanguage(
  header: string | null,
): SupportedLocale | null {
  if (!header) return null;
  const candidates = header
    .split(",")
    .map((part) => {
      const [rawTag, ...params] = part.trim().split(";");
      const qParam = params.find((p) => p.trim().startsWith("q="));
      const q = qParam ? Number.parseFloat(qParam.trim().slice(2)) : 1;
      return { tag: rawTag.trim().toLowerCase(), q: Number.isNaN(q) ? 0 : q };
    })
    .filter((entry) => entry.tag && entry.q > 0)
    .sort((a, b) => b.q - a.q);

  for (const { tag } of candidates) {
    const exact = ROSTER_BY_TAG.get(tag);
    if (exact) return exact;
    const base = ROSTER_BY_TAG.get(tag.split("-")[0] ?? "");
    if (base) return base;
  }
  return null;
}
