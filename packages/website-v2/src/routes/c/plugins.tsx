import { createFileRoute, Link } from "@tanstack/react-router";
import { registry } from "@inlang/marketplace-registry";
import {
  buildCategoryHead,
  marketplaceItemUrl,
  textOf,
} from "../../marketplace/categorySeo";
import { pluginFacts } from "../../marketplace/categoryFacts";
import {
  BuildYourOwnCard,
  CategoryCard,
  categoryGridClass,
  type RegistryItem,
} from "../../marketplace/CategoryCard";
import { PageHeader } from "../../components/PageHeader";
import { Arrow, button } from "../../components/buttons";
import { m } from "../../paraglide/messages";
import { getLocale } from "../../paraglide/runtime";
import { DEFAULT_LOCALE, isSupportedLocale } from "../../i18n/config";

// Filter plugins from the registry
const plugins = registry
  .filter((item) => {
    const itemType = item.id.split(".")[0];
    return itemType === "plugin" && !item.deprecated;
  })
  .sort((a, b) => {
    const aName =
      typeof a.displayName === "object" ? a.displayName.en : a.displayName;
    const bName =
      typeof b.displayName === "object" ? b.displayName.en : b.displayName;
    return aName.localeCompare(bName);
  });

/** Code matchers belong to the Sherlock VS Code extension, not to a file format. */
const isCodeMatcher = (item: RegistryItem) =>
  item.id.endsWith("FunctionMatcher");
const formatPlugins = plugins.filter((item) => !isCodeMatcher(item));
const codeMatchers = plugins.filter(isCodeMatcher);

export const Route = createFileRoute("/c/plugins")({
  head: () => {
    const rawLocale = getLocale();
    const locale = isSupportedLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
    return buildCategoryHead({
      path: "/c/plugins",
      locale,
      title: m.plugins_meta_title(),
      description: m.plugins_meta_description(),
      items: plugins.map((item) => ({
        name: textOf(item.displayName, locale),
        description: textOf(item.description, locale),
        url: marketplaceItemUrl(item, locale),
      })),
    });
  },
  component: PluginsPage,
});

function PluginsPage() {
  return (
    <div>
      <PageHeader title={m.plugins_heading()}>
        <p className="mt-5 max-w-[520px] text-[18px] leading-[1.6] text-pretty text-ink-muted">
          {m.plugins_lead()}
        </p>
        <p className="mt-3 max-w-[520px] text-[15px] leading-[1.65] text-ink-muted">
          {m.plugins_setup_hint_prefix()} <code>modules</code>{" "}
          {m.plugins_setup_hint_mid()} <code>project.inlang/settings.json</code>
          . {m.plugins_setup_hint_suffix()}{" "}
          <code>npx @inlang/cli check --project ./project.inlang</code>.
        </p>
        <Link
          to="/docs/$slug"
          params={{ slug: "write-plugin" }}
          className={`mt-7 ${button.ink}`}
        >
          {m.plugins_build_your_own_cta()}
          <Arrow />
        </Link>
      </PageHeader>
      <div aria-hidden="true" className="hatch" />
      <div className={`page my-12 md:my-16 ${categoryGridClass}`}>
        {formatPlugins.map((item) => (
          <PluginCard key={item.id} item={item} />
        ))}
        <BuildYourOwnCard
          guide="write-plugin"
          title={m.plugins_build_card_title()}
          subtitle={m.plugins_build_card_subtitle()}
        />
      </div>
      {codeMatchers.length > 0 && (
        <>
          <div aria-hidden="true" className="hatch" />
          <div className="page pt-12 md:pt-16">
            <h2 className="text-[28px] leading-tight font-medium tracking-[-0.035em]">
              {m.plugins_code_matchers_heading()}
            </h2>
            <p className="mt-3 max-w-[620px] text-[16px] leading-[1.6] text-ink-muted">
              {m.plugins_code_matchers_lead()}
            </p>
          </div>
          <div className={`page mt-8 mb-12 md:mb-16 ${categoryGridClass}`}>
            {codeMatchers.map((item) => (
              <PluginCard key={item.id} item={item} heading="h3" />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function PluginCard({
  item,
  heading,
}: {
  item: RegistryItem;
  heading?: "h2" | "h3";
}) {
  const facts = pluginFacts[item.id];
  return (
    <CategoryCard item={item} heading={heading}>
      {facts && (
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13.5px] leading-[1.5] text-ink-faint">
          <dt>{m.plugins_fact_format()}</dt>
          <dd className="font-medium text-ink-secondary">{facts.format}</dd>
          <dt>{m.plugins_fact_key()}</dt>
          <dd className="font-mono text-[13px] break-all text-ink-secondary">
            {facts.settingsKey}
          </dd>
          <dt>{m.plugins_fact_path()}</dt>
          <dd className="font-mono text-[13px] break-all text-ink-secondary">
            {facts.pathPattern}
          </dd>
        </dl>
      )}
    </CategoryCard>
  );
}
