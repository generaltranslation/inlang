import {
  createStartHandler,
  defaultStreamHandler,
} from "@tanstack/react-start/server";
import { getParaglideBlogRedirectForPath } from "./blog/paraglideBlogRedirects";
import { getStandaloneSiteRedirectForPath } from "./marketplace/legacyRedirects";
import { isPosthogProxyRequest, proxyPosthog } from "./posthogProxy";

const handler = createStartHandler(defaultStreamHandler);

/** General Translation's "Cloud" PostHog project, which also gets paraglidejs.com's events. */
const POSTHOG_KEY = "phc_rH1nuPeAuDviJYOBl36xX5g5o6j41VMK8xp12bChT2i";
const POSTHOG_CAPTURE_URL = "https://us.i.posthog.com/i/v0/e/";
/** The bot filter of the "AI bot access" PostHog dashboard. */
const BOT_USER_AGENT =
  /bot|crawl|spider|chatgpt-user|claude-user|perplexity-user|mistralai-user|meta-externalfetcher|meta-externalagent|gemini|oai-operator|google-extended|bytespider/i;
/** Pages, robots.txt, llms.txt and sitemaps; not images. */
const LOGGED_PATH = /(\/|\/[^/.]+|\.(html|md|txt|xml))$/;

type Env = { ASSETS: { fetch(request: Request): Promise<Response> } };
type ExecutionContext = { waitUntil(promise: Promise<unknown>): void };

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);
    // telemetry of the inlang apps, forwarded to PostHog
    if (isPosthogProxyRequest(url)) {
      return proxyPosthog(request);
    }
    const response = await route(request, url, env);
    if (
      url.hostname === "inlang.com" &&
      BOT_USER_AGENT.test(request.headers.get("user-agent") ?? "") &&
      LOGGED_PATH.test(url.pathname)
    ) {
      ctx.waitUntil(
        logBotRequest(request, url, response.status).catch((error) =>
          console.error("Failed to log bot request", error),
        ),
      );
    }
    return response;
  },
};

async function route(request: Request, url: URL, env: Env) {
  const redirect =
    getStandaloneSiteRedirectForPath(url.pathname) ??
    getParaglideBlogRedirectForPath(url.pathname);
  if (redirect) {
    const location = new URL(redirect.href);
    location.search = url.search;
    return Response.redirect(location.toString(), redirect.statusCode);
  }
  // `run_worker_first` in wrangler.json sends pages here before the static assets
  if (request.method === "GET" || request.method === "HEAD") {
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 404) return asset;
  }
  return handler(request);
}

async function logBotRequest(request: Request, url: URL, status: number) {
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
        status_code: status,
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
