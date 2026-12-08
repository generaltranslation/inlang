---
"@inlang/cli": patch
---

`inlang machine translate` sends General Translation the code around each message's usages, so translations fit where the messages are used. It reads the metadata files `@generaltranslation/paraglide-js` writes next to the base locale's message files, such as `messages/en.metadata.json`, and writes them again first when the project's `package.json`, or its workspace root's, lists that package. Projects without them are translated as before.
