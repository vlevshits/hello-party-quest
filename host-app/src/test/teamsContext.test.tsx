import React, { memo } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { I18nProvider } from "@/contexts/I18nContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { ConnectionProvider } from "@/contexts/ConnectionContext";
import { DevicesProvider } from "@/contexts/DevicesContext";
import {
  TeamsProvider,
  useActiveTeam,
  useBoxTeam,
  useTeam,
  useTeamsActions,
  useTeamsSelector,
  useTeamsState,
} from "@/contexts/TeamsContext";
import { GameFormat, ScoringMode } from "@/types/enums";

function TestProviders({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider>
      <ToastProvider>
        <SettingsProvider>
          <ConnectionProvider>
            <DevicesProvider>
              <TeamsProvider>{children}</TeamsProvider>
            </DevicesProvider>
          </ConnectionProvider>
        </SettingsProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

describe("TeamsContext", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("throws when hooks are called outside TeamsProvider", () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => { });

    function OutsideState() {
      useTeamsState();
      return null;
    }

    function OutsideActions() {
      useTeamsActions();
      return null;
    }

    function OutsideSelector() {
      useTeamsSelector((s) => s.gameFormat);
      return null;
    }

    function OutsideBoxTeam() {
      useBoxTeam(1);
      return null;
    }

    expect(() => render(<OutsideState />)).toThrow(
      "useTeamsState must be used within a TeamsProvider"
    );
    expect(() => render(<OutsideActions />)).toThrow(
      "useTeamsActions must be used within a TeamsProvider"
    );
    expect(() => render(<OutsideSelector />)).toThrow(
      "useTeamsSelector must be used within a TeamsProvider"
    );
    expect(() => render(<OutsideBoxTeam />)).toThrow(
      "useTeamsSelector must be used within a TeamsProvider"
    );

    consoleErrorSpy.mockRestore();
  });

  it("keeps actions identity stable across state changes", () => {
    const actionRefs: Array<ReturnType<typeof useTeamsActions>> = [];

    function Consumer() {
      const { gameFormat, scoringMode, sessionTeams } = useTeamsState();
      const actions = useTeamsActions();
      actionRefs.push(actions);

      return (
        <div>
          <span data-testid="format">{gameFormat}</span>
          <span data-testid="scoring">{scoringMode}</span>
          <span data-testid="team-score">{sessionTeams[0]?.score ?? 0}</span>
          <button type="button" onClick={() => actions.setGameFormat(GameFormat.Solo)}>
            set-solo
          </button>
          <button
            type="button"
            onClick={() => actions.setScoringMode(ScoringMode.GrandPrixTiers)}
          >
            set-gp
          </button>
          <button
            type="button"
            onClick={() => {
              if (sessionTeams[0]) {
                actions.updateTeamScore(sessionTeams[0].id, 5);
              }
            }}
          >
            add-score
          </button>
        </div>
      );
    }

    render(
      <TestProviders>
        <Consumer />
      </TestProviders>
    );

    expect(screen.getByTestId("format").textContent).toBe(GameFormat.Team);
    expect(screen.getByTestId("scoring").textContent).toBe(ScoringMode.Raw);
    expect(screen.getByTestId("team-score").textContent).toBe("0");

    fireEvent.click(screen.getByText("set-solo"));
    fireEvent.click(screen.getByText("set-gp"));
    fireEvent.click(screen.getByText("add-score"));

    expect(screen.getByTestId("format").textContent).toBe(GameFormat.Solo);
    expect(screen.getByTestId("scoring").textContent).toBe(ScoringMode.GrandPrixTiers);
    expect(screen.getByTestId("team-score").textContent).toBe("5");

    expect(actionRefs.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < actionRefs.length; i++) {
      expect(actionRefs[i]).toBe(actionRefs[0]);
    }
  });

  it("supports useBoxTeam, useTeam, and useActiveTeam selectors", () => {
    function SelectorConsumer() {
      const { sessionTeams } = useTeamsState();
      const { assignBoxToTeam, setTeamTurnIndex } = useTeamsActions();
      const box1Team = useBoxTeam(1);
      const secondTeam = useTeam(sessionTeams[1]?.id);
      const activeTeam = useActiveTeam();

      return (
        <div>
          <span data-testid="box1-team">{box1Team?.name ?? "unassigned"}</span>
          <span data-testid="second-team">{secondTeam?.name ?? "none"}</span>
          <span data-testid="active-team">{activeTeam?.name ?? "none"}</span>
          <button
            type="button"
            onClick={() => assignBoxToTeam(1, sessionTeams[0]?.id ?? null)}
          >
            assign-box-1
          </button>
          <button type="button" onClick={() => setTeamTurnIndex(1)}>
            select-turn-1
          </button>
        </div>
      );
    }

    render(
      <TestProviders>
        <SelectorConsumer />
      </TestProviders>
    );

    expect(screen.getByTestId("box1-team").textContent).toBe("unassigned");
    expect(screen.getByTestId("second-team").textContent).not.toBe("none");

    fireEvent.click(screen.getByText("assign-box-1"));
    fireEvent.click(screen.getByText("select-turn-1"));

    expect(screen.getByTestId("box1-team").textContent).not.toBe("unassigned");
    expect(screen.getByTestId("active-team").textContent).toBe(
      screen.getByTestId("second-team").textContent
    );
  });

  it("does not re-render unaffected box cards when another team's score changes", () => {
    const renderCounts = { box1: 0, box2: 0 };

    const BoxTeamProbe = memo(function BoxTeamProbe({
      boxId,
      label,
    }: {
      boxId: number;
      label: "box1" | "box2";
    }) {
      renderCounts[label] += 1;
      const team = useBoxTeam(boxId);
      return (
        <div data-testid={`${label}-score`}>
          {team ? `${team.name}:${team.score}` : "none"}
        </div>
      );
    });

    function Controls() {
      const { sessionTeams } = useTeamsState();
      const { assignBoxToTeam, updateTeamScore } = useTeamsActions();

      return (
        <div>
          <button
            type="button"
            onClick={() => {
              if (sessionTeams[0] && sessionTeams[1]) {
                assignBoxToTeam(1, sessionTeams[0].id);
                assignBoxToTeam(2, sessionTeams[1].id);
              }
            }}
          >
            assign-both
          </button>
          <button
            type="button"
            onClick={() => {
              if (sessionTeams[1]) {
                updateTeamScore(sessionTeams[1].id, 10);
              }
            }}
          >
            score-team-2
          </button>
        </div>
      );
    }

    render(
      <TestProviders>
        <Controls />
        <BoxTeamProbe boxId={1} label="box1" />
        <BoxTeamProbe boxId={2} label="box2" />
      </TestProviders>
    );

    fireEvent.click(screen.getByText("assign-both"));
    const box1AfterAssign = renderCounts.box1;
    const box2AfterAssign = renderCounts.box2;

    fireEvent.click(screen.getByText("score-team-2"));

    expect(screen.getByTestId("box2-score").textContent).toContain(":10");
    expect(renderCounts.box2).toBe(box2AfterAssign + 1);
    expect(renderCounts.box1).toBe(box1AfterAssign);
  });
});
