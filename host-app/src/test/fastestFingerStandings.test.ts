import { describe, it, expect } from "vitest";
import {
  buildFastestFingerStandings,
  resolveFastestFingerBoxDisplay,
} from "@/modes/fastestFinger/standings";
import { BoxEventStatus, GameFormat } from "@/types/enums";
import type { ButtonBox, Team } from "@/modes/types";
import type { TranslateFn } from "@/i18n";

const mockT: TranslateFn = (key) => {
  const map: Record<string, string> = {
    playerPrefix: "Player",
    unassignedBox: "Unassigned",
    buttonBoxPrefix: "Button #",
  };
  return map[key] ?? key;
};

const makeBox = (id: number, name: string, color: string): ButtonBox => ({
  id,
  name,
  color,
  isLocked: false,
  lastEvent: BoxEventStatus.Idle,
  lastEventTime: "12:00:00",
});

const makeTeam = (id: string, name: string, color: string): Team => ({
  id,
  name,
  color,
  score: 0,
});

describe("FastestFinger standings", () => {
  const boxes = [
    makeBox(1, "Test", "#06b6d4"),
    makeBox(2, "Button #2", "#ef4444"),
    makeBox(3, "Button #3", "#eab308"),
    makeBox(4, "Button #4", "#3b82f6"),
  ];

  const teams = [
    makeTeam("team-1", "Red Wolves", "#ef4444"),
    makeTeam("team-2", "Blue Bears", "#06b6d4"),
  ];

  it("shows teams instead of raw buttons in Team format", () => {
    const standings = buildFastestFingerStandings({
      boxes,
      scores: { 1: 2, 2: 1 },
      bestReactions: { 1: 210, 2: 185 },
      gameFormat: GameFormat.Team,
      sessionTeams: teams,
      boxAssignments: { 1: "team-2", 2: "team-1" },
      t: mockT,
    });

    expect(standings).toHaveLength(2);
    expect(standings[0]).toMatchObject({
      key: "team-team-2",
      label: "Blue Bears",
      color: "#06b6d4",
      score: 2,
      bestReaction: 210,
    });
    expect(standings[1]).toMatchObject({
      key: "team-team-1",
      label: "Red Wolves",
      color: "#ef4444",
      score: 1,
      bestReaction: 185,
    });
  });

  it("aggregates multiple boxes assigned to the same team", () => {
    const standings = buildFastestFingerStandings({
      boxes,
      scores: { 1: 1, 3: 2, 2: 1 },
      bestReactions: { 1: 250, 3: 190, 2: 200 },
      gameFormat: GameFormat.Team,
      sessionTeams: teams,
      boxAssignments: { 1: "team-1", 3: "team-1", 2: "team-2" },
      t: mockT,
    });

    expect(standings[0]).toMatchObject({
      label: "Red Wolves",
      score: 3,
      bestReaction: 190,
    });
  });

  it("shows Player N labels in Solo format", () => {
    const standings = buildFastestFingerStandings({
      boxes: boxes.slice(0, 2),
      scores: { 2: 1 },
      bestReactions: { 2: 175 },
      gameFormat: GameFormat.Solo,
      sessionTeams: teams,
      boxAssignments: { 1: "team-1", 2: "team-2" },
      t: mockT,
    });

    expect(standings.map((s) => s.label)).toEqual(["Player 2", "Player 1"]);
    expect(standings[0]?.color).toBe("#ef4444");
  });

  it("resolves assigned team label and color for individual box display", () => {
    const firstBox = boxes[0]!;
    const display = resolveFastestFingerBoxDisplay({
      box: firstBox,
      ordinal: 1,
      gameFormat: GameFormat.Team,
      sessionTeams: teams,
      boxAssignments: { 1: "team-1" },
      t: mockT,
    });

    expect(display.label).toBe("Red Wolves");
    expect(display.color).toBe("#ef4444");
  });
});
