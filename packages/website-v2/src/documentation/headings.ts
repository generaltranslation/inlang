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

/**
 * Picks the heading to highlight: the last one that has scrolled up to where
 * section links land. `top` is the distance from the top of the viewport and
 * `landing` is the heading's scroll margin.
 */
export function findActiveHeading(
  headings: { id: string; top: number; landing: number }[],
  { atPageEnd, hash }: { atPageEnd: boolean; hash: string },
): string | undefined {
  // Allow for fractional scroll positions.
  const reached = headings.filter(({ top, landing }) => top <= landing + 2);
  const current = reached.at(-1) ?? headings[0];
  if (!atPageEnd) return current?.id;
  // The last sections can't scroll all the way up, so use the linked one.
  const below = headings.slice(reached.length);
  return (below.find(({ id }) => id === hash) ?? current)?.id;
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

/** Text is escaped, so every `<` starts a tag. Unclosed ones lose their `<`. */
function stripHtml(value: string) {
  const [text, ...tags] = value.split("<");
  return text + tags.map((tag) => tag.slice(tag.indexOf(">") + 1)).join("");
}

const namedEntities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  nbsp: " ",
};

/** Decodes in one pass, so `&amp;lt;` becomes `&lt;` and not `<`. */
function decodeHtmlEntities(value: string) {
  return value.replace(
    /&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|nbsp));/gi,
    (_match, decimal, hex, name) =>
      name
        ? namedEntities[name.toLowerCase()]
        : String.fromCodePoint(
            decimal ? Number(decimal) : Number.parseInt(hex, 16),
          ),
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
