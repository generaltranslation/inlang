import { expect, it } from "vitest";
import { buildDocsJsonLd } from "./docsMetadata";

it("describes a docs page with a breadcrumb and an article", () => {
  const url = "https://inlang.com/fr/docs/settings";
  const [breadcrumb, article] = buildDocsJsonLd({
    title: "Paramètres",
    url,
    homeUrl: "https://inlang.com/fr",
    image: "https://inlang.com/images/og-image.png",
    locale: "fr",
  });
  expect(breadcrumb).toMatchObject({
    "@type": "BreadcrumbList",
    itemListElement: [{ item: "https://inlang.com/fr" }, { item: url }],
  });
  expect(article).toMatchObject({
    "@type": "TechArticle",
    headline: "Paramètres",
    inLanguage: "fr",
    url,
  });
  expect(article).not.toHaveProperty("description");
});
