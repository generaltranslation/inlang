// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Faq, getFaqs } from "./Faq";

describe("Homepage FAQ", () => {
  afterEach(cleanup);

  it("keeps link text in the plain answers used by FAQ structured data", () => {
    const { container } = render(<Faq />);
    const answers = Array.from(
      container.querySelectorAll("dd"),
      (answer) => answer.textContent,
    );
    expect(answers).toEqual(getFaqs().map(({ a }) => a));
  });

  it("links the full check command and plugin catalog to their guides", () => {
    const { container } = render(<Faq />);
    const command = container.querySelector(
      'a[href="/en/m/2qj2w8pu/app-inlang-cli#check"]',
    );
    expect(command?.textContent).toBe(
      "npx @inlang/cli check --project ./project.inlang",
    );
    expect(
      container.querySelector('a[href="/en/c/plugins"]')?.textContent,
    ).toBe("inlang plugin");
  });
});
