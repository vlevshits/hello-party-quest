import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Trophy } from "lucide-react";
import { I18nProvider } from "@/contexts/I18nContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { ConnectionProvider } from "@/contexts/ConnectionContext";
import { DevicesProvider } from "@/contexts/DevicesContext";
import { TeamsProvider } from "@/contexts/TeamsContext";
import {
  GameSessionProvider,
  useGameSessionState,
  useGameState,
} from "@/contexts/GameSessionContext";
import {
  ModeHeader,
  RoundActions,
  useModeBridge,
} from "@/components/modes/shared";
import { RoundStatus } from "@/types/enums";

function ModeTestProviders({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider>
      <ToastProvider>
        <SettingsProvider>
          <ConnectionProvider>
            <DevicesProvider>
              <TeamsProvider>
                <GameSessionProvider>{children}</GameSessionProvider>
              </TeamsProvider>
            </DevicesProvider>
          </ConnectionProvider>
        </SettingsProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

describe("Mode shared UI kit & useModeBridge", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("useModeBridge updates GameSessionContext isRoundActive and GameStateSync", () => {
    function ModeBridgeHarness({
      isRoundActive,
      roundStatus,
      winnerId,
    }: {
      isRoundActive: boolean;
      roundStatus: RoundStatus;
      winnerId: number | null;
    }) {
      useModeBridge({
        isRoundActive,
        sync: { common: { roundStatus, winnerId } },
      });

      const session = useGameSessionState();
      const syncedStatus = useGameState((s) => s.common?.roundStatus);
      const syncedWinner = useGameState((s) => s.common?.winnerId);

      return (
        <div>
          <span data-testid="round-active">{String(session.isRoundActive)}</span>
          <span data-testid="sync-status">{syncedStatus ?? "none"}</span>
          <span data-testid="sync-winner">{syncedWinner ?? "null"}</span>
        </div>
      );
    }

    const { rerender } = render(
      <ModeTestProviders>
        <ModeBridgeHarness
          isRoundActive={false}
          roundStatus={RoundStatus.Idle}
          winnerId={null}
        />
      </ModeTestProviders>
    );

    expect(screen.getByTestId("round-active").textContent).toBe("false");
    expect(screen.getByTestId("sync-status").textContent).toBe(RoundStatus.Idle);
    expect(screen.getByTestId("sync-winner").textContent).toBe("null");

    rerender(
      <ModeTestProviders>
        <ModeBridgeHarness
          isRoundActive={true}
          roundStatus={RoundStatus.Active}
          winnerId={3}
        />
      </ModeTestProviders>
    );

    expect(screen.getByTestId("round-active").textContent).toBe("true");
    expect(screen.getByTestId("sync-status").textContent).toBe(RoundStatus.Active);
    expect(screen.getByTestId("sync-winner").textContent).toBe("3");
  });

  it("useModeBridge uses explicit callback overrides when provided", () => {
    const onRoundActiveChange = vi.fn();
    const onGameStateChange = vi.fn();

    function OverrideHarness({ tick }: { tick: number }) {
      useModeBridge({
        isRoundActive: true,
        sync: { common: { roundStatus: RoundStatus.Active, winnerId: 2 } },
        onRoundActiveChange,
        onGameStateChange,
      });
      return <span data-testid="tick">{tick}</span>;
    }

    const { rerender } = render(
      <ModeTestProviders>
        <OverrideHarness tick={1} />
      </ModeTestProviders>
    );

    expect(onRoundActiveChange).toHaveBeenCalledWith(true);
    expect(onGameStateChange).toHaveBeenCalledTimes(1);
    expect(onGameStateChange).toHaveBeenCalledWith({
      common: {
        roundStatus: RoundStatus.Active,
        winnerId: 2,
      },
    });

    // Re-rendering with identical sync values should not re-emit state
    rerender(
      <ModeTestProviders>
        <OverrideHarness tick={2} />
      </ModeTestProviders>
    );

    expect(onGameStateChange).toHaveBeenCalledTimes(1);
  });

  it("ModeHeader renders title, subtitle, badge, and rightSlot", () => {
    render(
      <ModeTestProviders>
        <ModeHeader
          icon={<Trophy data-testid="header-icon" />}
          title="First Win"
          subtitle="Fastest press wins"
          tone="green"
          badge={<span data-testid="header-badge">LIVE</span>}
          rightSlot={<span data-testid="header-right">00:12</span>}
        />
      </ModeTestProviders>
    );

    expect(screen.getByTestId("header-icon")).toBeTruthy();
    expect(screen.getByText("First Win")).toBeTruthy();
    expect(screen.getByText("Fastest press wins")).toBeTruthy();
    expect(screen.getByTestId("header-badge")).toBeTruthy();
    expect(screen.getByTestId("header-right")).toBeTruthy();
  });

  it("RoundActions renders Idle, Active, and Finished states", () => {
    const onStart = vi.fn();
    const onReset = vi.fn();

    const { rerender } = render(
      <ModeTestProviders>
        <RoundActions
          status={RoundStatus.Idle}
          onStart={onStart}
          onReset={onReset}
          startLabel="Start"
          resetLabel="Reset"
          activeLabel="Waiting..."
          tone="green"
        />
      </ModeTestProviders>
    );

    const startBtn = screen.getByRole("button", { name: /Start/i });
    fireEvent.click(startBtn);
    expect(onStart).toHaveBeenCalledTimes(1);

    rerender(
      <ModeTestProviders>
        <RoundActions
          status={RoundStatus.Active}
          onStart={onStart}
          onReset={onReset}
          startLabel="Start"
          resetLabel="Reset"
          activeLabel="Waiting..."
          tone="green"
        />
      </ModeTestProviders>
    );

    expect(screen.getByText("Waiting...")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Reset/i })).toBeNull();

    // Active without activeLabel falls back to Reset button
    rerender(
      <ModeTestProviders>
        <RoundActions
          status={RoundStatus.Active}
          onStart={onStart}
          onReset={onReset}
          startLabel="Start"
          resetLabel="Reset"
        />
      </ModeTestProviders>
    );

    const activeResetBtn = screen.getByRole("button", { name: /Reset/i });
    fireEvent.click(activeResetBtn);
    expect(onReset).toHaveBeenCalledTimes(1);

    rerender(
      <ModeTestProviders>
        <RoundActions
          status={RoundStatus.Finished}
          onStart={onStart}
          onReset={onReset}
          startLabel="Start"
          resetLabel="Reset"
          activeLabel="Waiting..."
        />
      </ModeTestProviders>
    );

    const finishedResetBtn = screen.getByRole("button", { name: /Reset/i });
    fireEvent.click(finishedResetBtn);
    expect(onReset).toHaveBeenCalledTimes(2);
  });
});
