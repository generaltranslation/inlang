import http from "node:http";
import { isCodingAgent } from "./isCodingAgent.js";
import { log } from "./log.js";

// The CLI also supports Node releases without the runtime setter.
const { setGlobalProxyFromEnv } = http as {
  setGlobalProxyFromEnv?: (env: NodeJS.ProcessEnv) => () => void;
};

export function useProxyFromEnv(env: NodeJS.ProcessEnv = process.env) {
  const name = ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy"].find(
    (name) => env[name]?.trim(),
  );
  if (!name) return;

  // Check whether Node actually enabled proxying at startup. Older versions
  // silently ignore NODE_USE_ENV_PROXY, even when it is set to 1.
  const agent = http.globalAgent as http.Agent & {
    options?: { proxyEnv?: NodeJS.ProcessEnv };
  };
  if (
    !setGlobalProxyFromEnv &&
    !agent.options?.proxyEnv &&
    isCodingAgent(env)
  ) {
    const flag = process.allowedNodeEnvironmentFlags.has("--use-env-proxy")
      ? " or start this command with NODE_USE_ENV_PROXY=1"
      : "";
    log.warn(
      `${name} is set but Node.js ${process.version} may connect directly. Use Node.js 24 LTS (24.14 or newer)${flag}.`,
    );
  }
  return setGlobalProxyFromEnv?.(env);
}
