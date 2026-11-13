import React, { memo } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { I18nProvider } from "@/contexts/I18nContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { ConnectionProvider } from "@/contexts/ConnectionContext";
import { DevicesProvider } from "@/contexts/DevicesContext";
import { TeamsProvider } from "@/contexts/TeamsContext";
import {
  GameSessionProvider,
  useGameSessionActions,
  useGameSessionState,
  useGameState,
} from "@/contexts/GameSessionContext";
import {
  ShellUiProvider,
  useShellUiActions,
  useShellUiState,
} from "@/contexts/ShellUiContext";
import { ModalId, OperatingMode, RoundStatus } from "@/types/enums";

function SessionTestProviders({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider>
      <ToastProvider>
        <SettingsProvider>
          <ConnectionProvider>
            <DevicesProvider>
              <TeamsProvider>
                <GameSessionProvider>
                  <ShellUiProvider>{children}</ShellUiProvider>
                </GameSessionProvider>
              </TeamsProvider>
            </DevicesProvider>
          </ConnectionProvider>
        </SettingsProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

describe("GameSessionContext & ShellUiContext", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("throws when GameSession hooks are called outside GameSessionProvider", () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => { });

    function OutsideSessionState() {
      useGameSessionState();
      return null;
    }

    function OutsideSessionActions() {
      useGameSessionActions();
      return null;
    }

    function OutsideGameState() {
      useGameState((s) => s.common?.roundStatus);
      return null;
    }

    expect(() => render(<OutsideSessionState />)).toThrow(
      "useGameSessionState must be used within a GameSessionProvider"
    );
    expect(() => render(<OutsideSessionActions />)).toThrow(
      "useGameSessionActions must be used within a GameSessionProvider"
    );
    expect(() => render(<OutsideGameState />)).toThrow(
      "useGameState must be used within a GameSessionProvider"
    );

    consoleErrorSpy.mockRestore();
  });

  it("throws when ShellUi hooks are called outside ShellUiProvider", () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => { });

    function OutsideShellState() {
      useShellUiState();
      return null;
    }

    function OutsideShellActions() {
      useShellUiActions();
      return null;
    }

    expect(() => render(<OutsideShellState />)).toThrow(
      "useShellUiState must be used within a ShellUiProvider"
    );
    expect(() => render(<OutsideShellActions />)).toThrow(
      "useShellUiActions must be used within a ShellUiProvider"
    );

    consoleErrorSpy.mockRestore();
  });

  it("useGameState selector only re-renders when its selected slice changes", () => {
    let box1Renders = 0;
    let box2Renders = 0;
    let statusRenders = 0;
    let toolbarRenders = 0;

    const Box1Timer = memo(function Box1Timer() {
      box1Renders += 1;
      const timer = useGameState((s) => s.common?.timers?.[1] ?? 0);
      return <span data-testid="box1-timer">{timer}</span>;
    });

    const Box2Timer = memo(function Box2Timer() {
      box2Renders += 1;
      const timer = useGameState((s) => s.common?.timers?.[2] ?? 0);
      return <span data-testid="box2-timer">{timer}</span>;
    });

    const StatusView = memo(function StatusView() {
      statusRenders += 1;
      const roundStatus = useGameState((s) => s.common?.roundStatus ?? RoundStatus.Idle);
      return <span data-testid="round-status">{roundStatus}</span>;
    });

    const ToolbarStub = memo(function ToolbarStub() {
      toolbarRenders += 1;
      const { isMasterPaused } = useGameSessionState();
      return <span data-testid="toolbar-paused">{String(isMasterPaused)}</span>;
    });

    function Controls() {
      const { publishGameState, resetGameState } = useGameSessionActions();
      return (
        <div>
          <button
            type="button"
            onClick={() => publishGameState({ common: { timers: { 1: 100, 2: 200 } } })}
          >
            tick-both
          </button>
          <button
            type="button"
            onClick={() => publishGameState({ common: { timers: { 1: 100, 2: 350 } } })}
          >
            tick-box2
          </button>
          <button
            type="button"
            onClick={() => publishGameState({ common: { roundStatus: RoundStatus.Active } })}
          >
            activate
          </button>
          <button type="button" onClick={resetGameState}>
            reset
          </button>
        </div>
      );
    }

    render(
      <SessionTestProviders>
        <Box1Timer />
        <Box2Timer />
        <StatusView />
        <ToolbarStub />
        <Controls />
      </SessionTestProviders>
    );

    const initialBox1 = box1Renders;
    const initialBox2 = box2Renders;
    const initialStatus = statusRenders;
    const initialToolbar = toolbarRenders;

    fireEvent.click(screen.getByText("tick-both"));
    expect(screen.getByTestId("box1-timer").textContent).toBe("100");
    expect(screen.getByTestId("box2-timer").textContent).toBe("200");
    expect(box1Renders).toBe(initialBox1 + 1);
    expect(box2Renders).toBe(initialBox2 + 1);
    expect(statusRenders).toBe(initialStatus);
    expect(toolbarRenders).toBe(initialToolbar);

    // Only box 2 timer changes -> box 1, status, and toolbar must NOT re-render
    fireEvent.click(screen.getByText("tick-box2"));
    expect(screen.getByTestId("box2-timer").textContent).toBe("350");
    expect(box1Renders).toBe(initialBox1 + 1);
    expect(box2Renders).toBe(initialBox2 + 2);
    expect(statusRenders).toBe(initialStatus);
    expect(toolbarRenders).toBe(initialToolbar);

    // Only roundStatus changes -> timers and toolbar must NOT re-render
    fireEvent.click(screen.getByText("activate"));
    expect(screen.getByTestId("round-status").textContent).toBe(RoundStatus.Active);
    expect(box1Renders).toBe(initialBox1 + 1);
    expect(box2Renders).toBe(initialBox2 + 2);
    expect(statusRenders).toBe(initialStatus + 1);
    expect(toolbarRenders).toBe(initialToolbar);

    fireEvent.click(screen.getByText("reset"));
    expect(screen.getByTestId("box1-timer").textContent).toBe("0");
    expect(screen.getByTestId("box2-timer").textContent).toBe("0");
    expect(screen.getByTestId("round-status").textContent).toBe(RoundStatus.Idle);
  });

  it("supports custom equality comparator in useGameState and stable session actions", async () => {
    const actionRefs: Array<ReturnType<typeof useGameSessionActions>> = [];
    let sliceRenders = 0;

    function CustomEqConsumer() {
      sliceRenders += 1;
      const { mode, isRoundActive } = useGameSessionState();
      const actions = useGameSessionActions();
      actionRefs.push(actions);
      const colorsCount = useGameState(
        (s) => ({ count: Object.keys(s.common?.boxColors ?? {}).length }),
        (a, b) => a.count === b.count
      );

      return (
        <div>
          <span data-testid="mode">{mode}</span>
          <span data-testid="active">{String(isRoundActive)}</span>
          <span data-testid="color-count">{colorsCount.count}</span>
          <button
            type="button"
            onClick={() => actions.publishGameState({ common: { boxColors: { 1: "#ff0000" } } })}
          >
            set-color-1
          </button>
          <button
            type="button"
            onClick={() => actions.publishGameState({ common: { boxColors: { 1: "#00ff00" } } })}
          >
            change-color-1
          </button>
          <button type="button" onClick={() => actions.setRoundActive(true)}>
            start-round
          </button>
          <button type="button" onClick={() => void actions.switchMode(OperatingMode.Simon)}>
            switch-simon
          </button>
        </div>
      );
    }

    render(
      <SessionTestProviders>
        <CustomEqConsumer />
      </SessionTestProviders>
    );

    const initialRenders = sliceRenders;
    fireEvent.click(screen.getByText("set-color-1"));
    expect(screen.getByTestId("color-count").textContent).toBe("1");
    expect(sliceRenders).toBe(initialRenders + 1);

    // Same key count -> custom eq returns true -> no re-render
    fireEvent.click(screen.getByText("change-color-1"));
    expect(sliceRenders).toBe(initialRenders + 1);

    fireEvent.click(screen.getByText("start-round"));
    expect(screen.getByTestId("active").textContent).toBe("true");

    await act(async () => {
      fireEvent.click(screen.getByText("switch-simon"));
    });
    expect(screen.getByTestId("mode").textContent).toBe(String(OperatingMode.Simon));
    expect(screen.getByTestId("active").textContent).toBe("false");

    expect(actionRefs.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < actionRefs.length; i += 1) {
      expect(actionRefs[i]).toBe(actionRefs[0]);
    }
  });

  it("ShellUiProvider manages openModal, closeModal, toggleSidebar, and keeps actions stable", () => {
    const actionRefs: Array<ReturnType<typeof useShellUiActions>> = [];

    function ShellConsumer() {
      const { isSidebarOpen, openModal } = useShellUiState();
      const actions = useShellUiActions();
      actionRefs.push(actions);

      return (
        <div>
          <span data-testid="sidebar-open">{String(isSidebarOpen)}</span>
          <span data-testid="open-modal">{String(openModal)}</span>
          <button type="button" onClick={actions.toggleSidebar}>
            toggle-sidebar
          </button>
          <button type="button" onClick={() => actions.setSidebarOpen(true)}>
            open-sidebar
          </button>
          <button type="button" onClick={() => actions.openModal(ModalId.Teams)}>
            open-teams
          </button>
          <button type="button" onClick={() => actions.openModal(ModalId.Leaderboard)}>
            open-leaderboard
          </button>
          <button type="button" onClick={actions.closeModal}>
            close-modal
          </button>
        </div>
      );
    }

    render(
      <ShellUiProvider>
        <ShellConsumer />
      </ShellUiProvider>
    );

    expect(screen.getByTestId("sidebar-open").textContent).toBe("true");
    expect(screen.getByTestId("open-modal").textContent).toBe("null");

    fireEvent.click(screen.getByText("toggle-sidebar"));
    expect(screen.getByTestId("sidebar-open").textContent).toBe("false");

    fireEvent.click(screen.getByText("open-sidebar"));
    expect(screen.getByTestId("sidebar-open").textContent).toBe("true");

    fireEvent.click(screen.getByText("open-teams"));
    expect(screen.getByTestId("open-modal").textContent).toBe(ModalId.Teams);

    fireEvent.click(screen.getByText("open-leaderboard"));
    expect(screen.getByTestId("open-modal").textContent).toBe(ModalId.Leaderboard);

    fireEvent.click(screen.getByText("close-modal"));
    expect(screen.getByTestId("open-modal").textContent).toBe("null");

    expect(actionRefs.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < actionRefs.length; i += 1) {
      expect(actionRefs[i]).toBe(actionRefs[0]);
    }
  });
});
