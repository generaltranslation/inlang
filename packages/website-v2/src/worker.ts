import {
  createStartHandler,
  defaultStreamHandler,
} from "@tanstack/react-start/server";
import { prefersMarkdown, withAccept } from "./markdown-response";
import { docsHomePath } from "./documentation/docsHome";
import { getParaglideBlogRedirectForPath } from "./blog/paraglideBlogRedirects";
import {
  getLegacyRedirect,
  getStandaloneSiteRedirectForPath,
} from "./marketplace/legacyRedirects";
import { isPosthogProxyRequest, proxyPosthog } from "./posthogProxy";
import { paraglideMiddleware } from "./paraglide/server";
import {
  DEFAULT_LOCALE,
  SITE_URL,
  extractLocaleFromPathname,
  isNonLocalizedPath,
  isSupportedLocale,
  pickLocaleFromAcceptLanguage,
  resolveLocaleVariantRedirect,
  withLocalePrefix,
  type SupportedLocale,
} from "./i18n/config";

const handler = createStartHandler(defaultStreamHandler);

/** General Translation's "Cloud" PostHog project, which also gets paraglidejs.com's events. */
const POSTHOG_KEY = "phc_rH1nuPeAuDviJYOBl36xX5g5o6j41VMK8xp12bChT2i";
const POSTHOG_CAPTURE_URL = "https://us.i.posthog.com/i/v0/e/";
/** The bot filter of the "AI bot access" PostHog dashboard. */
const BOT_USER_AGENT =
  /bot|crawl|spider|chatgpt-user|claude-user|perplexity-user|mistralai-user|meta-externalfetcher|meta-externalagent|gemini|oai-operator|google-extended|bytespider|claude-code|opencode|claude-web|anthropic-ai|cohere-ai/i;
/** Pages, robots.txt, llms.txt and sitemaps; not images. */
const LOGGED_PATH = /(\/|\/[^/.]+|\.(html|mdx?|txt|xml))$/i;

type Env = { ASSETS?: { fetch(request: Request): Promise<Response> } };
type ExecutionContext = { waitUntil(promise: Promise<unknown>): void };

function getCookieLocale(request: Request): SupportedLocale | null {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [rawName, ...rest] = part.trim().split("=");
    if (rawName === "PARAGLIDE_LOCALE") {
      try {
        const value = decodeURIComponent(rest.join("="));
        if (isSupportedLocale(value)) return value;
      } catch {
        continue;
      }
    }
  }
  return null;
}

export default {
  async fetch(
    request: Request,
    env?: Env,
    ctx?: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);
    // telemetry of the inlang apps, forwarded to PostHog
    if (isPosthogProxyRequest(url)) {
      return proxyPosthog(request);
    }
    const response = await route(request, url, env);
    if (
      ctx &&
      url.hostname === "inlang.com" &&
      BOT_USER_AGENT.test(request.headers.get("user-agent") ?? "") &&
      LOGGED_PATH.test(url.pathname)
    ) {
      ctx.waitUntil(
        logBotRequest(request, url, response).catch((error) =>
          console.error("Failed to log bot request", error),
        ),
      );
    }
    return response;
  },
};

