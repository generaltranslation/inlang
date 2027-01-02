---
"@inlang/cli": patch
---

General Translation sign-in for coding agents:

- Under a coding agent, a sign-in or translation that can't reach General Translation now says that the agent's sandbox may block network access. For the agent's approval prompt, it also says what the command sends where, including snippets of the code around the messages' usages. In Codex's sandbox, which blocks it by default, it says to request escalated permissions and what the command sends where, instead of "Check the authorization server".
- The errors tell agents to run the `--no-browser` sign-in in the background and pass the sign-in link on as soon as it prints, or else to tell the user to run the command in their terminal.
- When General Translation denies a key for a configured project, the error now names where the project ID is set. That is `gt.config.json`, the `.env` files or the shell. It says to remove the ID and run again with `--provider gt`, so the next run can't fall back to the community service.
