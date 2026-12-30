import { describe, expect, it } from "vitest";
import { localizeInternalHtmlLinks } from "./contentLoader";

describe("localizeInternalHtmlLinks", () => {
  it("prefixes internal root-relative and same-site absolute links with the active locale", () => {
    const html = [
      '<p><a href="/docs/architecture">Arch</a>',
      '<a href="/c/plugins#formats">Plugins</a>',
      '<a href="/m/reootnfj/plugin-inlang-messageFormat?tab=docs#usage">MF</a>',
      '<a href="https://inlang.com/c/plugins?q=json#top">Abs Plugins</a>',
      '<a href="https://inlang.com/">Abs Home</a></p>',
    ].join(" ");
    expect(localizeInternalHtmlLinks(html, "zh")).toBe(
      [
        '<p><a href="/zh/docs/architecture">Arch</a>',
        '<a href="/zh/c/plugins#formats">Plugins</a>',
        '<a href="/zh/m/reootnfj/plugin-inlang-messageFormat?tab=docs#usage">MF</a>',
        '<a href="https://inlang.com/zh/c/plugins?q=json#top">Abs Plugins</a>',
        '<a href="https://inlang.com/zh">Abs Home</a></p>',
      ].join(" "),
    );
  });

  it("leaves external, hash, schema, asset, and already-localized links unchanged", () => {
    const html = [
      '<a href="https://github.com/generaltranslation/inlang">GH</a>',
      '<a href="https://fink.inlang.com/editor">Fink</a>',
      '<a href="https://inlang.com/schema/project-settings">Abs Schema</a>',
      '<a href="https://inlang.com/zh/c/plugins">Abs Already ZH</a>',
      '<a href="https://inlang.com/en/c/plugins">Abs Already EN</a>',
      '<a href="//cdn.example.com/lib.js">Protocol relative</a>',
      '<a href="#section">Anchor</a>',
      '<a href="/schema/project-settings">Schema</a>',
      '<a href="/images/demo.png">Image</a>',
      '<a href="/zh/docs/intro">Already ZH</a>',
      '<a href="/en/docs/intro">Already EN</a>',
    ].join(" ");
    expect(localizeInternalHtmlLinks(html, "zh")).toBe(html);
  });
});
