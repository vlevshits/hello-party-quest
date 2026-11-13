import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  SettingsLightingProvider,
  SettingsProvider,
  useLightingActions,
  useLightingSettings,
  useProjectorSettingsContext,
  useSettingsActions,
  useSettingsState,
} from "@/contexts/SettingsContext";
import { DEFAULT_PALETTE_ID } from "@/constants";
import { ButtonAnimationMode, StorageKey } from "@/types/enums";

describe("SettingsContext", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("throws when hooks are called outside SettingsProvider", () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    function OutsideStateConsumer() {
      useSettingsState();
      return null;
    }

    function OutsideActionsConsumer() {
      useSettingsActions();
      return null;
    }

    function OutsideProjectorConsumer() {
      useProjectorSettingsContext();
      return null;
    }

    function OutsideLightingStateConsumer() {
      useLightingSettings();
      return null;
    }

    function OutsideLightingActionsConsumer() {
      useLightingActions();
      return null;
    }

    expect(() => render(<OutsideStateConsumer />)).toThrow(
      "useSettingsState must be used within a SettingsProvider"
    );
    expect(() => render(<OutsideActionsConsumer />)).toThrow(
      "useSettingsActions must be used within a SettingsProvider"
    );
    expect(() => render(<OutsideProjectorConsumer />)).toThrow(
      "useSettingsState must be used within a SettingsProvider"
    );
    expect(() => render(<OutsideLightingStateConsumer />)).toThrow(
      "useLightingSettings must be used within a SettingsProvider"
    );
    expect(() => render(<OutsideLightingActionsConsumer />)).toThrow(
      "useLightingActions must be used within a SettingsProvider"
    );

    consoleErrorSpy.mockRestore();
  });

  it("provides default settings and persists updates via SettingsActionsContext", () => {
    const actionRefs: Array<ReturnType<typeof useSettingsActions>> = [];

    function Consumer() {
      const { projector, isTestMode } = useSettingsState();
      const projectorSlice = useProjectorSettingsContext();
      const actions = useSettingsActions();
      actionRefs.push(actions);

      return (
        <div>
          <span data-testid="zoom">{projector.zoom}</span>
          <span data-testid="title">{projectorSlice.title}</span>
          <span data-testid="bg">{String(projector.bgImage)}</span>
          <span data-testid="header">{String(projector.showHeader)}</span>
          <span data-testid="footer">{String(projector.showFooter)}</span>
          <span data-testid="test-mode">{String(isTestMode)}</span>
          <button type="button" onClick={() => actions.setTestMode(true)}>
            enable-test
          </button>
          <button type="button" onClick={() => actions.setProjectorZoom(2.5)}>
            set-zoom
          </button>
          <button
            type="button"
            onClick={() =>
              actions.setProjector({
                title: "Party Quest",
                bgImage: "data:image/png;base64,abc",
                showHeader: false,
                showFooter: false,
              })
            }
          >
            set-partial
          </button>
        </div>
      );
    }

    render(
      <SettingsProvider>
        <Consumer />
      </SettingsProvider>
    );

    expect(screen.getByTestId("zoom")).toHaveTextContent("2");
    expect(screen.getByTestId("title")).toHaveTextContent("");
    expect(screen.getByTestId("bg")).toHaveTextContent("null");
    expect(screen.getByTestId("header")).toHaveTextContent("true");
    expect(screen.getByTestId("footer")).toHaveTextContent("true");
    expect(screen.getByTestId("test-mode")).toHaveTextContent("false");

    fireEvent.click(screen.getByRole("button", { name: "enable-test" }));
    fireEvent.click(screen.getByRole("button", { name: "set-zoom" }));
    fireEvent.click(screen.getByRole("button", { name: "set-partial" }));

    expect(screen.getByTestId("test-mode")).toHaveTextContent("true");
    expect(screen.getByTestId("zoom")).toHaveTextContent("2.5");
    expect(screen.getByTestId("title")).toHaveTextContent("Party Quest");
    expect(screen.getByTestId("bg")).toHaveTextContent("data:image/png;base64,abc");
    expect(screen.getByTestId("header")).toHaveTextContent("false");
    expect(screen.getByTestId("footer")).toHaveTextContent("false");

    expect(localStorage.getItem(StorageKey.TestMode)).toBe("true");
    expect(localStorage.getItem(StorageKey.ProjectorZoom)).toBe("2.5");
    expect(localStorage.getItem(StorageKey.ProjectorTitle)).toBe("Party Quest");
    expect(localStorage.getItem(StorageKey.ProjectorBg)).toBe("data:image/png;base64,abc");
    expect(localStorage.getItem(StorageKey.ProjectorShowHeader)).toBe("false");
    expect(localStorage.getItem(StorageKey.ProjectorShowFooter)).toBe("false");

    // Actions context identity remains stable across state updates
    expect(actionRefs.length).toBeGreaterThan(1);
    for (const ref of actionRefs) {
      expect(ref).toBe(actionRefs[0]);
    }
  });

  it("provides default lighting values and allows SettingsLightingProvider override", () => {
    const onSelectPalette = vi.fn();
    const onSelectAnimationMode = vi.fn();
    const onTurnOffAll = vi.fn();

    function LightingConsumer() {
      const { selectedPaletteId, selectedAnimationMode } = useLightingSettings();
      const { selectPalette, selectAnimationMode, turnOffAllStandbyColors } =
        useLightingActions();
      return (
        <div>
          <span data-testid="palette">{selectedPaletteId}</span>
          <span data-testid="anim">{selectedAnimationMode}</span>
          <button type="button" onClick={() => selectPalette("HIGH_CONTRAST")}>
            palette
          </button>
          <button
            type="button"
            onClick={() => selectAnimationMode(ButtonAnimationMode.Rainbow)}
          >
            anim
          </button>
          <button type="button" onClick={() => turnOffAllStandbyColors()}>
            off
          </button>
        </div>
      );
    }

    const { rerender } = render(
      <SettingsProvider>
        <LightingConsumer />
      </SettingsProvider>
    );

    expect(screen.getByTestId("palette")).toHaveTextContent(DEFAULT_PALETTE_ID);
    expect(screen.getByTestId("anim")).toHaveTextContent(ButtonAnimationMode.Breathing);

    rerender(
      <SettingsProvider>
        <SettingsLightingProvider
          selectedPaletteId="PASTEL_DREAM"
          selectedAnimationMode={ButtonAnimationMode.Pulse}
          onSelectPalette={onSelectPalette}
          onSelectAnimationMode={onSelectAnimationMode}
          onTurnOffAll={onTurnOffAll}
        >
          <LightingConsumer />
        </SettingsLightingProvider>
      </SettingsProvider>
    );

    expect(screen.getByTestId("palette")).toHaveTextContent("PASTEL_DREAM");
    expect(screen.getByTestId("anim")).toHaveTextContent(ButtonAnimationMode.Pulse);

    fireEvent.click(screen.getByRole("button", { name: "palette" }));
    fireEvent.click(screen.getByRole("button", { name: "anim" }));
    fireEvent.click(screen.getByRole("button", { name: "off" }));

    expect(onSelectPalette).toHaveBeenCalledWith("HIGH_CONTRAST");
    expect(onSelectAnimationMode).toHaveBeenCalledWith(ButtonAnimationMode.Rainbow);
    expect(onTurnOffAll).toHaveBeenCalledTimes(1);
  });
});
