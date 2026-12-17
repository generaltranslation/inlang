---
"@inlang/cli": patch
---

`inlang machine translate` treats an unconfirmed blank translation as a placeholder even when its selectors differ from a plural source. Once filled by hand, it is translated again when the source changes. Confirmed blank translations retain their lock history, including a blank saved before a failed project reload.
