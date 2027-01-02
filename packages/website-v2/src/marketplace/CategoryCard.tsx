import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { registry } from "@inlang/marketplace-registry";
import { getStandaloneSiteRedirect } from "./legacyRedirects";
import { textOf } from "./categorySeo";
import { m } from "../paraglide/messages";
import { getLocale } from "../paraglide/runtime";
import { DEFAULT_LOCALE, isSupportedLocale } from "../i18n/config";

export type RegistryItem = (typeof registry)[number];

export const categoryGridClass = "panel cells sm:grid-cols-2 lg:grid-cols-3";

/**
 * A tool or plugin in a category list. `children` holds its facts. Use `h3`
 * for `heading` when the list sits under its own section heading.
 */
export function CategoryCard({
  item,
  heading: Heading = "h2",
  children,
}: {
  item: RegistryItem;
  heading?: "h2" | "h3";
  children?: ReactNode;
}) {
  const rawLocale = getLocale();
  const locale = isSupportedLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const displayName = textOf(item.displayName, locale);
  const isExternal = item.keywords
    ?.map((keyword) => keyword.toLowerCase())
    .includes("external");
  // Items with their own website link there directly (inlang.com redirects).
  const standaloneSite = getStandaloneSiteRedirect(item.uniqueID);
  const className =
    "gutter group flex flex-col py-7 transition-colors hover:bg-panel-soft";

  const content = (
    <>
      <div className="flex items-center gap-3.5">
        {item.icon ? (
          <img
            src={item.icon}
            alt=""
            className="h-10 w-10 shrink-0 rounded-md object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-ink text-[17px] font-medium text-paper"
          >
            {displayName[0]}
          </span>
        )}
        <Heading className="text-[17px] leading-snug font-medium tracking-[-0.015em]">
          {displayName}
        </Heading>
        {(isExternal || standaloneSite) && (
          <span className="ml-auto rounded-md border border-line px-1.5 py-0.5 text-[12px] text-ink-muted">
            {m.tools_external_badge()}
          </span>
        )}
      </div>
      <p className="mt-4 line-clamp-2 text-[15px] leading-[1.55] text-ink-muted">
        {textOf(item.description, locale)}
      </p>
      {children}
      <div className="mt-auto flex items-center gap-2 pt-6 text-[14px] text-ink-faint">
        {item.publisherIcon ? (
          <img
            src={item.publisherIcon}
            alt=""
            className="h-5 w-5 rounded-full object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-5 w-5 items-center justify-center rounded-full bg-surface-strong text-[11px] font-medium text-ink-muted"
          >
            {String(item.publisherName)?.[0] || "?"}
          </span>
        )}
        {String(item.publisherName)}
      </div>
    </>
  );

  if (standaloneSite) {
    return (
      <a
        href={standaloneSite.href}
        target="_blank"
        rel="noreferrer"
        className={className}
      >
        {content}
      </a>
    );
  }

  return (
    <Link
      to="/m/$uid/$slug"
      params={{ uid: item.uniqueID, slug: item.id.replaceAll(".", "-") }}
      className={className}
    >
      {content}
    </Link>
  );
}

/** Last cell of a category list, stretched to fill its row. */
export function BuildYourOwnCard({
  guide,
  title,
  subtitle,
}: {
  guide: "write-tool" | "write-plugin";
  title: string;
  subtitle: string;
}) {
  return (
    <Link
      to="/docs/$slug"
      params={{ slug: guide }}
      className="gutter group flex min-h-[180px] flex-col justify-center bg-panel-soft py-7 transition-colors hover:bg-panel sm:max-lg:odd:col-span-2 lg:[&:nth-child(3n+1)]:col-span-3 lg:[&:nth-child(3n+2)]:col-span-2"
    >
      <span
        aria-hidden="true"
        className="flex h-10 w-10 items-center justify-center rounded-md border border-dashed border-panel-wire text-[22px] leading-none font-light text-brand"
      >
        +
      </span>
      <h2 className="mt-4 text-[17px] font-medium tracking-[-0.015em]">
        {title}
      </h2>
      <p className="mt-1 text-[15px] text-ink-muted">{subtitle}</p>
    </Link>
  );
}
