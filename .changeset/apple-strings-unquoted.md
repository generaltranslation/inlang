---
"@inlang/plugin-apple-strings": patch
---

Files with unquoted strings, such as `NSCameraUsageDescription = "…";` in `InfoPlist.strings`, and with escaped punctuation, such as `\'`, can be imported. They used to fail the import of the whole project with "Expected quoted Apple .strings value" or "Unsupported Apple .strings escape". Both are read like Foundation reads them, and entries that don't change keep their text.
