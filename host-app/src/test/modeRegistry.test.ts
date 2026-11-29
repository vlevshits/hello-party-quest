import { describe, it, expect } from "vitest";
import { MODE_METADATA_CONFIG } from "@/modes/config";
import { MODE_REGISTRY } from "@/modes/registry";
import type { ProjectorSnapshot } from "@/modes/types";
import {
  ButtonAssignmentMode,
  BoxEventStatus,
  FastestFingerPhase,
  GameFormat,
  OperatingMode,
  QuizInputMode,
  QuizScoringMode,
  QuizSlideType,
  QuizStatus,
  RoundResult,
  RoundStatus,
  SimonPhase,
} from "@/types/enums";

const ALL_MODES = Object.values(OperatingMode).filter(
  (value): value is OperatingMode => typeof value === "number"
);

describe("MODE_REGISTRY", () => {
  it("contains an entry for every OperatingMode enum value", () => {
    expect(ALL_MODES.length).toBe(12);
    for (const mode of ALL_MODES) {
      expect(MODE_REGISTRY[mode]).toBeDefined();
      expect(MODE_REGISTRY[mode].id).toBe(mode);
    }
  });

  it("links each mode's meta from MODE_METADATA_CONFIG with border and glow styles", () => {
    for (const mode of ALL_MODES) {
      const entry = MODE_REGISTRY[mode];
      expect(entry.meta).toBe(MODE_METADATA_CONFIG[mode]);
      expect(entry.meta.border.trim().length).toBeGreaterThan(0);
      expect(entry.meta.glow.trim().length).toBeGreaterThan(0);
    }
  });

  it("defines lazy Admin and Presenter components for every mode", () => {
    for (const mode of ALL_MODES) {
      const entry = MODE_REGISTRY[mode];
      expect(entry.Admin).toBeDefined();
      expect(entry.Presenter).toBeDefined();
    }
  });

  it("selectProjectorSlice returns presenter props for every mode", () => {
    const sampleBoxes = [
      {
        id: 1,
        name: "Box 1",
        color: "#ff0000",
        isLocked: false,
        lastEvent: BoxEventStatus.Idle,
        lastEventTime: "12:00:00",
      },
    ];

    const snapshot: ProjectorSnapshot = {
      mode: OperatingMode.Simple,
      boxes: sampleBoxes,
      isConnected: true,
      isConnecting: false,
      gameState: {
        v: 2,
        common: {
          roundStatus: RoundStatus.Active,
          winnerId: 1,
          timers: { 1: 123 },
          boxColors: { 1: "#00ff00" },
          roundResult: RoundResult.Success,
        },
        simon: {
          sequence: [1, 2],
          currentStep: 1,
          phase: SimonPhase.Player,
          round: 3,
        },
        hotPotato: { hotBoxId: 1 },
        fastestFinger: {
          phase: FastestFingerPhase.Active,
          disqualified: [2],
          reactionMs: 250,
          currentRound: 2,
          roundsLimit: 5,
          scores: { 1: 10 },
          bestReactions: { 1: 210 },
        },
        whackMole: {
          moleBoxId: 1,
          score: 4,
          misses: 1,
          scoreLimit: 10,
          timeLimit: 60,
          timeRemaining: 45,
        },
        elimination: {
          pressTimestamps: { 1: 100 },
          eliminatedIds: [2],
          round: 2,
          winnerId: 1,
        },
        colorMatch: {
          targetBoxId: 1,
          currentRound: 2,
          roundsLimit: 5,
          score: 2,
          misses: 0,
        },
        quiz: {
          programId: "prog-1",
          programTitle: "Sample Quiz",
          inputMode: QuizInputMode.Choice,
          scoringMode: QuizScoringMode.Teams,
          pointsEnabled: true,
          timerEnabled: true,
          sharedScore: 0,
          status: QuizStatus.ShowQuestion,
          slideIndex: 0,
          totalSlides: 3,
          currentSlide: {
            id: "s-1",
            type: QuizSlideType.Question,
            prompt: "Question 1",
          },
          optionsVisible: true,
          mappedOptionBoxes: {},
          optionColors: {},
          selectedOptionIds: [],
          buzzedTeamId: null,
          lockedOutIds: [],
          timerDurationMs: 20000,
          timerRemainingMs: 20000,
          timerAnchorAt: null,
          playback: null,
          showLeaderboard: false,
          isLastSlideCorrect: null,
          podiumEntries: [],
        },
        assignmentMode: ButtonAssignmentMode.DedicatedPerTeam,
        boxAssignments: { 1: "team-1" },
        sessionTeams: [],
        gameFormat: GameFormat.Team,
      },
    };

    for (const mode of ALL_MODES) {
      const entry = MODE_REGISTRY[mode];
      expect(typeof entry.selectProjectorSlice).toBe("function");
      const slice = entry.selectProjectorSlice({ ...snapshot, mode });
      expect(slice).toBeDefined();
      expect(slice.boxes).toBe(sampleBoxes);
    }

    expect(MODE_REGISTRY[OperatingMode.Simon].selectProjectorSlice(snapshot)).toMatchObject({
      roundStatus: RoundStatus.Active,
      simonSequence: [1, 2],
      simonCurrentStep: 1,
      simonPhase: SimonPhase.Player,
      simonRound: 3,
    });
    expect(MODE_REGISTRY[OperatingMode.WhackMole].selectProjectorSlice(snapshot)).toMatchObject({
      moleBoxId: 1,
      moleScore: 4,
      moleMisses: 1,
      moleScoreLimit: 10,
      moleTimeLimit: 60,
      moleTimeRemaining: 45,
    });
    expect(MODE_REGISTRY[OperatingMode.FastestFinger].selectProjectorSlice(snapshot)).toMatchObject({
      ffPhase: FastestFingerPhase.Active,
      ffDisqualified: [2],
      ffReactionMs: 250,
      currentRound: 2,
      roundsLimit: 5,
    });
    expect(MODE_REGISTRY[OperatingMode.ColorMatch].selectProjectorSlice(snapshot)).toMatchObject({
      targetBoxId: 1,
      currentRound: 2,
      roundsLimit: 5,
      score: 2,
      misses: 0,
    });
    expect(MODE_REGISTRY[OperatingMode.Quiz].selectProjectorSlice(snapshot)).toMatchObject({
      boxes: sampleBoxes,
      quizState: {
        programId: "prog-1",
        programTitle: "Sample Quiz",
        inputMode: QuizInputMode.Choice,
        status: QuizStatus.ShowQuestion,
      },
    });
  });
});
