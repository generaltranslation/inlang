import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { parse } from "@opral/markdown-wc";
import { getBlogDescription, getBlogTitle } from "../../blog/blogMetadata";
import { getParaglideBlogRedirect } from "../../blog/paraglideBlogRedirects";
import { PageHeader } from "../../components/PageHeader";
import { button } from "../../components/buttons";
import { DitherCanvas } from "../../components/dither/DitherCanvas";
import { createCoverScene } from "../../components/dither/scenes";
import { m } from "../../paraglide/messages";
import { getLocale } from "../../paraglide/runtime";
import {
  DEFAULT_LOCALE,
  INTL_LOCALE_MAP,
  OG_LOCALE_MAP,
  SITE_URL,
  buildLocalizedLinks,
  isSupportedLocale,
  withLocalePrefix,
  type SupportedLocale,
} from "../../i18n/config";
import {
  getLocalizedBlogJson,
  getLocalizedBlogMarkdown,
} from "../../i18n/contentLoader";

type Author = {
  name: string;
  avatar?: string | null;
};

const ogImage = "https://inlang.com/images/og-image.png";

const loadBlogIndex = createServerFn({ method: "GET" }).handler(async (ctx) => {
  const data = ctx.data as { locale?: string } | undefined;
  const locale: SupportedLocale =
    data?.locale && isSupportedLocale(data.locale)
      ? data.locale
      : DEFAULT_LOCALE;

  // Load authors
  const authorsContent = await getLocalizedBlogJson("authors.json");
  const authorsMap = JSON.parse(authorsContent) as Record<
    string,
    { name: string; avatar?: string | null }
  >;

  // Load table of contents
  const tocContent = await getLocalizedBlogJson("table_of_contents.json");
  const toc = JSON.parse(tocContent) as Array<{
    path: string;
    slug: string;
    date?: string;
    authors?: string[];
  }>;

  const posts = await Promise.all(
    toc
      .filter((item) => getParaglideBlogRedirect(item.slug) === undefined)
      .map(async (item) => {
        const relativePath = item.path.startsWith("./")
          ? item.path.slice(2)
          : item.path;
        const rawMarkdown = await getLocalizedBlogMarkdown(
          relativePath,
          locale,
        );
        const parsed = await parse(rawMarkdown);
        const title = getBlogTitle({
          rawMarkdown,
          frontmatter: parsed.frontmatter,
        });
        const description = getBlogDescription({
          rawMarkdown,
          frontmatter: parsed.frontmatter,
        });

        // Resolve author IDs to author objects
        const authors = item.authors
          ?.map((authorId) => authorsMap[authorId])
          .filter(Boolean) as Author[] | undefined;

        // Extract og:image from frontmatter - use relative paths for local assets
        const ogImageRaw =
          typeof parsed.frontmatter?.["og:image"] === "string"
            ? parsed.frontmatter["og:image"]
            : undefined;
        const postOgImage = ogImageRaw
          ? resolveLocalBlogAsset(ogImageRaw, item.slug)
          : undefined;

        return {
          slug: item.slug,
          title,
          description,
          date: item.date,
          authors,
          ogImage: postOgImage,
        };
      }),
  );

  posts.sort((a, b) => {
    if (!a.date && !b.date) return 0;
    if (!a.date) return 1;
    if (!b.date) return -1;
    return new Date(b.date).getTime() - new Date(a.date).getTime();
  });

  return { locale, posts };
});

