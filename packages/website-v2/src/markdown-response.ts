// Wildcards alone never opt a client into Markdown. A more specific media
// range overrides a wildcard, and a tie between explicit types favors HTML.
export function prefersMarkdown(accept: string | null) {
  if (!accept || !/text\/markdown/i.test(accept)) return false;
  const weights = new Map<string, number>();
  for (const range of accept.toLowerCase().split(",")) {
    const [type, ...params] = range.split(";").map((part) => part.trim());
    if (!type) continue;
    const q = params.find((part) => /^q\s*=/.test(part));
    const weight = q ? Number(q.slice(q.indexOf("=") + 1)) : 1;
    weights.set(type, weight >= 0 && weight <= 1 ? weight : 0);
  }
  const markdown = weights.get("text/markdown") ?? 0;
  const html = weights.get("text/html");
  if (html !== undefined) return markdown > html;
  return (
    markdown > 0 &&
    markdown >= (weights.get("text/*") ?? weights.get("*/*") ?? 0)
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
