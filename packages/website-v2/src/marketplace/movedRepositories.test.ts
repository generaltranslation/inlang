import { describe, expect, it } from "vitest";
import { rewriteMovedRepositoryLinks } from "./movedRepositories";

describe("rewriteMovedRepositoryLinks", () => {
  it("points moved repositories at their generaltranslation names", () => {
    expect(
      rewriteMovedRepositoryLinks(
        [
          "https://github.com/opral/inlang-paraglide-js/issues/498",
          "https://github.com/opral/paraglide-js",
          "https://raw.githubusercontent.com/opral/sherlock/refs/heads/main/README.md",
          "https://cdn.jsdelivr.net/gh/opral/inlang-fink/assets/icon.png",
          "https://cdn.jsdelivr.net/gh/opral/inlang@latest/packages/cli/assets/cli-banner.svg",
          "https://github.com/opral/monorepo/pull/3340",
          "opral/inlang#4521",
          "uses: opral/ninja-i18n-action@main",
        ].join("\n"),
      ),
    ).toBe(
      [
        "https://github.com/generaltranslation/paraglide-js/issues/498",
        "https://github.com/generaltranslation/paraglide-js",
        "https://raw.githubusercontent.com/generaltranslation/sherlock/refs/heads/main/README.md",
        "https://cdn.jsdelivr.net/gh/generaltranslation/inlang-fink/assets/icon.png",
        "https://cdn.jsdelivr.net/gh/generaltranslation/inlang@latest/packages/cli/assets/cli-banner.svg",
        "https://github.com/generaltranslation/inlang/pull/3340",
        "generaltranslation/inlang#4521",
        "uses: generaltranslation/ninja-i18n-action@main",
      ].join("\n"),
    );
  });

  it("loads the XCStrings badge from the branch that still hosts it", () => {
    expect(
      rewriteMovedRepositoryLinks(
        "https://cdn.jsdelivr.net/gh/opral/monorepo@main/inlang/assets/md-badges/inlang.svg",
      ),
    ).toBe(
      "https://cdn.jsdelivr.net/gh/generaltranslation/inlang@inlang-v1/inlang/assets/md-badges/inlang.svg",
    );
  });

  it("leaves repositories and packages that did not move", () => {
    const unchanged = [
      "https://github.com/opral/lix/issues/239",
      "https://github.com/opral/inlang1",
      "@opral/markdown-wc",
      "https://opral.substack.com/t/inlang",
    ].join("\n");
    expect(rewriteMovedRepositoryLinks(unchanged)).toBe(unchanged);
  });
});
