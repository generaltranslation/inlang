import {
  DEFAULT_LOCALE,
  SITE_URL,
  extractLocaleFromPathname,
  isNonLocalizedPath,
  isSupportedLocale,
  withLocalePrefix,
  type SupportedLocale,
} from "./config";

const localizedMarkdownFiles = import.meta.glob<string>(
  "../../content-i18n/**/*.md",
  {
    query: "?raw",
    import: "default",
  },
);

const localizedJsonFiles = import.meta.glob<string>(
  "../../content-i18n/**/*.json",
  {
    query: "?raw",
    import: "default",
  },
);

const englishDocsMarkdownFiles = import.meta.glob<string>(
  "../../../../docs/**/*.md",
  {
    query: "?raw",
    import: "default",
  },
);

const englishDocsJsonFiles = import.meta.glob<string>(
  "../../../../docs/*.json",
  {
    query: "?raw",
    import: "default",
  },
);

const englishBlogMarkdownFiles = import.meta.glob<string>(
  "../../../../blog/**/*.md",
  {
    query: "?raw",
    import: "default",
  },
);

const englishBlogJsonFiles = import.meta.glob<string>(
  "../../../../blog/*.json",
  {
    query: "?raw",
    import: "default",
  },
);

function normalizeLocale(locale?: string): SupportedLocale {
  return locale && isSupportedLocale(locale) ? locale : DEFAULT_LOCALE;
}

export async function getLocalizedDocsJson(
  filename: string,
  locale?: string,
): Promise<string> {
  const resolvedLocale = normalizeLocale(locale);
  if (resolvedLocale !== DEFAULT_LOCALE) {
    const localizedLoader =
      localizedJsonFiles[
        `../../content-i18n/${resolvedLocale}/docs/${filename}`
      ];
    if (localizedLoader) {
      return localizedLoader();
    }
  }
  const loader = englishDocsJsonFiles[`../../../../docs/${filename}`];
  if (!loader) {
    throw new Error(`Missing docs file: ${filename}`);
  }
  return loader();
}

export async function getLocalizedDocsMarkdown(
  relativePath: string,
  locale?: string,
): Promise<string> {
  const resolvedLocale = normalizeLocale(locale);
  const normalized = relativePath.replace(/^[./]+/, "");
  if (resolvedLocale !== DEFAULT_LOCALE) {
    const localizedLoader =
      localizedMarkdownFiles[
        `../../content-i18n/${resolvedLocale}/docs/${normalized}`
      ];
    if (localizedLoader) {
      return localizedLoader();
    }
  }
  const loader = englishDocsMarkdownFiles[`../../../../docs/${normalized}`];
  if (!loader) {
    throw new Error(`Missing docs markdown: ${relativePath}`);
  }
  return loader();
}

export async function getLocalizedBlogJson(filename: string): Promise<string> {
  const loader = englishBlogJsonFiles[`../../../../blog/${filename}`];
  if (!loader) {
    throw new Error(`Missing blog file: ${filename}`);
  }
  return loader();
}

export async function getLocalizedBlogMarkdown(
  relativePath: string,
  locale?: string,
): Promise<string> {
  const resolvedLocale = normalizeLocale(locale);
  const normalized = relativePath.replace(/^[./]+/, "");
  if (resolvedLocale !== DEFAULT_LOCALE) {
    const localizedLoader =
      localizedMarkdownFiles[
        `../../content-i18n/${resolvedLocale}/blog/${normalized}`
      ];
    if (localizedLoader) {
      return localizedLoader();
    }
  }
  const loader = englishBlogMarkdownFiles[`../../../../blog/${normalized}`];
  if (!loader) {
    throw new Error(`Missing blog markdown: ${relativePath}`);
  }
  return loader();
}

const SITE_HOST = new URL(SITE_URL).host;

/**
 * Rewrites internal site links (both root-relative `/...` and same-site
 * `https://inlang.com/...` URLs) in rendered Markdown HTML so navigation
 * inside docs, blog posts, and marketplace pages preserves the active locale.
 */
export function localizeInternalHtmlLinks(
  html: string,
  locale: SupportedLocale,
): string {
  return html.replace(/href=(["'])([^"']+)\1/gi, (match, quote, rawHref) => {
    const href = String(rawHref);
    if (href.startsWith("//") || href.startsWith("#")) return match;

    // Root-relative internal links
    if (href.startsWith("/")) {
      const pathMatch = href.match(/^([^?#]*)([?#].*)?$/);
      const pathname = pathMatch?.[1] ?? "";
      const suffix = pathMatch?.[2] ?? "";
      if (!pathname || isNonLocalizedPath(pathname)) return match;
      if (extractLocaleFromPathname(pathname).locale) return match;
      return `href=${quote}${withLocalePrefix(pathname, locale)}${suffix}${quote}`;
    }

    // Same-site absolute links (e.g. https://inlang.com/c/plugins)
    if (/^https?:\/\//i.test(href)) {
      let parsed: URL;
      try {
        parsed = new URL(href);
      } catch {
        return match;
      }
      if (parsed.host !== SITE_HOST) return match;
      if (isNonLocalizedPath(parsed.pathname)) return match;
      if (extractLocaleFromPathname(parsed.pathname).locale) return match;
      parsed.pathname = withLocalePrefix(parsed.pathname, locale);
      return `href=${quote}${parsed.toString()}${quote}`;
    }

    return match;
  });
}
