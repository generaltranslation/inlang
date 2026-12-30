export type DocsHeading = { id: string; text: string; level: number };

type HeadingId = { id: string; level: number };

/**
 * Gives every heading a unique id and lists the ones for the table of contents.
 * Pass the English headings of a translated page to keep its anchors the same
 * in every language.
 */
export function extractHeadingsAndInjectIds(
  html: string,
  preferredHeadings?: HeadingId[],
): {
  html: string;
  headings: DocsHeading[];
  allHeadings: HeadingId[];
} {
  const headings: DocsHeading[] = [];
  const allHeadings: HeadingId[] = [];
  const headingRegex = /<h([1-6])([^>]*)>(.*?)<\/h\1>/gis;
  const usedIds = new Set<string>();
  const preferredByLevel = new Map<number, string[]>();

  if (preferredHeadings) {
    for (const entry of preferredHeadings) {
      const queue = preferredByLevel.get(entry.level) ?? [];
      queue.push(entry.id);
      preferredByLevel.set(entry.level, queue);
    }
  }

  const updatedHtml = html.replace(
    headingRegex,
    (_match, level, attrs, inner) => {
      const numericLevel = Number(level);
      const text = decodeHtmlEntities(stripHtml(String(inner))).trim();
      if (!text) return _match;
      const preferredId = preferredByLevel.get(numericLevel)?.shift();
      const baseId = preferredId || slugifyHeading(text);
      const id = uniqueHeadingId(baseId, usedIds);
      allHeadings.push({ id, level: numericLevel });
      if (numericLevel <= 3) {
        headings.push({ id, text, level: numericLevel });
      }
      const cleanAttrs = String(attrs).replace(/\s+id=(["']).*?\1/i, "");
      const updatedInner = updateHeadingAnchorHref(String(inner), id);
      return `<h${level}${cleanAttrs} id="${id}">${updatedInner}</h${level}>`;
    },
  );
  return { html: updatedHtml, headings, allHeadings };
}

function updateHeadingAnchorHref(inner: string, id: string) {
  return inner.replace(
    /(<a\b[^>]*\shref=)(["'])#[^"']*\2/i,
    (_match, prefix, quote) => `${prefix}${quote}#${id}${quote}`,
  );
}

function uniqueHeadingId(baseId: string, usedIds: Set<string>) {
  let id = baseId || "section";
  let index = 2;
  while (usedIds.has(id)) {
    id = `${baseId}-${index}`;
    index += 1;
  }
  usedIds.add(id);
  return id;
}

function stripHtml(value: string) {
  return value.replace(/<[^>]*>/g, "");
}

function decodeHtmlEntities(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_match, value) =>
      String.fromCodePoint(Number(value)),
    )
    .replace(/&#x([0-9a-f]+);/gi, (_match, value) =>
      String.fromCodePoint(Number.parseInt(value, 16)),
    );
}

function slugifyHeading(value: string) {
  return value
    .toLowerCase()
    .replaceAll(" ", "-")
    .replaceAll("/", "")
    .replace("#", "")
    .replaceAll("(", "")
    .replaceAll(")", "")
    .replaceAll("?", "")
    .replaceAll(".", "")
    .replaceAll("@", "")
    .replaceAll("<", "")
    .replaceAll(">", "")
    .replaceAll("&", "")
    .replaceAll("+", "")
    .replaceAll(
      /([\uE000-\uF8FF]|\uD83C[\uDF00-\uDFFF]|\uD83D[\uDC00-\uDDFF])/g,
      "",
    )
    .replaceAll("✂", "")
    .replaceAll(":", "")
    .replaceAll("'", "");
}
