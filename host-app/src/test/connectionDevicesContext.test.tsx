import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { I18nProvider } from "@/contexts/I18nContext";
import { ToastProvider } from "@/contexts/ToastContext";
import {
  SettingsProvider,
  useLightingActions,
  useLightingSettings,
} from "@/contexts/SettingsContext";
import {
  ConnectionProvider,
  useConnectionActions,
  useConnectionState,
} from "@/contexts/ConnectionContext";
import {
  DevicesProvider,
  useBox,
  useBoxHotkey,
  useBoxes,
  useDevicesActions,
  useDevicesState,
  useProbingBoxId,
} from "@/contexts/DevicesContext";
import { OperatingMode, StorageKey } from "@/types/enums";

describe("ConnectionContext", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("throws when hooks are called outside ConnectionProvider", () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => { });

    function OutsideStateConsumer() {
      useConnectionState();
      return null;
    }

    function OutsideActionsConsumer() {
      useConnectionActions();
      return null;
    }

    expect(() => render(<OutsideStateConsumer />)).toThrow(
      "useConnectionState must be used within a ConnectionProvider"
    );
    expect(() => render(<OutsideActionsConsumer />)).toThrow(
      "useConnectionActions must be used within a ConnectionProvider"
    );

    consoleErrorSpy.mockRestore();
  });

  it("keeps actions identity stable across state changes", async () => {
    const actionRefs: Array<ReturnType<typeof useConnectionActions>> = [];

    function Consumer() {
      const { showRawLogs, selectedPort } = useConnectionState();
      const actions = useConnectionActions();
      actionRefs.push(actions);

      return (
        <div>
          <span data-testid="raw-logs">{String(showRawLogs)}</span>
          <span data-testid="selected-port">{selectedPort}</span>
          <button type="button" onClick={() => actions.setShowRawLogs(!showRawLogs)}>
            toggle-raw
          </button>
          <button type="button" onClick={() => actions.setSelectedPort("/dev/ttyUSB0")}>
            select-port
          </button>
        </div>
      );
    }

    render(
      <I18nProvider>
        <ToastProvider>
          <ConnectionProvider>
            <Consumer />
          </ConnectionProvider>
        </ToastProvider>
      </I18nProvider>
    );

    await waitFor(() => {
      expect(actionRefs.length).toBeGreaterThanOrEqual(1);
    });

    fireEvent.click(screen.getByRole("button", { name: "toggle-raw" }));
    fireEvent.click(screen.getByRole("button", { name: "select-port" }));

    expect(screen.getByTestId("raw-logs")).toHaveTextContent("true");
    expect(screen.getByTestId("selected-port")).toHaveTextContent("/dev/ttyUSB0");

    const firstRef = actionRefs[0];
    for (const ref of actionRefs) {
      expect(ref).toBe(firstRef);
    }
  });
});

describe("DevicesContext", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("throws when hooks are called outside DevicesProvider", () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => { });

    function OutsideStateConsumer() {
      useDevicesState();
      return null;
    }

    function OutsideActionsConsumer() {
      useDevicesActions();
      return null;
    }

    function OutsideBoxesConsumer() {
      useBoxes();
      return null;
    }

    function OutsideBoxConsumer() {
      useBox(1);
      return null;
    }

    function OutsideHotkeyConsumer() {
      useBoxHotkey(1);
      return null;
    }

    function OutsideProbingConsumer() {
      useProbingBoxId();
      return null;
    }

    expect(() => render(<OutsideStateConsumer />)).toThrow(
      "useDevicesState must be used within a DevicesProvider"
    );
    expect(() => render(<OutsideActionsConsumer />)).toThrow(
      "useDevicesActions must be used within a DevicesProvider"
    );
    expect(() => render(<OutsideBoxesConsumer />)).toThrow(
      "useDevicesState must be used within a DevicesProvider"
    );
    expect(() => render(<OutsideBoxConsumer />)).toThrow(
      "useDevicesState must be used within a DevicesProvider"
    );
    expect(() => render(<OutsideHotkeyConsumer />)).toThrow(
      "useDevicesState must be used within a DevicesProvider"
    );
    expect(() => render(<OutsideProbingConsumer />)).toThrow(
      "useDevicesState must be used within a DevicesProvider"
    );

    consoleErrorSpy.mockRestore();
  });

  it("exposes narrow selectors, layers lighting context, and keeps actions identity stable", async () => {
    localStorage.setItem(StorageKey.TestMode, "true");
    const actionRefs: Array<ReturnType<typeof useDevicesActions>> = [];

    function Consumer() {
      const boxes = useBoxes();
      const box1 = useBox(1);
      const box99 = useBox(99);
      const hotkey1 = useBoxHotkey(1);
      const hotkey99 = useBoxHotkey(99);
      const probingBoxId = useProbingBoxId();
      const { mode } = useDevicesState();
      const { selectedPaletteId } = useLightingSettings();
      const lightingActions = useLightingActions();
      const actions = useDevicesActions();
      actionRefs.push(actions);

      return (
        <div>
          <span data-testid="boxes-count">{boxes.length}</span>
          <span data-testid="box1-name">{box1?.name ?? "none"}</span>
          <span data-testid="box99">{box99 ? "found" : "none"}</span>
          <span data-testid="hotkey1">{hotkey1}</span>
          <span data-testid="hotkey99">{hotkey99 || "empty"}</span>
          <span data-testid="probing">{String(probingBoxId)}</span>
          <span data-testid="mode">{mode}</span>
          <span data-testid="palette">{String(selectedPaletteId)}</span>
          <button type="button" onClick={() => actions.renameBox(1, "Alpha Box")}>
            rename-box1
          </button>
          <button type="button" onClick={() => actions.setMode(OperatingMode.FirstWin)}>
            set-mode
          </button>
          <button type="button" onClick={() => lightingActions.turnOffAllStandbyColors()}>
            turn-off-lighting
          </button>
        </div>
      );
    }

    render(
      <I18nProvider>
        <ToastProvider>
          <SettingsProvider>
            <DevicesProvider>
              <Consumer />
            </DevicesProvider>
          </SettingsProvider>
        </ToastProvider>
      </I18nProvider>
    );

    expect(screen.getByTestId("boxes-count")).toHaveTextContent("4");
    expect(screen.getByTestId("box99")).toHaveTextContent("none");
    expect(screen.getByTestId("hotkey1")).toHaveTextContent("1");
    expect(screen.getByTestId("hotkey99")).toHaveTextContent("empty");
    expect(screen.getByTestId("probing")).toHaveTextContent("null");
    expect(screen.getByTestId("mode")).toHaveTextContent(String(OperatingMode.Simple));

    fireEvent.click(screen.getByRole("button", { name: "rename-box1" }));
    fireEvent.click(screen.getByRole("button", { name: "set-mode" }));
    fireEvent.click(screen.getByRole("button", { name: "turn-off-lighting" }));

    expect(screen.getByTestId("box1-name")).toHaveTextContent("Alpha Box");
    expect(screen.getByTestId("mode")).toHaveTextContent(String(OperatingMode.FirstWin));
    expect(screen.getByTestId("palette")).toHaveTextContent("off");

    const firstRef = actionRefs[0];
    for (const ref of actionRefs) {
      expect(ref).toBe(firstRef);
    }
  });
});