export const Route = createFileRoute("/blog/")({
  loader: async () => {
    const rawLocale = getLocale();
    const locale = isSupportedLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
    // @ts-expect-error - TanStack Start server function type inference
    return await loadBlogIndex({ data: { locale } });
  },
  head: ({ loaderData }) => {
    const locale: SupportedLocale = loaderData?.locale ?? DEFAULT_LOCALE;
    const canonicalUrl = `${SITE_URL}${withLocalePrefix("/blog", locale)}`;
    const blogTitle = m.blog_meta_title();
    const blogDescription = m.blog_meta_description();

    return {
      links: buildLocalizedLinks("/blog", locale),
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Blog",
            name: blogTitle,
            description: blogDescription,
            url: canonicalUrl,
          }),
        },
      ],
      meta: [
        { title: blogTitle },
        { name: "description", content: blogDescription },
        { property: "og:title", content: blogTitle },
        { property: "og:description", content: blogDescription },
        { property: "og:url", content: canonicalUrl },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "inlang" },
        { property: "og:locale", content: OG_LOCALE_MAP[locale] },
        { property: "og:image", content: ogImage },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:image", content: ogImage },
        { name: "twitter:image:alt", content: "inlang blog" },
        { name: "twitter:title", content: blogTitle },
        { name: "twitter:description", content: blogDescription },
        { name: "twitter:site", content: "@paraglidejs" },
      ],
    };
  },
  component: BlogIndexPage,
});

function BlogIndexPage() {
  const { locale, posts } = Route.useLoaderData();
  const intlLocale = INTL_LOCALE_MAP[locale];

  return (
    <div>
      <PageHeader title={m.blog_heading()}>
        <form
          action="https://buttondown.com/api/emails/embed-subscribe/inlangs-blog"
          method="post"
          target="_blank"
          className="mt-7 max-w-[440px]"
        >
          <label htmlFor="blog-email" className="text-[16px] text-ink-muted">
            {m.blog_subscribe_prompt()}
          </label>
          <div className="mt-3 flex gap-2">
            <input
              id="blog-email"
              type="email"
              name="email"
              autoComplete="email"
              placeholder={m.blog_subscribe_placeholder()}
              required
              className="min-h-11 min-w-0 flex-1 rounded-md border border-line-strong bg-paper px-3.5 text-[16px] placeholder:text-ink-faint"
            />
            <button type="submit" className={`cursor-pointer ${button.ink}`}>
              {m.blog_subscribe_button()}
            </button>
          </div>
        </form>
      </PageHeader>
      <div aria-hidden="true" className="hatch" />
      <ul className="page panel my-12 divide-y divide-line md:my-16">
        {posts.map((post, index) => (
          <li key={post.slug}>
            <Link
              to="/blog/$slug"
              params={{ slug: post.slug }}
              className="gutter group flex flex-col gap-5 py-7 transition-colors hover:bg-panel-soft sm:flex-row sm:items-center sm:gap-8"
            >
              <span className="relative block aspect-[40/21] w-full shrink-0 overflow-hidden rounded-md border border-line bg-panel-soft sm:w-[220px]">
                {post.ogImage ? (
                  <img
                    src={post.ogImage}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <CoverArt seed={index + 1} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <h2 className="text-[21px] leading-snug font-medium tracking-[-0.025em] text-balance transition-colors group-hover:text-brand">
                  {post.title ?? post.slug}
                </h2>
                <span className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-ink-muted">
                  {post.authors?.map((author) => (
                    <span key={author.name} className="flex items-center gap-2">
                      {author.avatar && (
                        <img
                          src={author.avatar}
                          alt=""
                          className="h-5 w-5 rounded-full object-cover"
                        />
                      )}
                      {author.name}
                    </span>
                  ))}
                  {post.date && (
                    <time dateTime={post.date}>
                      {formatDate(post.date, intlLocale)}
                    </time>
                  )}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CoverArt({ seed }: { seed: number }) {
  const scene = useMemo(() => createCoverScene(seed), [seed]);
  return <DitherCanvas scene={scene} cell={2} />;
}

function formatDate(dateString: string, intlLocale: string): string {
  try {
    const date = new Date(dateString);
    return date.toLocaleDateString(intlLocale, {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return dateString;
  }
}

function resolveLocalBlogAsset(value: string, slug: string): string {
  // If it's already an absolute URL, return as-is
  if (/^[a-z][a-z0-9+.-]*:/.test(value)) return value;
  // Convert relative paths (like ./assets/image.png) to /blog/slug/assets/image.png
  const normalized = value.replace(/^\.\//, "");
  return `/blog/${slug}/${normalized}`;
}