async function route(request: Request, url: URL, env?: Env) {
  const read = request.method === "GET" || request.method === "HEAD";
  const { locale: pathLocale, pathWithoutLocale: unprefixedPath } =
    extractLocaleFromPathname(url.pathname);
  if (
    read &&
    env?.ASSETS &&
    /^\/(?:docs|blog)\/[\w-]+\.md$/.test(unprefixedPath)
  ) {
    // The short /docs/*.md and /blog/*.md URLs always select English, even with a locale cookie.
    const target = new URL(url);
    target.pathname = withLocalePrefix(
      unprefixedPath,
      pathLocale ?? DEFAULT_LOCALE,
    );
    return markdownAsset(env.ASSETS, target, request);
  }

  // Schema endpoints, static assets, and serverFn endpoints stay unprefixed.
  if (isNonLocalizedPath(url.pathname)) {
    if (env?.ASSETS && read) {
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404) return asset;
    }
    return handler(request);
  }

  // Standalone / legacy redirects work whether prefixed or unprefixed (single hop).
  const legacyUidMatch = unprefixedPath.match(/^\/m\/([^/]+)\/?$/);
  const redirect =
    (legacyUidMatch ? getLegacyRedirect(legacyUidMatch[1]) : undefined) ??
    getStandaloneSiteRedirectForPath(unprefixedPath) ??
    getParaglideBlogRedirectForPath(unprefixedPath);
  if (redirect) {
    const location = new URL(redirect.href);
    location.search = url.search;
    return Response.redirect(location.toString(), redirect.statusCode);
  }

  // Resolve both docs aliases together with any regional or cased prefix.
  const docsIndex = /^\/(?:docs|documentation)\/?$/;
  // Regional / cased locale prefixes (e.g. /zh-CN/blog -> /zh/blog).
  const variantRedirect = resolveLocaleVariantRedirect(url.pathname);
  if (variantRedirect) {
    const target = new URL(url.toString());
    const { locale, pathWithoutLocale } = extractLocaleFromPathname(variantRedirect.target);
    target.pathname = read && locale && docsIndex.test(pathWithoutLocale)
      ? withLocalePrefix(docsHomePath, locale)
      : variantRedirect.target;
    return Response.redirect(target.toString(), variantRedirect.status);
  }

  // Always-prefixed URLs: redirect unprefixed page requests to /:locale/...
  // Old lint-rule links now point to the CLI guide for translation checks.
  const retiredRules = /^\/c\/lint-rules\/?$/.test(unprefixedPath);
  const isDocsIndex = docsIndex.test(unprefixedPath);
  if (read && (!pathLocale || isDocsIndex || retiredRules)) {
    const preferredLocale =
      pathLocale ??
      getCookieLocale(request) ??
      pickLocaleFromAcceptLanguage(request.headers.get("accept-language")) ??
      DEFAULT_LOCALE;
    const target = new URL(url.toString());
    target.pathname = withLocalePrefix(
      retiredRules ? "/blog/inlang-check" : isDocsIndex ? docsHomePath : url.pathname,
      preferredLocale,
    );
    return new Response(null, {
      status: 307,
      headers: {
        location: target.toString(),
        "cache-control": "private, no-store",
        vary: "Accept-Language, Cookie",
      },
    });
  }

  // `run_worker_first` in wrangler.json sends pages here before the static assets.
  if (env?.ASSETS && read) {
    const hasMarkdown = /^\/(?:docs|blog)\/[\w-]+$/.test(unprefixedPath);
    if (hasMarkdown && prefersMarkdown(request.headers.get("accept"))) {
      const target = new URL(url);
      target.pathname += ".md";
      const mirror = await markdownAsset(env.ASSETS, target, request);
      if (mirror.ok || mirror.status === 304) {
        return withAccept(mirror, target.pathname);
      }
    }
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 404) return hasMarkdown ? withAccept(asset) : asset;
  }

  // TanStack Router owns URL rewriting via router.rewrite, so keep the original request URL.
  return paraglideMiddleware(request, () => handler(request));
}

/** Links to the HTML page. A static `_headers` file is limited to 100 rules, too few for every page and language. */
async function markdownAsset(
  assets: NonNullable<Env["ASSETS"]>,
  url: URL,
  request: Request,
) {
  const response = await assets.fetch(new Request(url, request));
  if (!response.ok && response.status !== 304) return response;
  const headers = new Headers(response.headers);
  headers.set(
    "Link",
    `<${SITE_URL}${url.pathname.slice(0, -3)}>; rel="canonical"`,
  );
  return new Response(response.body, { status: response.status, headers });
}

async function logBotRequest(request: Request, url: URL, served: Response) {
  const accept = request.headers.get("accept");
  const contentType = served.headers.get("content-type");
  // The Worker sets Content-Location when it selects a Markdown asset.
  // Check the actual media type and request too, including revalidation.
  const negotiated =
    (served.ok || served.status === 304) &&
    served.headers.get("content-location")?.endsWith(".md") &&
    contentType?.split(";", 1)[0]?.trim().toLowerCase() === "text/markdown" &&
    accept?.split(",").some((range) => {
      const [type, ...params] = range.toLowerCase().split(";");
      if (type?.trim() !== "text/markdown") return false;
      const q = params.find((part) => /^\s*q\s*=/.test(part));
      if (!q) return true;
      const weight = Number(q.slice(q.indexOf("=") + 1));
      return weight > 0 && weight <= 1;
    });
  const response = await fetch(POSTHOG_CAPTURE_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      api_key: POSTHOG_KEY,
      event: "$http_log",
      distinct_id: crypto.randomUUID(),
      properties: {
        $host: url.host,
        $pathname: url.pathname,
        $raw_user_agent: request.headers.get("user-agent"),
        method: request.method,
        status_code: served.status,
        accept: accept?.slice(0, 1024) ?? null,
        response_content_type: contentType,
        markdown_reason: /\.mdx?$/i.test(url.pathname)
          ? "explicit_url"
          : negotiated
            ? "accept_header"
            : "none",
        tracking_source: "cloudflare_inlang_worker",
        is_tracking_test: false,
        $process_person_profile: false,
      },
    }),
  });
  if (!response.ok) {
    throw new Error(`PostHog responded with ${response.status}`);
  }
}
