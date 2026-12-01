/**
 * Server-side logging of bot and AI-agent requests to PostHog.
 *
 * Most bots and AI agents don't run JavaScript, so posthog-js never sees them. The
 * worker sends a `$http_log` event for their document requests instead, with the
 * same properties as the Vercel log drains of generaltranslation.com. Categories
 * follow the "AI bot access — site-wide" dashboard in General Translation's
 * "Cloud" PostHog project.
 */
import { isPosthogProxyRequest } from "./posthogProxy";

/** Same project as the posthog-js pageviews in analytics.ts. */
const POSTHOG_KEY = "phc_rH1nuPeAuDviJYOBl36xX5g5o6j41VMK8xp12bChT2i";
const POSTHOG_CAPTURE_URL = "https://us.i.posthog.com/i/v0/e/";
const PRODUCTION_HOSTNAME = "inlang.com";
const TRACKING_SOURCE = "cloudflare_inlang_worker";

export type BotCategory =
  | "ai_assistant"
  | "ai_search"
  | "ai_training"
  | "ai_agent"
  | "search"
  | "other_bot";

/** First match wins, in this order. Names are matched case-sensitively, like the dashboard. */
const NAMED_BOTS: Array<[Exclude<BotCategory, "other_bot">, string[]]> = [
  // pages fetched while answering a person
  [
    "ai_assistant",
    [
      "ChatGPT-User",
      "Claude-User",
      "Perplexity-User",
      "MistralAI-User",
      "DuckAssistBot",
      "meta-externalfetcher",
    ],
  ],
  ["ai_search", ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot"]],
  [
    "ai_training",
    [
      "GPTBot",
      "ClaudeBot",
      "meta-externalagent",
      "Bytespider",
      "CCBot",
      "Amazonbot",
      "Google-Extended",
      "anthropic-ai",
    ],
  ],
  ["ai_agent", ["OAI-Operator", "Gemini"]],
  [
    "search",
    [
      "Googlebot",
      "bingbot",
      "Applebot",
      "DuckDuckBot",
      "YandexBot",
      "Baiduspider",
      "PetalBot",
    ],
  ],
];

const GENERIC_BOT = /bot|crawl|spider/i;

/** Classifies a self-reported user agent; browsers and unknown clients return undefined. */
export function classifyBot(
  userAgent: string | null,
): { category: BotCategory; name: string } | undefined {
  if (!userAgent) return undefined;
  for (const [category, names] of NAMED_BOTS) {
    const name = names.find((n) => userAgent.includes(n));
    if (name) return { category, name };
  }
  if (GENERIC_BOT.test(userAgent)) {
    return { category: "other_bot", name: "other" };
  }
  return undefined;
}

/** Documents plus robots.txt, llms*.txt, sitemaps and markdown; not images, scripts or the PostHog proxy. */
export function isLoggedPath(url: URL) {
  if (isPosthogProxyRequest(url)) return false;
  const lastSegment = url.pathname.split("/").pop() ?? "";
  const dot = lastSegment.lastIndexOf(".");
  if (dot === -1) return true;
  return ["html", "md", "txt", "xml"].includes(
    lastSegment.slice(dot + 1).toLowerCase(),
  );
}

export function siteSection(pathname: string) {
  if (/^\/blog(\/|$)/.test(pathname)) return "blog";
  if (/^\/(docs|documentation)(\/|$)/.test(pathname)) return "docs";
  if (pathname.startsWith("/m/") || pathname.startsWith("/c/")) {
    return "marketplace";
  }
  return "other";
}

/** The `$http_log` event for a bot's request, or undefined if the request isn't logged. */
export async function botLogEvent(request: Request, response: Response) {
  const url = new URL(request.url);
  if (url.hostname !== PRODUCTION_HOSTNAME) return undefined;
  if (request.method !== "GET" && request.method !== "HEAD") return undefined;
  if (!isLoggedPath(url)) return undefined;
  const userAgent = request.headers.get("user-agent");
  const bot = classifyBot(userAgent);
  if (!bot || !userAgent) return undefined;

  return {
    api_key: POSTHOG_KEY,
    event: "$http_log",
    // one id per user agent; no person profiles are created
    distinct_id: `http_log_${await hash(userAgent)}`,
    timestamp: new Date().toISOString(),
    properties: {
      $current_url: `${url.origin}${url.pathname}`,
      $host: url.host,
      $pathname: url.pathname,
      $raw_user_agent: userAgent,
      method: request.method,
      status_code: response.status,
      bot_name: bot.name,
      bot_category: bot.category,
      site_section: siteSection(url.pathname),
      environment: "production",
      request_id: request.headers.get("cf-ray") ?? undefined,
      tracking_source: TRACKING_SOURCE,
      is_tracking_test: false,
      $process_person_profile: false,
      // the event is sent from the worker, so its IP says nothing about the bot
      $geoip_disable: true,
    },
  };
}

type WaitUntil = { waitUntil(promise: Promise<unknown>): void };

/** Sends the bot's request to PostHog after the response, without delaying or failing it. */
export function logBotRequest(
  request: Request,
  response: Response,
  ctx: WaitUntil,
) {
  ctx.waitUntil(
    (async () => {
      const event = await botLogEvent(request, response);
      if (!event) return;
      const posthogResponse = await fetch(POSTHOG_CAPTURE_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(event),
      });
      if (!posthogResponse.ok) {
        throw new Error(`PostHog responded with ${posthogResponse.status}`);
      }
    })().catch((error) => console.error("Failed to log bot request", error)),
  );
}

async function hash(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return btoa(String.fromCharCode(...new Uint8Array(digest).slice(0, 16)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}
