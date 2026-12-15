---
"@inlang/cli": patch
---

General Translation sign-in for coding agents:

- Under a coding agent, a sign-in or translation that can't reach General Translation says that the agent's sandbox may block network access, and what the command sends where, including snippets of the code around the messages' usages, for the agent's approval prompt. In Codex's sandbox, which blocks it by default, it says to request escalated permissions and what the command sends where, instead of "Check the authorization server".
- The errors tell agents to run the `--no-browser` sign-in in the background and pass the sign-in link on as soon as it prints, or else to tell the user to run the command in their terminal.
- When General Translation denies a key for a configured project, the error names where the project ID is set (`gt.config.json`, the `.env` files or the shell) and says to run again with `--provider gt` after removing it, so the next run can't fall back to the community service.
