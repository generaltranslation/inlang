[![NPM Downloads](https://img.shields.io/npm/dw/%40inlang%2Fsdk?logo=npm&logoColor=red&label=npm%20downloads)](https://www.npmjs.com/package/@inlang/sdk)
[![GitHub Issues](https://img.shields.io/github/issues-closed/generaltranslation/inlang?logo=github&color=purple)](https://github.com/generaltranslation/inlang/issues)
[![Contributors](https://img.shields.io/github/contributors/generaltranslation/inlang?logo=github)](https://github.com/generaltranslation/inlang/graphs/contributors)
[![Discord](https://img.shields.io/discord/897438559458430986?logo=discord&logoColor=white&label=discord)](https://discord.gg/gdMPPWy57R)

<h1 align="center"><img src="https://github.com/generaltranslation/inlang/blob/main/assets/logo_rounded.png?raw=true" alt="inlang icon" height="32" align="absmiddle">&nbsp;inlang</h1>

<h3 align="center">The Git-based translation management system.</h3>

<p align="center">
  <a href="https://inlang.com/c/tools">Tools</a> ·
  <a href="https://inlang.com/c/plugins">Plugins</a> ·
  <a href="https://inlang.com/docs">Docs</a> ·
  <a href="https://discord.gg/gdMPPWy57R">Discord</a>
</p>

<p align="center">
  <sub>Used by teams at</sub><br/><br/>
  <a href="https://www.starbucks.com/"><img src="https://github.com/generaltranslation/inlang/blob/main/assets/used-by/starbucks.svg?raw=true" alt="Starbucks" height="24"></a>&nbsp;&nbsp;
  <a href="https://www.kraftheinz.com/"><img src="https://github.com/generaltranslation/inlang/blob/main/assets/used-by/kraft-heinz.png?raw=true" alt="Kraft Heinz" height="18"></a>&nbsp;&nbsp;
  <a href="https://www.bose.com/"><img src="https://github.com/generaltranslation/inlang/blob/main/assets/used-by/bose.svg?raw=true" alt="Bose" height="18"></a>&nbsp;&nbsp;
  <a href="https://www.disney.co.jp/"><img src="https://github.com/generaltranslation/inlang/blob/main/assets/used-by/disney.svg?raw=true" alt="Disney" height="18"></a>&nbsp;&nbsp;
  <a href="https://ethz.ch/de.html"><img src="https://github.com/generaltranslation/inlang/blob/main/assets/used-by/eth-zurich.svg?raw=true" alt="ETH Zurich" height="18"></a>&nbsp;&nbsp;
  <a href="https://brave.com/"><img src="https://github.com/generaltranslation/inlang/blob/main/assets/used-by/brave.svg?raw=true" alt="Brave" height="18"></a>&nbsp;&nbsp;
  <a href="https://www.michelin.com/"><img src="https://github.com/generaltranslation/inlang/blob/main/assets/used-by/michelin.svg?raw=true" alt="Michelin" height="18"></a>&nbsp;&nbsp;
  <a href="https://www.idealista.com/"><img src="https://github.com/generaltranslation/inlang/blob/main/assets/used-by/idealista.svg?raw=true" alt="idealista" height="18"></a>&nbsp;&nbsp;
  <a href="https://lovable.dev/"><img src="https://github.com/generaltranslation/inlang/blob/main/assets/used-by/lovable.svg?raw=true" alt="Lovable" height="18"></a>
</p>

---

inlang is an open-source translation management system that keeps your translations in Git. [General Translation](https://generaltranslation.com/) maintains inlang and [Paraglide JS](https://paraglidejs.com).

The inlang CLI can translate missing messages with General Translation and save them to your files. Translators can edit those files in [Fink](https://fink.inlang.com). You review changes in a pull request, and Paraglide JS compiles the messages into type-safe functions.

## AI agents handle your translations, with guardrails

```text
you ask  →  agent translates  →  inlang check  →  you review
```

1. You ask your coding agent: "Add German."
2. The agent adds `de` to `locales` in `project.inlang/settings.json` and writes `messages/de.json`.
3. The agent runs the check and fixes every finding:

   ```bash
   npx @inlang/cli check --project ./project.inlang
   ```

4. Add the same check to your CI workflow. Review the translations and check results in the pull request before you merge.

The CLI checks for missing or empty translations, missing variables and missing plural forms. With a plugin that reads your source code, it can also find unused messages (`--unused-messages --source ./src`). It exits with code 1 on findings. Use `--format json` for a machine-readable report.

If your shell or CI sets `INLANG_MACHINE_TRANSLATE_PROVIDER`, it overrides `--provider`. For General Translation, unset the variable or set it to `gt` before running the command.

To translate missing messages with General Translation, run `npx @inlang/cli machine translate --project ./project.inlang --provider gt`. See the [CLI documentation](https://inlang.com/m/2qj2w8pu/app-inlang-cli) for setup instructions.

## Translators edit in the browser

[Fink](https://fink.inlang.com) is a web editor for translators. They sign in with a free GitHub account and need no Git. Fink pushes changes to a branch, or to a fork without write access, and you review them in a pull request.

## Plugins for any translation format

Plugins import and export your translation files. Pick the plugin for your format, or write your own for a format that is missing.

- i18next
- next-intl
- ICU MessageFormat v1
- inlang message format (JSON, used by Paraglide JS)
- Android `strings.xml`
- Apple `.strings` and `.xcstrings`

See all [plugins](https://inlang.com/c/plugins). Each plugin page lists the settings key and `pathPattern` to add to `project.inlang/settings.json`.

## A tool for every localization need

The tools work on the same `project.inlang` folder in your repo.

| Tool                                                                                                                                                          | For                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| [Fink](https://fink.inlang.com)                                                                                                                               | Translators, web app   |
| [Sherlock](https://inlang.com/m/r7kp499g/app-inlang-ideExtension)                                                                                             | Developers, VS Code    |
| [Parrot](https://www.figma.com/community/plugin/1205803482754362456/parrot-localization-language-translation-no-lorem-ipsum-translator-i18n-l10n-html-global) | Designers, Figma       |
| [Paraglide JS](https://paraglidejs.com)                                                                                                                       | Your app, i18n library |
| [inlang CLI](https://inlang.com/m/2qj2w8pu/app-inlang-cli)                                                                                                    | CI and coding agents   |
| [SDK](https://www.npmjs.com/package/@inlang/sdk)                                                                                                              | Your own tools         |

```text
Fink · Sherlock · CLI · Paraglide · your own tool
                       │
                   inlang SDK
                       │
                .inlang project
                       │
                    plugins
                       │
          translation files in Git
```

An inlang project describes messages, variants, locales and settings. Plugins connect that model to the files your app uses. Tools use the [SDK](https://www.npmjs.com/package/@inlang/sdk) instead of each building its own parser and project model.

## Get started

- New JavaScript or TypeScript app: `npx @inlang/paraglide-js@latest init` ([Paraglide JS](https://paraglidejs.com))
- Existing i18next project: `npx i18next-cli init --inlang`
- Other formats and next-intl: see the [plugins](https://inlang.com/c/plugins) and the [CLI documentation](https://inlang.com/m/2qj2w8pu/app-inlang-cli)
- Build your own tool with the [SDK](https://www.npmjs.com/package/@inlang/sdk)

## Contributing

Found a problem or have an idea? [Open an issue](https://github.com/generaltranslation/inlang/issues). To contribute code, see the [contributing guide](https://github.com/generaltranslation/inlang/blob/main/CONTRIBUTING.md).
