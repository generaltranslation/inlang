// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HeroHeading } from "./Hero";

describe("Homepage headline", () => {
  afterEach(cleanup);

  it.each([
    ["Build multilingual apps with Paraglide JS", "Paraglide JS"],
    ["Paraglide JSで多言語アプリを作る", "Paraglide JS"],
    ["Crea aplicaciones multilingües", undefined],
  ] as const)("preserves the translated heading %s", (text, highlighted) => {
    const { container } = render(<HeroHeading text={text} />);
    const title = container.querySelector("h1");
    expect(title?.textContent).toBe(text);
    expect(title?.querySelector("span")?.textContent).toBe(highlighted);
  });
});
