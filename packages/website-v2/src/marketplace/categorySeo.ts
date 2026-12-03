import {
  OG_LOCALE_MAP,
  SITE_URL,
  buildLocalizedLinks,
  withLocalePrefix,
  type SupportedLocale,
} from "../i18n/config";

const siteUrl = SITE_URL;

const ogImage =
  "https://cdn.jsdelivr.net/gh/opral/inlang@latest/packages/website/public/opengraph/inlang-social-image.jpg";

/** Text of a registry field that is a string or a translation map (with locale fallback to English). */
export const textOf = (value: unknown, locale?: SupportedLocale) => {
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, string | undefined>;
    if (locale && record[locale]) return String(record[locale]);
    return String(record.en ?? "");
  }
  return String(value ?? "");
};

/** Absolute URL of a marketplace item page, as the category cards link to it. */
export const marketplaceItemUrl = (
  item: { uniqueID: string; id: string },
  locale?: SupportedLocale,
) => {
  const path = `/m/${item.uniqueID}/${item.id.replaceAll(".", "-")}`;
  return `${siteUrl}${locale ? withLocalePrefix(path, locale) : path}`;
};

export type CategoryItem = {
  name: string;
  description: string;
  /** Absolute URL of the page the card links to. */
  url: string;
};

type CategoryHeadInput = {
  /** Path of the category page, for example `/c/plugins`. */
  path: string;
  title: string;
  description: string;
  items: CategoryItem[];
  locale?: SupportedLocale;
};

/** CollectionPage with an ItemList of the cards on a category page. */
export function buildCategoryJsonLd(input: CategoryHeadInput) {
  const localizedPath = input.locale
    ? withLocalePrefix(input.path, input.locale)
    : input.path;
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: input.title,
    description: input.description,
    url: `${siteUrl}${localizedPath}`,
    isPartOf: { "@type": "WebSite", name: "inlang", url: siteUrl },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: input.items.length,
      itemListElement: input.items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "SoftwareApplication",
          name: item.name,
          description: item.description,
          url: item.url,
          applicationCategory: "DeveloperApplication",
        },
      })),
    },
  };
}

/** Head tags for a category page: meta, canonical link, hreflang alternates, and JSON-LD. */
export function buildCategoryHead(input: CategoryHeadInput) {
  const localizedPath = input.locale
    ? withLocalePrefix(input.path, input.locale)
    : input.path;
  const url = `${siteUrl}${localizedPath}`;
  const links = input.locale
    ? buildLocalizedLinks(input.path, input.locale)
    : [{ rel: "canonical", href: url }];

  return {
    meta: [
      { title: input.title },
      { name: "description", content: input.description },
      { property: "og:title", content: input.title },
      { property: "og:description", content: input.description },
      { property: "og:url", content: url },
      { property: "og:type", content: "website" },
      ...(input.locale
        ? [{ property: "og:locale", content: OG_LOCALE_MAP[input.locale] }]
        : []),
      { property: "og:image", content: ogImage },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: input.title },
      { name: "twitter:description", content: input.description },
      { name: "twitter:image", content: ogImage },
      { name: "twitter:site", content: "@inlanghq" },
      { name: "twitter:creator", content: "@inlanghq" },
    ],
    links,
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify(buildCategoryJsonLd(input)),
      },
    ],
  };
}
