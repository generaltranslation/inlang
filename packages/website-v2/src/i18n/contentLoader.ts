import {
  DEFAULT_LOCALE,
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

/**
 * Rewrites internal site-root links in rendered Markdown HTML so navigation
 * inside docs and blog posts preserves the active locale prefix.
 */
export function localizeInternalHtmlLinks(
  html: string,
  locale: SupportedLocale,
): string {
  return html.replace(/href=(["'])(\/[^"']*)\1/gi, (match, quote, rawHref) => {
    const href = String(rawHref);
    if (href.startsWith("//")) return match;
    const pathMatch = href.match(/^([^?#]*)([?#].*)?$/);
    const pathname = pathMatch?.[1] ?? "";
    const suffix = pathMatch?.[2] ?? "";
    if (!pathname || isNonLocalizedPath(pathname)) return match;
    if (extractLocaleFromPathname(pathname).locale) return match;
    return `href=${quote}${withLocalePrefix(pathname, locale)}${suffix}${quote}`;
  });
}
