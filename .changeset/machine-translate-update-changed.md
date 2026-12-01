---
"@inlang/cli": minor
---

`inlang machine translate` translates messages again whose source changed since they were translated. Translations edited by hand since are kept and listed once. The command records what each translation was made from in `project.translations.lock.json` next to `project.inlang`; commit it. The first run records the existing translations as they are. `--no-update-changed` only adds missing translations, as before.
