---
"@inlang/sdk": minor
---

`saveProjectToDirectory` writes only files whose content changes. Files that stay the same, including `settings.json`, `README.md`, `.gitignore`, `.meta.json`, `descriptions.json` and translation files written by legacy `saveMessages` plugins, are not touched, so file watchers don't fire and their mtime stays.

A save also no longer overwrites the translation file of a locale whose messages it doesn't change, if that file changed on disk after the project loaded or last saved. For example, `inlang machine translate` adding `de` translations keeps an edit made to `messages/en.json` meanwhile, also one made while the save was running (which before failed with "changed while its resource plugin was exporting"). Files of locales whose messages did change are exported as before.
