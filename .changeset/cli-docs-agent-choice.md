---
"@inlang/cli": patch
---

The README and BYOK docs describe what `inlang machine translate` does under a coding agent in a project that chose no provider: it stops and lists the choices to ask the user about, instead of using `--no-browser` to sign in or falling back to the community service. The README also says that a signed-in run without a project ID lists your projects, or your organizations, to pick from, and asks you to run it again with `GT_PROJECT_ID`.
