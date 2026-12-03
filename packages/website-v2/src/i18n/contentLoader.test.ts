import { describe, expect, it } from "vitest";
import { localizeInternalHtmlLinks } from "./contentLoader";

describe("localizeInternalHtmlLinks", () => {
  it("prefixes internal site links with the active locale", () => {
    const html =
      '<p><a href="/docs/architecture">Arch</a> and <a href="/c/plugins#formats">Plugins</a></p>';
    expect(localizeInternalHtmlLinks(html, "zh")).toBe(
      '<p><a href="/zh/docs/architecture">Arch</a> and <a href="/zh/c/plugins#formats">Plugins</a></p>',
    );
  });

  it("leaves external, hash, schema, asset, and already-localized links unchanged", () => {
    const html = [
      '<a href="https://github.com/opral/inlang">GH</a>',
      '<a href="#section">Anchor</a>',
      '<a href="/schema/project-settings">Schema</a>',
      '<a href="/images/demo.png">Image</a>',
      '<a href="/zh/docs/intro">Already ZH</a>',
      '<a href="/en/docs/intro">Already EN</a>',
    ].join(" ");
    expect(localizeInternalHtmlLinks(html, "zh")).toBe(html);
  });
});
