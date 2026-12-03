---
"@inlang/cli": minor
---

`inlang machine translate --setup-ci` sets up General Translation in GitHub Actions. It signs in if needed, creates a key for CI that can only translate, and sets it and the project ID as the `GT_API_KEY` and `GT_PROJECT_ID` repository secrets with `gh`, or prints them once without it. It then offers to add `.github/workflows/translate.yml`, which translates on pushes to the default branch that change the base locale's messages and opens a pull request with the translations.
