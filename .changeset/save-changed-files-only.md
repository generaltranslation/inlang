---
"@inlang/sdk": patch
---

`saveProjectToDirectory` writes only files whose content changes, and keeps an edit made to a translation file on disk after the project loaded it, such as `messages/en.json` during `inlang machine translate`, unless the save changes that file's messages.
