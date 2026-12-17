import {
  createStartHandler,
  defaultStreamHandler,
} from "@tanstack/react-start/server";
import { getParaglideBlogRedirectForPath } from "./blog/paraglideBlogRedirects";
import {
  getLegacyRedirect,
  getStandaloneSiteRedirectForPath,
} from "./marketplace/legacyRedirects";
import { isPosthogProxyRequest, proxyPosthog } from "./posthogProxy";
import { paraglideMiddleware } from "./paraglide/server";
import {
  DEFAULT_LOCALE,
  extractLocaleFromPathname,
  isNonLocalizedPath,
  isSupportedLocale,
  pickLocaleFromAcceptLanguage,
  resolveLocaleVariantRedirect,
  stripLocalePrefix,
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
  // Schema endpoints, static assets, and serverFn endpoints stay unprefixed.
  if (isNonLocalizedPath(url.pathname)) {
    if (env?.ASSETS && (request.method === "GET" || request.method === "HEAD")) {
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404) return asset;
    }
    return handler(request);
  }

  // Standalone / legacy redirects work whether prefixed or unprefixed (single hop).
  const unprefixedPath = stripLocalePrefix(url.pathname);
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

  // Regional / cased locale prefixes (e.g. /zh-CN/docs -> /zh/docs).
  const variantRedirect = resolveLocaleVariantRedirect(url.pathname);
  if (variantRedirect) {
    const target = new URL(url.toString());
    target.pathname = variantRedirect.target;
    return Response.redirect(target.toString(), variantRedirect.status);
  }

  // Always-prefixed URLs: redirect unprefixed page requests to /:locale/...
  const { locale: pathLocale } = extractLocaleFromPathname(url.pathname);
  if (!pathLocale && (request.method === "GET" || request.method === "HEAD")) {
    const preferredLocale =
      getCookieLocale(request) ??
      pickLocaleFromAcceptLanguage(request.headers.get("accept-language")) ??
      DEFAULT_LOCALE;
    const target = new URL(url.toString());
    target.pathname = withLocalePrefix(url.pathname, preferredLocale);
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
  if (env?.ASSETS && (request.method === "GET" || request.method === "HEAD")) {
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 404) return asset;
  }

  // TanStack Router owns URL rewriting via router.rewrite, so keep the original request URL.
  return paraglideMiddleware(request, () => handler(request));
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
