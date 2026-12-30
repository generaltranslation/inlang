import {
  extractMarkdownDescription,
  extractMarkdownH1,
} from "../marketplace/seo";

type DocsMetadataInput = {
  rawMarkdown: string;
  frontmatter?: Record<string, unknown>;
};

export function getDocTitle({ rawMarkdown, frontmatter }: DocsMetadataInput) {
  const ogTitle =
    typeof frontmatter?.["og:title"] === "string"
      ? frontmatter["og:title"]
      : undefined;
  if (ogTitle) {
    return ogTitle;
  }

  return extractMarkdownH1(rawMarkdown);
}

export function getDocDescription({
  rawMarkdown,
  frontmatter,
}: DocsMetadataInput) {
  const ogDescription =
    typeof frontmatter?.["og:description"] === "string"
      ? frontmatter["og:description"]
      : undefined;
  if (ogDescription) {
    return ogDescription;
  }

  return extractMarkdownDescription(rawMarkdown);
}

/** Breadcrumb and article structured data for a docs page. */
export function buildDocsJsonLd({
  title,
  description,
  url,
  homeUrl,
  image,
  locale,
}: {
  title: string;
  description?: string;
  url: string;
  homeUrl: string;
  image: string;
  locale: string;
}) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "inlang", item: homeUrl },
        { "@type": "ListItem", position: 2, name: title, item: url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      headline: title,
      ...(description ? { description } : {}),
      url,
      image,
      inLanguage: locale,
      publisher: {
        "@type": "Organization",
        "@id": "https://generaltranslation.com/#organization",
        name: "General Translation",
        url: "https://generaltranslation.com",
      },
    },
  ];
}
