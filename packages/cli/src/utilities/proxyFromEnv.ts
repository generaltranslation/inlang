import http from "node:http";
import { isCodingAgent } from "../commands/machine/providers/resolveProvider.js";
import { log } from "./log.js";

type Env = Record<string, string | undefined>;
type SetGlobalProxyFromEnv = (env: Env) => () => void;

/** The variables that name a proxy, as curl, npm and git read them. */
const PROXY_ENV = ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy"];

/**
 * Sends the CLI's requests, `fetch` included, through the proxy that
 * `HTTPS_PROXY` or `HTTP_PROXY` names, except to hosts in `NO_PROXY`, as curl,
 * npm and git do. Node ignores these variables unless asked.
 *
 * Coding agents' sandboxes, such as Claude Code's, Cursor's and Gemini CLI's
 * proxied profiles, allow network access only through such a proxy, which
 * keeps their allowlist and asks the user about new domains. A request that
 * ignores it connects directly, and the sandbox blocks it without asking.
 *
 * Node can do this at run time from 24.14 and 25.4. Before, it uses the proxy
 * only when started with `NODE_USE_ENV_PROXY=1` (from 22.21 and 24.5), which
 * a coding agent is told, as a person behind a proxy knows their setup.
 */
export function useProxyFromEnv(
  env: Env = process.env,
  /** Node's `http.setGlobalProxyFromEnv`; null where Node lacks it. */
  setGlobalProxyFromEnv: SetGlobalProxyFromEnv | null = (
    http as { setGlobalProxyFromEnv?: SetGlobalProxyFromEnv }
  ).setGlobalProxyFromEnv ?? null,
): "none" | "on" | "node" | "unsupported" {
  const proxyEnv = PROXY_ENV.find((name) => env[name]?.trim());
  if (!proxyEnv) return "none";
  if (setGlobalProxyFromEnv) {
    setGlobalProxyFromEnv(env);
    return "on";
  }
  // Node applies the variables itself.
  if (
    env.NODE_USE_ENV_PROXY?.trim() === "1" ||
    process.execArgv.includes("--use-env-proxy") ||
    env.NODE_OPTIONS?.includes("--use-env-proxy")
  ) {
    return "node";
  }
  if (isCodingAgent(env)) {
    log.warn(
      `${proxyEnv} is set, but Node.js ${process.version} doesn't send this command's requests through that proxy, so they connect directly. If your sandbox allows network access only through the proxy, run this command with Node.js 24.14 or later, or with NODE_USE_ENV_PROXY=1 on Node.js 22.21 or later.`,
    );
  }
  return "unsupported";
}
