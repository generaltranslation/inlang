import { SITE_URL, type SupportedLocale } from "../i18n/config";

/** The Markdown served at `/<locale>/docs/<slug>.md`. Also used by the copy button, so keep it free of Node APIs. */
export function docsMarkdown(
  raw: string,
  slug: string,
  locale: SupportedLocale,
) {
  const source = `${SITE_URL}/${locale}/docs/${slug}`;
  // Only rewrite site links in prose. Keep examples and their URLs verbatim.
  let fence = "";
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
      return line.replace(
        /(\]\()(?:https:\/\/inlang\.com)?\/(docs|c|m|blog)\//g,
        `$1${SITE_URL}/${locale}/$2/`,
      );
    })
    .join("\n");
  return `Source: ${source}\n\n${body}\n`;
}
