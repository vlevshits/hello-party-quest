import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { ThemeProvider, applyInitialTheme, useTheme } from "@/contexts/ThemeContext";
import { I18nProvider } from "@/contexts/I18nContext";
import ProjectorApp from "@/components/App/ProjectorApp";
import { readStorage, writeStorage } from "@/lib/storage";
import { StorageKey, ThemeMode } from "@/types/enums";

describe("ThemeContext", () => {
  beforeEach(() => {
    writeStorage(StorageKey.Theme, null);
    document.documentElement.classList.remove("dark");
    document.documentElement.removeAttribute("data-theme");
  });

  it("throws when useTheme is called outside ThemeProvider", () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    function OutsideConsumer() {
      useTheme();
      return null;
    }

    expect(() => render(<OutsideConsumer />)).toThrow(
      "useTheme must be used within a ThemeProvider"
    );

    consoleErrorSpy.mockRestore();
  });

  it("defaults to ThemeMode.Dark, toggles Light/Dark, persists to StorageKey.Theme, and syncs DOM attributes", () => {
    function Consumer() {
      const { theme, setTheme, toggleTheme } = useTheme();
      return (
        <div>
          <span data-testid="theme">{theme}</span>
          <button type="button" onClick={toggleTheme}>
            toggle
          </button>
          <button type="button" onClick={() => setTheme(ThemeMode.Dark)}>
            dark
          </button>
          <button type="button" onClick={() => setTheme(ThemeMode.Light)}>
            light
          </button>
        </div>
      );
    }

    render(
      <ThemeProvider>
        <Consumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId("theme")).toHaveTextContent(ThemeMode.Dark);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.getAttribute("data-theme")).toBe(ThemeMode.Dark);

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));

    expect(screen.getByTestId("theme")).toHaveTextContent(ThemeMode.Light);
    expect(readStorage(StorageKey.Theme)).toBe(ThemeMode.Light);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.getAttribute("data-theme")).toBe(ThemeMode.Light);

    fireEvent.click(screen.getByRole("button", { name: "dark" }));

    expect(screen.getByTestId("theme")).toHaveTextContent(ThemeMode.Dark);
    expect(readStorage(StorageKey.Theme)).toBe(ThemeMode.Dark);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.getAttribute("data-theme")).toBe(ThemeMode.Dark);
  });

  it("applyInitialTheme reads StorageKey.Theme and updates documentElement synchronously", () => {
    expect(applyInitialTheme()).toBe(ThemeMode.Dark);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.getAttribute("data-theme")).toBe(ThemeMode.Dark);

    writeStorage(StorageKey.Theme, ThemeMode.Light);
    expect(applyInitialTheme()).toBe(ThemeMode.Light);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.getAttribute("data-theme")).toBe(ThemeMode.Light);

    writeStorage(StorageKey.Theme, "invalid-value");
    expect(applyInitialTheme()).toBe(ThemeMode.Dark);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.getAttribute("data-theme")).toBe(ThemeMode.Dark);
  });

  it("ProjectorApp does not revert theme when StorageEvent arrives before throttled BroadcastChannel sync", () => {
    render(
      <ThemeProvider>
        <I18nProvider>
          <ProjectorApp />
        </I18nProvider>
      </ThemeProvider>
    );

    expect(document.documentElement.getAttribute("data-theme")).toBe(ThemeMode.Dark);

    // Simulate OperatorApp toggling theme in localStorage and firing StorageEvent
    // before the 100ms throttled BroadcastChannel STATE_SYNC arrives.
    act(() => {
      writeStorage(StorageKey.Theme, ThemeMode.Light);
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: StorageKey.Theme,
          newValue: ThemeMode.Light,
        })
      );
    });

    expect(readStorage(StorageKey.Theme)).toBe(ThemeMode.Light);
    expect(document.documentElement.getAttribute("data-theme")).toBe(ThemeMode.Light);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});
