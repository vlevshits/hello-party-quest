import { describe, expect, it } from "vitest";
import {
  applyStageScoresToTeams,
  buildRankedEntriesFromAttempts,
  buildStageLeaderboard,
  calculateGrandPrixPoints,
  calculateTriviaStagePoints,
  findTeamTurnIndex,
  getBoundedTurnIndex,
  getTeamForBoxFromList,
  pruneTeamFromAssignments,
  resolveAutoAssignBoxes,
  resolveBoxAssignment,
  rotateTurnNext,
  rotateTurnPrev,
} from "@/hooks/teams/teamReducers";
import { BoxEventStatus, ButtonBox } from "@/modes/types";
import { ScoringMode } from "@/types/enums";
import { Team } from "@/types/team";

function makeTeam(id: string, name: string, color: string, score = 0): Team {
  return {
    id,
    name,
    color,
    score,
    isLockedOut: false,
    buttonKey: `Key${name.charAt(0)}`,
    stats: { reactionTimes: [], roundWins: 0 },
    history: {},
  };
}

function makeBox(id: number, color = "#ffffff"): ButtonBox {
  return {
    id,
    name: `Button #${id}`,
    color,
    isLocked: false,
    lastEvent: BoxEventStatus.Idle,
    lastEventTime: "12:00:00",
    isOffline: false,
  };
}

describe("teamReducers — box-team assignment", () => {
  const teams = [
    makeTeam("t1", "Alpha", "#ff0000"),
    makeTeam("t2", "Beta", "#00ff00"),
    makeTeam("t3", "Gamma", "#0000ff"),
  ];
  const boxes = [makeBox(10), makeBox(20), makeBox(30)];

  const fourBoxes = [makeBox(10), makeBox(20), makeBox(30), makeBox(40)];

  it("enforces 1:1 uniqueness when reassigning a team to another box", () => {
    const initial: Record<number, string> = { 10: "t1", 20: "t2" };
    const result = resolveBoxAssignment(initial, 30, "t1", fourBoxes, teams);

    expect(result.nextAssignments[10]).toBeUndefined();
    expect(result.nextAssignments[30]).toBe("t1");
    expect(result.nextAssignments[20]).toBe("t2");
    expect(result.colorUpdates).toEqual([{ boxId: 30, color: "#ff0000" }]);
  });

  it("unassigns a box when teamId is null", () => {
    const initial: Record<number, string> = { 10: "t1", 20: "t2", 30: "t3" };
    const result = resolveBoxAssignment(initial, 30, null, fourBoxes, teams);

    expect(result.nextAssignments).toEqual({ 10: "t1", 20: "t2" });
    expect(result.colorUpdates).toEqual([]);
  });

  it("auto-binds the final unassigned box-team pair when exactly 1 of each remains", () => {
    const initial: Record<number, string> = { 10: "t1" };
    const result = resolveBoxAssignment(initial, 20, "t2", boxes, teams);

    expect(result.nextAssignments).toEqual({
      10: "t1",
      20: "t2",
      30: "t3",
    });
    expect(result.colorUpdates).toEqual([
      { boxId: 20, color: "#00ff00" },
      { boxId: 30, color: "#0000ff" },
    ]);
  });

  it("auto-assigns boxes sorted ascending by hardware id", () => {
    const unsortedBoxes = [makeBox(30), makeBox(10), makeBox(20)];
    const result = resolveAutoAssignBoxes(unsortedBoxes, teams);

    expect(result.nextAssignments).toEqual({
      10: "t1",
      20: "t2",
      30: "t3",
    });
    expect(result.colorUpdates).toEqual([
      { boxId: 10, color: "#ff0000" },
      { boxId: 20, color: "#00ff00" },
      { boxId: 30, color: "#0000ff" },
    ]);
  });

  it("prunes removed team from assignments and resolves team for box", () => {
    const assignments = { 10: "t1", 20: "t2", 30: "t3" };
    expect(pruneTeamFromAssignments(assignments, "t2")).toEqual({
      10: "t1",
      30: "t3",
    });
    expect(getTeamForBoxFromList(assignments, teams, 20)?.id).toBe("t2");
    expect(getTeamForBoxFromList(assignments, teams, 99)).toBeNull();
  });
});

