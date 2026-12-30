/**
 * Repositories that moved from the opral GitHub organization to
 * generaltranslation. Keep in sync with
 * packages/marketplace-registry/buildRegistry.js, which rewrites the
 * manifests; this rewrites the Markdown pages they link to.
 */
const movedRepositories: Record<string, string> = {
  "inlang-paraglide-js": "paraglide-js",
  "paraglide-js": "paraglide-js",
  "inlang-fink": "inlang-fink",
  "ninja-i18n-action": "ninja-i18n-action",
  "parrot-figma": "parrot-figma",
  "inlang-cli": "inlang-cli",
  sherlock: "sherlock",
  monorepo: "inlang",
  inlang: "inlang",
};

const movedRepositoryPattern = new RegExp(
  `(?<![@\\w.-])opral/(${Object.keys(movedRepositories)
    .sort((a, b) => b.length - a.length)
    .join("|")})(?![\\w-])`,
  "g",
);

/**
 * Points links to moved opral repositories at their generaltranslation names,
 * for example `opral/inlang-paraglide-js` becomes
 * `generaltranslation/paraglide-js`. Other opral repositories, such as
 * `opral/lix` or the `@opral/markdown-wc` package, are left as they are.
 */
export function rewriteMovedRepositoryLinks(text: string): string {
  return text
    .replace(
      movedRepositoryPattern,
      (_match, repo: string) => `generaltranslation/${movedRepositories[repo]}`,
    )
    // Sherlock links to the former standalone SDK repository.
    .replaceAll(
      "(https://github.com/opral/inlang-sdk)",
      "(https://github.com/generaltranslation/inlang/tree/main/packages/sdk)",
    )
    // Only this issue moved from Lix to inlang. The CLI changelog loads from main.
    .replace(
      /https:\/\/github\.com\/opral\/lix\/issues\/239\b/g,
      "https://github.com/generaltranslation/inlang/issues/4472",
    )
    // The XCStrings README uses the legacy badge, which only exists on inlang-v1.
    .replaceAll(
      "https://cdn.jsdelivr.net/gh/generaltranslation/inlang@main/inlang/assets/md-badges/inlang.svg",
      "https://cdn.jsdelivr.net/gh/generaltranslation/inlang@inlang-v1/inlang/assets/md-badges/inlang.svg",
    );
}
