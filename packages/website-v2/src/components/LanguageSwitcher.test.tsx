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

  it("closes on active-locale click, scoped Escape, outside click, and focus blur", () => {
    render(
      <div>
        <LanguageSwitcher />
        <button type="button">Outside</button>
      </div>,
    );
    const trigger = screen.getByRole("button", { name: "Choose language" });
    const outside = screen.getByRole("button", { name: "Outside" });

    // Clicking active locale closes without setLocale and restores focus to trigger
    fireEvent.click(trigger);
    const activeOption = screen.getByRole("option", { name: /English/i });
    activeOption.focus();
    fireEvent.click(activeOption);
    expect(runtimeMocks.setLocale).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // Pressing Escape inside the picker closes and restores focus to trigger
    fireEvent.click(trigger);
    const zhOption = screen.getByRole("option", { name: /中文/i });
    zhOption.focus();
    fireEvent.keyDown(zhOption, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // Tabbing / blurring focus out of the picker closes it and Escape elsewhere doesn't steal focus
    fireEvent.click(trigger);
    expect(screen.getByRole("listbox")).toBeTruthy();
    fireEvent.blur(trigger, { relatedTarget: outside });
    expect(screen.queryByRole("listbox")).toBeNull();
    outside.focus();
    fireEvent.keyDown(outside, { key: "Escape" });
    expect(document.activeElement).toBe(outside);

    // Clicking outside closes
    fireEvent.click(trigger);
    fireEvent.mouseDown(outside);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("flips above and caps maxHeight to available viewport space on short viewports", () => {
    const originalInnerHeight = window.innerHeight;
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 500,
    });
    try {
      render(<LanguageSwitcher dropdownPosition="below" />);
      const trigger = screen.getByRole("button", { name: "Choose language" });
      vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue({
        top: 400,
        bottom: 432,
        left: 16,
        right: 120,
        width: 104,
        height: 32,
        x: 16,
        y: 400,
        toJSON: () => ({}),
      });

      fireEvent.click(trigger);
      const listbox = screen.getByRole("listbox", { name: "Choose language" });
      expect(listbox.className).toContain("bottom-full");
      expect(listbox.style.maxHeight).toBe("288px");
    } finally {
      Object.defineProperty(window, "innerHeight", {
        configurable: true,
        value: originalInnerHeight,
      });
    }
  });
});
