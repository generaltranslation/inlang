---
"@inlang/cli": patch
---

The CLI sends its requests through the proxy in `HTTPS_PROXY` or `HTTP_PROXY`, except to hosts in `NO_PROXY`, as curl, npm and git do (Node.js 24.14 or later; earlier, Node does so with `NODE_USE_ENV_PROXY=1`). Coding agents' sandboxes, such as Claude Code's, Cursor's and Gemini CLI's proxied profiles, allow network access only through such a proxy, so General Translation, other providers and plugin downloads used to fail there without the sandbox asking to allow them. A General Translation request that the proxy refuses now says so and names the host to allow, instead of blaming the API key's characters. Under a coding agent on an older Node.js, the CLI says how to use the proxy.
