import toc from "../../../../docs/table_of_contents.json";

const firstSlug = toc[0]?.pages[0]?.slug;

// Navigation and the legacy /docs redirect must land on the same page.
export const docsHomePath = firstSlug ? `/docs/${firstSlug}` : "/";

export const docsHome = firstSlug
  ? ({ to: "/docs/$slug", params: { slug: firstSlug } } as const)
  : ({ to: "/" } as const);
