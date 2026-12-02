---
"@inlang/cli": minor
---

`inlang machine translate` run by a coding agent (Claude Code, Cursor, Codex or Gemini CLI, detected from `CLAUDECODE`, `CURSOR_AGENT`, `CODEX_THREAD_ID` or `GEMINI_CLI`) without a translation provider or key no longer falls back to the community service. It fails, sends nothing, and prints the choices for the agent to put to the user: sign in to General Translation with `--no-browser`, or add `INLANG_MACHINE_TRANSLATE_PROVIDER=demosjarco` to `.env.local` to keep the community service. CI without an agent keeps using the community service as before.

When `--provider gt` has no key, the error now says to remove `--provider gt` from the command before setting `INLANG_MACHINE_TRANSLATE_PROVIDER=demosjarco` or a bring-your-own key, since the flag overrides both.
