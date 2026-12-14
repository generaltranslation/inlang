---
"@inlang/cli": patch
---

General Translation sign-in for coding agents and new accounts:

- Right after signing in, the CLI uses the account's only General Translation project instead of asking which one, as for a new account, whose onboarding creates one and whose free plan allows no other. A sign-in saved earlier, as for another repository, still asks.
- Under a coding agent, a sign-in or translation that can't reach General Translation says that the agent's sandbox may block network access, and what the command sends where, including snippets of the code around the messages' usages, for the agent's approval prompt. In Codex's sandbox, which blocks it by default, it says to request escalated permissions and what the command sends where, instead of "Check the authorization server".
- The errors tell agents to run the `--no-browser` sign-in in the background and pass the sign-in link on as soon as it prints, or else to tell the user to run the command in their terminal.
