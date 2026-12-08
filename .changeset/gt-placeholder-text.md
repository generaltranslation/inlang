---
"@inlang/cli": patch
---

`inlang machine translate` sends General Translation placeholders as `{name}` and markup as tags, without HTML escaping, as General Translation's own libraries do. General Translation now checks and corrects the placeholders of each translation, and translates `&` as text: German "Terms & Conditions" was "AGB & Konditionen" and is now "Nutzungsbedingungen".
