---
"@inlang/cli": patch
---

`inlang machine translate` records in `project.translations.lock.json` the source of each translation it leaves missing, also when it stops for want of a translation provider or key. A translation added by hand there later, as coding agents do while a project has no key, is translated again once its source changes. Before, a run without a provider wrote no lock, and the next run took such a translation for one made from the changed source and kept it.
