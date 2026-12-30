import { SITE_URL, type SupportedLocale } from "../i18n/config";

/**
 * The Markdown served at `/<locale><path>.md`, for docs pages and blog posts.
 * The copy button uses it too, so keep it free of Node APIs.
 */
export function pageMarkdown(
  raw: string,
  /** The page's path without a locale, such as `/docs/settings`. */
  path: string,
  locale: SupportedLocale,
  { title, date }: { title?: string; date?: string } = {},
) {
  // Only rewrite links in prose. Keep examples and their URLs verbatim.
  let fence = "";
  let hasH1 = false;
  const body = raw
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "")
    .trim()
    .split("\n")
    .map((line) => {
      const marker = line.match(/^\s*(`{3,}|~{3,})/)?.[1];
      if (marker) {
        if (!fence) fence = marker;
        else if (marker.startsWith(fence)) fence = "";
        return line;
      }
      if (fence) return line;
      if (line.startsWith("# ")) hasH1 = true;
      return line
        .replace(/(\]\()\.\//g, `$1${SITE_URL}${path}/`)
        .replace(
          /(\]\()(?:https:\/\/inlang\.com)?\/(docs|c|m|blog)\/(?![^)\s]*\.(?:png|svg|jpe?g|gif|webp)\b)/g,
          `$1${SITE_URL}/${locale}/$2/`,
        );
    })
    .join("\n");
  return [
    `Source: ${SITE_URL}/${locale}${path}${date ? `\nPublished: ${date}` : ""}`,
    ...(title && !hasH1 ? [`# ${title}`] : []),
    `${body}\n`,
  ].join("\n\n");
}
