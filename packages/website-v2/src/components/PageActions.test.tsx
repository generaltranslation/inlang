// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PageActions } from "./PageActions";

const pageUrl = "https://inlang.com/fr/docs/settings";
const toggle = () =>
  screen.getByRole("button", { name: "More ways to use this page" });
const item = (name: RegExp) => screen.getByRole("menuitem", { name });

describe("PageActions", () => {
  const writeText = vi.fn<(text: string) => Promise<void>>();

  beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const renderActions = (markdownUrl?: string) =>
    render(
      <>
        <PageActions
          pageUrl={pageUrl}
          markdown="# Settings"
          markdownUrl={markdownUrl}
        />
        <button type="button">Outside</button>
      </>,
    );

  it("copies the page and confirms it", async () => {
    renderActions();
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Copy page" }));
    expect(writeText).toHaveBeenCalledWith("# Settings");
    expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
  });

  it("does not claim success when copying fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    writeText.mockRejectedValue(new Error("denied"));
    renderActions();
    fireEvent.click(screen.getByRole("button", { name: "Copy page" }));
    await waitFor(() => expect(log).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Copied" })).toBeNull();
  });

  it("links to the Markdown file and asks assistants to read it", () => {
    renderActions(`${pageUrl}.md`);
    fireEvent.click(toggle());
    const prompt = encodeURIComponent(
      `Read this documentation page and answer my questions about it: ${pageUrl}.md`,
    );
    const links: Array<[RegExp, string]> = [
      [/View as Markdown/, "/fr/docs/settings.md"],
      [/LLMs\.txt/, "/llms.txt"],
      [/Full documentation/, "/llms-full.txt"],
      [/Open in Claude/, `https://claude.ai/new?q=${prompt}`],
      [/Open in ChatGPT/, `https://chatgpt.com/?q=${prompt}`],
    ];
    for (const [name, href] of links) {
      expect(item(name).getAttribute("href")).toBe(href);
    }
  });

  it("points assistants at the page when it has no Markdown file", () => {
    renderActions();
    fireEvent.click(toggle());
    expect(
      screen.queryByRole("menuitem", { name: /View as Markdown/ }),
    ).toBeNull();
    expect(item(/Open in Claude/).getAttribute("href")).toContain(
      encodeURIComponent(pageUrl),
    );
  });

  it("supports the keyboard, and closes on Escape, blur and outside clicks", async () => {
    renderActions(`${pageUrl}.md`);
    toggle().focus();
    fireEvent.keyDown(toggle(), { key: "Enter" });
    const items = screen.getAllByRole("menuitem");
    await waitFor(() => expect(document.activeElement).toBe(items[0]));
    fireEvent.keyDown(items[0]!, { key: "ArrowUp" });
    expect(document.activeElement).toBe(items.at(-1));
    fireEvent.keyDown(items.at(-1)!, { key: "Home" });
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(toggle());

    const outside = screen.getByRole("button", { name: "Outside" });
    fireEvent.click(toggle());
    fireEvent.blur(toggle(), { relatedTarget: outside });
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(toggle());
    fireEvent.mouseDown(outside);
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