describe("teamReducers — turn queue rotation", () => {
  const teams = [
    makeTeam("t1", "Alpha", "#ff0000"),
    makeTeam("t2", "Beta", "#00ff00"),
    makeTeam("t3", "Gamma", "#0000ff"),
  ];

  it("rotates forward and wraps around", () => {
    expect(rotateTurnNext(0, 3)).toBe(1);
    expect(rotateTurnNext(2, 3)).toBe(0);
    expect(rotateTurnNext(0, 0)).toBe(0);
  });

  it("rotates backward and wraps around", () => {
    expect(rotateTurnPrev(0, 3)).toBe(2);
    expect(rotateTurnPrev(2, 3)).toBe(1);
    expect(rotateTurnPrev(0, 0)).toBe(0);
  });

  it("bounds negative/overflow indices and finds team index by id", () => {
    expect(getBoundedTurnIndex(-1, 3)).toBe(2);
    expect(getBoundedTurnIndex(4, 3)).toBe(1);
    expect(getBoundedTurnIndex(2, 0)).toBe(0);
    expect(findTeamTurnIndex(teams, "t2")).toBe(1);
    expect(findTeamTurnIndex(teams, "missing")).toBe(-1);
  });
});

describe("teamReducers — Grand Prix (100/60/30/10) & Trivia (3/2/1) stage scoring", () => {
  it("awards Grand Prix 100/60/30/10 points by rank", () => {
    expect(calculateGrandPrixPoints(1)).toBe(100);
    expect(calculateGrandPrixPoints(2)).toBe(60);
    expect(calculateGrandPrixPoints(3)).toBe(30);
    expect(calculateGrandPrixPoints(4)).toBe(10);
    expect(calculateGrandPrixPoints(8)).toBe(10);
  });

  it("awards Trivia 3/2/1 stage points for top 3 and 0 below", () => {
    expect(calculateTriviaStagePoints(1)).toBe(3);
    expect(calculateTriviaStagePoints(2)).toBe(2);
    expect(calculateTriviaStagePoints(3)).toBe(1);
    expect(calculateTriviaStagePoints(4)).toBe(0);
  });

  it("ranks attempts by higher rawScore or lowerIsBetter sortMetric", () => {
    const higherBest = buildRankedEntriesFromAttempts([
      { teamId: "t1", rawScore: 15 },
      { teamId: "t2", rawScore: 40 },
      { teamId: "t3", rawScore: 25 },
    ]);
    expect(higherBest.map((e) => [e.teamId, e.rank])).toEqual([
      ["t2", 1],
      ["t3", 2],
      ["t1", 3],
    ]);

    const lowerBest = buildRankedEntriesFromAttempts([
      { teamId: "t1", rawScore: 10, sortMetric: 450, lowerIsBetter: true },
      { teamId: "t2", rawScore: 10, sortMetric: 210, lowerIsBetter: true },
    ]);
    expect(lowerBest.map((e) => [e.teamId, e.rank])).toEqual([
      ["t2", 1],
      ["t1", 2],
    ]);
  });

  it("builds Grand Prix vs Raw leaderboards and applies stage scores non-negatively", () => {
    const teams = [
      makeTeam("t1", "Alpha", "#ff0000", 50),
      makeTeam("t2", "Beta", "#00ff00", 20),
      makeTeam("t3", "Gamma", "#0000ff", 0),
      makeTeam("t4", "Delta", "#ffff00", 10),
    ];

    const entries = [
      { teamId: "t2", rank: 1, rawScore: 12 },
      { teamId: "t1", rank: 2, rawScore: 9 },
      { teamId: "t4", rank: 3, rawScore: 5 },
      { teamId: "t3", rank: 4, rawScore: 2 },
    ];

    const gpBoard = buildStageLeaderboard(entries, teams, ScoringMode.GrandPrixTiers);
    expect(gpBoard.map((e) => [e.teamId, e.stageScore, e.totalScore])).toEqual([
      ["t2", 100, 120],
      ["t1", 60, 110],
      ["t4", 30, 40],
      ["t3", 10, 10],
    ]);

    const rawBoard = buildStageLeaderboard(entries, teams, ScoringMode.Raw);
    expect(rawBoard.map((e) => [e.teamId, e.stageScore, e.totalScore])).toEqual([
      ["t2", 12, 32],
      ["t1", 9, 59],
      ["t4", 5, 15],
      ["t3", 2, 2],
    ]);

    const updatedTeams = applyStageScoresToTeams(teams, gpBoard);
    expect(updatedTeams.find((t) => t.id === "t2")?.score).toBe(120);
    expect(updatedTeams.find((t) => t.id === "t3")?.score).toBe(10);
  });
});
