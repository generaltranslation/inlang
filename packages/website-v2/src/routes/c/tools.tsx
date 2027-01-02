import { createFileRoute, Link } from "@tanstack/react-router";
import { registry } from "@inlang/marketplace-registry";
import { getStandaloneSiteRedirect } from "../../marketplace/legacyRedirects";
import {
  buildCategoryHead,
  marketplaceItemUrl,
  textOf,
} from "../../marketplace/categorySeo";
import { getToolFacts } from "../../marketplace/categoryFacts";
import {
  BuildYourOwnCard,
  CategoryCard,
  categoryGridClass,
} from "../../marketplace/CategoryCard";
import { PageHeader } from "../../components/PageHeader";
import { Arrow, button } from "../../components/buttons";
import { m } from "../../paraglide/messages";
import { getLocale } from "../../paraglide/runtime";
import { DEFAULT_LOCALE, isSupportedLocale } from "../../i18n/config";

const prioritizedTools = new Map([
  ["paraglide js", 0],
  ["inlang cli", 1],
]);

// Filter tools and libraries from the registry
const tools = registry
  .filter((item) => {
    const itemType = item.id.split(".")[0];
    return (itemType === "app" || itemType === "library") && !item.deprecated;
  })
  .sort((a, b) => {
    const aName =
      typeof a.displayName === "object" ? a.displayName.en : a.displayName;
    const bName =
      typeof b.displayName === "object" ? b.displayName.en : b.displayName;
    const aKey = aName.toLowerCase();
    const bKey = bName.toLowerCase();
    const aPriority =
      prioritizedTools.get(aKey) ?? (aKey.startsWith("sherlock") ? 2 : 3);
    const bPriority =
      prioritizedTools.get(bKey) ?? (bKey.startsWith("sherlock") ? 2 : 3);

    if (aPriority !== bPriority) {
      return aPriority - bPriority;
    }

    return aName.localeCompare(bName);
  });

export const Route = createFileRoute("/c/tools")({
  head: () => {
    const rawLocale = getLocale();
    const locale = isSupportedLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
    return buildCategoryHead({
      path: "/c/tools",
      locale,
      title: m.tools_meta_title(),
      description: m.tools_meta_description(),
      items: tools.map((item) => {
        // Items with their own website are listed with that address.
        const standaloneSite = getStandaloneSiteRedirect(item.uniqueID);
        return {
          name: textOf(item.displayName, locale),
          description: textOf(item.description, locale),
          url: standaloneSite?.href ?? marketplaceItemUrl(item, locale),
        };
      }),
    });
  },
  component: ToolsPage,
});

function ToolsPage() {
  const facts = getToolFacts();
  return (
    <div>
      <PageHeader title={m.tools_heading()}>
        <p className="mt-5 max-w-[520px] text-[18px] leading-[1.6] text-pretty text-ink-muted">
          {m.tools_lead()}
        </p>
        <Link
          to="/docs/$slug"
          params={{ slug: "write-tool" }}
          className={`mt-7 ${button.ink}`}
        >
          {m.tools_build_your_own_cta()}
          <Arrow />
        </Link>
      </PageHeader>
      <div aria-hidden="true" className="hatch" />
      <div className={`page my-12 md:my-16 ${categoryGridClass}`}>
        {tools.map((item) => {
          const fact = facts[item.id];
          return (
            <CategoryCard key={item.id} item={item}>
              {fact && (
                <p className="mt-3 text-[14px] leading-[1.6] wrap-anywhere text-ink-muted">
                  <span className="font-medium text-ink">
                    {m.tools_for_audience({ audience: fact.audience })}
                  </span>{" "}
                  {fact.use}
                </p>
              )}
            </CategoryCard>
          );
        })}
        <BuildYourOwnCard
          guide="write-tool"
          title={m.tools_build_card_title()}
          subtitle={m.tools_build_card_subtitle()}
        />
      </div>
    </div>
  );
}
