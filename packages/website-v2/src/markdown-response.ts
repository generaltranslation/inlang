// Wildcards alone never opt a client into Markdown. A more specific media
// range overrides a wildcard, and a tie between explicit types favors HTML.
export function prefersMarkdown(accept: string | null) {
  if (!accept || !/text\/markdown/i.test(accept)) return false;
  // Both representations use UTF-8. A matching charset parameter is
  // more specific than the bare media type, regardless of header order.
  const weights = new Map<string, number>();
  const utf8 = new Map<string, number>();
  for (const range of accept.toLowerCase().split(",")) {
    const [type, ...params] = range.split(";").map((part) => part.trim());
    if (!type) continue;
    const q = params.find((part) => /^q\s*=/.test(part));
    const mediaParams = params.filter((part) => part && part !== q);
    if (mediaParams.some((part) => !/^charset\s*=\s*(?:utf-8|"utf-8")$/.test(part))) {
      continue;
    }
    const weight = q ? Number(q.slice(q.indexOf("=") + 1)) : 1;
    const target = mediaParams.length ? utf8 : weights;
    const quality = weight >= 0 && weight <= 1 ? weight : 0;
    // At equal specificity, honor an explicit exclusion in either order.
    target.set(type, Math.min(target.get(type) ?? 1, quality));
  }
  const qualityFor = (type: string) => utf8.get(type) ?? weights.get(type);
  const markdown = qualityFor("text/markdown") ?? 0;
  const html = qualityFor("text/html");
  if (html !== undefined) return markdown > html;
  return (
    markdown > 0 &&
    markdown >= (qualityFor("text/*") ?? qualityFor("*/*") ?? 0)
  );
}

export function withAccept(response: Response, markdownPath?: string) {
  const headers = new Headers(response.headers);
  headers.append("Vary", "Accept");
  if (markdownPath) {
    headers.set("Content-Location", markdownPath);
    // Don't let an intermediary that ignores Vary serve Markdown to a browser.
    headers.set("Cache-Control", "private, no-store");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
