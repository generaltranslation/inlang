import {
  createStartHandler,
  defaultStreamHandler,
} from "@tanstack/react-start/server";
import { getParaglideBlogRedirectForPath } from "./blog/paraglideBlogRedirects";
import { logBotRequest } from "./botLog";
import { getStandaloneSiteRedirectForPath } from "./marketplace/legacyRedirects";
import { isPosthogProxyRequest, proxyPosthog } from "./posthogProxy";

const handler = createStartHandler(defaultStreamHandler);

export type Env = {
  ASSETS: { fetch(request: Request): Promise<Response> };
};

type ExecutionContext = { waitUntil(promise: Promise<unknown>): void };

export default {
  // `assets.run_worker_first` in wrangler.json sends pages to the worker before the
  // static assets, so bots that fetch prerendered pages are logged too.
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const response = await route(request, env);
    logBotRequest(request, response, ctx);
    return response;
  },
};

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  // telemetry of the inlang apps and the website's pageviews, forwarded to PostHog
  if (isPosthogProxyRequest(url)) {
    return proxyPosthog(request);
  }
  const redirect =
    getStandaloneSiteRedirectForPath(url.pathname) ??
    getParaglideBlogRedirectForPath(url.pathname);
  if (redirect) {
    const location = new URL(redirect.href);
    location.search = url.search;
    return Response.redirect(location.toString(), redirect.statusCode);
  }

  if (request.method === "GET" || request.method === "HEAD") {
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 404) return asset;
  }
  return handler(request);
}
