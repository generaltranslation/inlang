---
"@inlang/cli": minor
---

`inlang machine translate` takes `--provider <name>`, with the same values as `INLANG_MACHINE_TRANSLATE_PROVIDER` (`gt`, `google`, `deepl`, `openai` or `demosjarco`), so a project can commit its provider in a `package.json` script, such as `inlang machine translate --provider gt --project ./project.inlang`, on every platform. `INLANG_MACHINE_TRANSLATE_PROVIDER` in the shell overrides it for one machine, and it overrides the setting in `.env.local` and `.env`. `--provider gt` counts as the project choosing General Translation: without a key, a run in CI fails and explains how to set `GT_API_KEY` and `GT_PROJECT_ID` instead of using the community service, and a run in a terminal signs in without asking which provider to use. An unsupported value fails every run.
