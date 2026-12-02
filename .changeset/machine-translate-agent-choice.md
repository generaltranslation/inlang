---
"@inlang/cli": minor
---

`inlang machine translate` run by a coding agent (Claude Code, Cursor, Codex or Gemini CLI, detected from `CLAUDECODE`, `CURSOR_AGENT`, `CODEX_THREAD_ID` or `GEMINI_CLI`) without a translation provider or key no longer falls back to the community service. It fails, sends nothing, and prints the choices for the agent to put to the user: General Translation, by running again with `--provider gt --no-browser`; the community service, by adding `INLANG_MACHINE_TRANSLATE_PROVIDER=demosjarco` to `.env.local`; or a bring-your-own key. This holds in a terminal too, where the agent can't answer the menu, and with `--no-browser`, which no longer signs in before the user has chosen. Once the project chose General Translation, an agent's sign-in also never asks which project or organization to use, even in a terminal; it fails with the steps instead of waiting for an answer. CI without an agent keeps using the community service as before.

When `--provider gt` has no key, the error now says to remove `--provider gt` from the command before setting `INLANG_MACHINE_TRANSLATE_PROVIDER=demosjarco` or a bring-your-own key, since the flag overrides both.

A community-service choice saved in `.env` or `.env.local` no longer prints "You chose this service in .env or .env.local…" on every run; the run only names the service.
