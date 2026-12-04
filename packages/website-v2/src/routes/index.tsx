import { createFileRoute } from "@tanstack/react-router";
import { getGithubStars } from "../github-stars-cache";
import { AgentFlow } from "../components/home/AgentFlow";
import { DownloadsChart } from "../components/home/DownloadsChart";
import { Faq, getFaqs } from "../components/home/Faq";
import { FinalCta } from "../components/home/FinalCta";
import { Hero } from "../components/home/Hero";
import { EcosystemSection, PluginsSection } from "../components/home/Plugins";
import { Proof } from "../components/home/Proof";
import { TmsSection } from "../components/home/TmsSection";
import { TranslatorsSection } from "../components/home/TranslatorsSection";
import { WhenToUse } from "../components/home/WhenToUse";
import { m } from "../paraglide/messages";
import { getLocale } from "../paraglide/runtime";
import {
  DEFAULT_LOCALE,
  OG_LOCALE_MAP,
  SITE_URL,
  buildLocalizedLinks,
  isSupportedLocale,
  withLocalePrefix,
} from "../i18n/config";

const ogImage =
  "https://cdn.jsdelivr.net/gh/opral/inlang@latest/packages/website/public/opengraph/inlang-social-image.jpg";

export const Route = createFileRoute("/")({
  head: () => {
    const rawLocale = getLocale();
    const locale = isSupportedLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
    const pageTitle = m.home_meta_title();
    const siteDescription = m.home_meta_description();
    const canonicalUrl = `${SITE_URL}${withLocalePrefix("/", locale)}`;
    const faqs = getFaqs();
    const jsonLd = [
      {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "inlang",
        url: canonicalUrl,
        applicationCategory: "DeveloperApplication",
        operatingSystem: "Cross-platform",
        description: siteDescription,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        sameAs: [
          "https://github.com/opral/inlang",
          "https://www.npmjs.com/package/@inlang/sdk",
        ],
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((faq) => ({
          "@type": "Question",
          name: faq.q,
          acceptedAnswer: { "@type": "Answer", text: faq.a },
        })),
      },
    ];

    return {
      meta: [
        { title: pageTitle },
        { name: "description", content: siteDescription },
        { property: "og:title", content: pageTitle },
        { property: "og:description", content: siteDescription },
        { property: "og:url", content: canonicalUrl },
        { property: "og:locale", content: OG_LOCALE_MAP[locale] },
        { property: "og:image", content: ogImage },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:image", content: ogImage },
        { name: "twitter:image:alt", content: "inlang" },
        { name: "twitter:title", content: pageTitle },
        { name: "twitter:description", content: siteDescription },
        { name: "twitter:site", content: "@inlanghq" },
        { name: "twitter:creator", content: "@inlanghq" },
      ],
      links: [
        ...buildLocalizedLinks("/", locale),
        { rel: "alternate", type: "text/plain", href: "/llms.txt" },
      ],
      scripts: jsonLd.map((entry) => ({
        type: "application/ld+json",
        children: JSON.stringify(entry),
      })),
    };
  },
  component: LandingPage,
});

const formatStars = (count: number) => {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return count.toString();
};

function LandingPage() {
  const githubStars = getGithubStars("opral/inlang");
  const stars = githubStars ? formatStars(githubStars) : "2k+";

  return (
    <div className="bg-paper text-ink">
      <Hero stars={stars} />
      <Proof />
      <TmsSection />
      <AgentFlow />
      <TranslatorsSection />
      <PluginsSection />
      <EcosystemSection />
      <DownloadsChart />
      <WhenToUse />
      <Faq />
      <FinalCta />
    </div>
  );
}
