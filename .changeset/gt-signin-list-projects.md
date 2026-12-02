---
"@inlang/cli": patch
---

Outside a terminal, as for coding agents, `inlang machine translate` signed in to a General Translation account with projects now lists them (name, organization, ID) and says to ask the user which one to use, then run again with `GT_PROJECT_ID=<ID>` in the shell, without signing in again. For a new project, it points to the dashboard. An account with no projects and several organizations lists the organizations and says to ask the user to create a project in one of them on the dashboard and share its ID, in one step.
