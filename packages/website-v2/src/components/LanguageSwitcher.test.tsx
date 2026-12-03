// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageSwitcher } from "./LanguageSwitcher";

const runtimeMocks = vi.hoisted(() => ({
  getLocale: vi.fn(() => "en"),
  setLocale: vi.fn(),
}));

vi.mock("../paraglide/runtime", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../paraglide/runtime")>();
  return {
    ...actual,
    getLocale: runtimeMocks.getLocale,
    setLocale: runtimeMocks.setLocale,
  };
});

describe("LanguageSwitcher", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    runtimeMocks.getLocale.mockReturnValue("en");
  });

  afterEach(() => {
    cleanup();
  });

  it("renders a closed custom trigger showing the active locale", () => {
    render(<LanguageSwitcher />);
    const trigger = screen.getByRole("button", { name: "Choose language" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.textContent).toContain("English");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("opens the popover and switches locale when another option is clicked", () => {
    render(<LanguageSwitcher />);
    const trigger = screen.getByRole("button", { name: "Choose language" });
    fireEvent.click(trigger);

    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const listbox = screen.getByRole("listbox", { name: "Choose language" });
    expect(listbox).toBeTruthy();

    const enOption = screen.getByRole("option", { name: /English/i });
    const zhOption = screen.getByRole("option", { name: /中文/i });
    expect(enOption.getAttribute("aria-selected")).toBe("true");
    expect(zhOption.getAttribute("aria-selected")).toBe("false");

    fireEvent.click(zhOption);
    expect(runtimeMocks.setLocale).toHaveBeenCalledWith("zh");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("closes without calling setLocale when clicking the active locale, Escape, or outside", () => {
    render(
      <div>
        <LanguageSwitcher />
        <button type="button">Outside</button>
      </div>,
    );
    const trigger = screen.getByRole("button", { name: "Choose language" });

    // Clicking active locale closes without setLocale
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("option", { name: /English/i }));
    expect(runtimeMocks.setLocale).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).toBeNull();

    // Pressing Escape closes and restores focus to trigger
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // Clicking outside closes
    fireEvent.click(trigger);
    fireEvent.mouseDown(screen.getByRole("button", { name: "Outside" }));
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});
