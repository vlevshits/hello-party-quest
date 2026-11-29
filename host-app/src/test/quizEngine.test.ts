import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  areAnyUnlockedRespondersRemaining,
  buildDefaultQuizPrograms,
  buildOptionColors,
  computeQuizLeaderboard,
  computeRemainingTimerMs,
  evaluateChoiceSelection,
  getInitialStatusForSlide,
  getSlidePenalty,
  getSlidePoints,
  getSlideTimerMs,
  mapBoxesToOptions,
  resolveBuzzerPress,
  resolveChoicePress,
} from "@/modes/quiz";
import { getTranslation } from "@/hooks/useI18n";
import { createQuizHardwareSync } from "@/lib/quizHardwareSync";
import { serialReceiver } from "@/services/serialReceiver";
import type { ButtonBox, QuizOption, QuizQuestionSlide, Team } from "@/modes/types";
import {
  BoxEventStatus,
  ButtonAnimationMode,
  GameFormat,
  LanguageCode,
  QuizInputMode,
  QuizScoringMode,
  QuizSlideType,
  QuizStatus,
} from "@/types/enums";

function makeBox(id: number, overrides: Partial<ButtonBox> = {}): ButtonBox {
  return {
    id,
    name: `Box ${id}`,
    color: "#38bdf8",
    isLocked: false,
    lastEvent: BoxEventStatus.Idle,
    lastEventTime: "",
    ...overrides,
  };
}

function makeTeam(id: string, name: string, score: number, color = "#ff0000"): Team {
  return {
    id,
    name,
    color,
    score,
    isLockedOut: false,
    buttonKey: "KeyA",
  };
}

const sampleOptions: QuizOption[] = [
  { id: "opt-a", label: "A", isCorrect: false },
  { id: "opt-b", label: "B", isCorrect: true },
  { id: "opt-c", label: "C", isCorrect: false },
  { id: "opt-d", label: "D", isCorrect: true },
];

describe("Quiz pure engine", () => {
  it("maps active non-excluded online boxes in ascending box.id order to options 2..6", () => {
    const boxes = [
      makeBox(7),
      makeBox(2, { isExcluded: true }),
      makeBox(5),
      makeBox(1),
      makeBox(4, { isOffline: true }),
      makeBox(3),
      makeBox(9),
    ];

    const result = mapBoxesToOptions(boxes, sampleOptions);
    expect(result.mappedOptionBoxes).toEqual({
      "opt-a": 1,
      "opt-b": 3,
      "opt-c": 5,
      "opt-d": 7,
    });
    expect(result.boxIdToOptionId).toEqual({
      1: "opt-a",
      3: "opt-b",
      5: "opt-c",
      7: "opt-d",
    });
    expect(result.unmappedBoxIds).toEqual([9]);
    expect(result.isInsufficientBoxes).toBe(false);

    const few = mapBoxesToOptions([makeBox(1), makeBox(2)], sampleOptions);
    expect(few.isInsufficientBoxes).toBe(true);
    expect(few.mappedOptionBoxes).toEqual({ "opt-a": 1, "opt-b": 2 });
  });

  it("assigns distinct sequential option colors", () => {
    const colors = buildOptionColors(sampleOptions, ["#ff0000", "#00f5ff", "#ffe600", "#0044ff"]);
    expect(colors).toEqual({
      "opt-a": "#ff0000",
      "opt-b": "#00f5ff",
      "opt-c": "#ffe600",
      "opt-d": "#0044ff",
    });
  });

  it("handles BuzzerRun press resolution, lockouts, and reopen checks", () => {
    const teams = [makeTeam("t1", "Alpha", 0), makeTeam("t2", "Beta", 0)];
    const boxes = [makeBox(1), makeBox(2)];
    const assignments = { 1: "t1", 2: "t2" };

    expect(
      resolveBuzzerPress({
        status: QuizStatus.ShowQuestion,
        boxId: 1,
        gameFormat: GameFormat.Team,
        boxAssignments: assignments,
        sessionTeams: teams,
        lockedOutIds: [],
      })
    ).toEqual({ accepted: false, responderId: null });

    expect(
      resolveBuzzerPress({
        status: QuizStatus.InputOpen,
        boxId: 1,
        gameFormat: GameFormat.Team,
        boxAssignments: assignments,
        sessionTeams: teams,
        lockedOutIds: ["t1"],
      })
    ).toEqual({ accepted: false, responderId: null });

    expect(
      resolveBuzzerPress({
        status: QuizStatus.InputOpen,
        boxId: 2,
        gameFormat: GameFormat.Team,
        boxAssignments: assignments,
        sessionTeams: teams,
        lockedOutIds: ["t1"],
      })
    ).toEqual({ accepted: true, responderId: "t2" });

    expect(
      areAnyUnlockedRespondersRemaining({
        gameFormat: GameFormat.Team,
        sessionTeams: teams,
        boxAssignments: assignments,
        boxes,
        lockedOutIds: ["t1"],
      })
    ).toBe(true);

    expect(
      areAnyUnlockedRespondersRemaining({
        gameFormat: GameFormat.Team,
        sessionTeams: teams,
        boxAssignments: assignments,
        boxes,
        lockedOutIds: ["t1", "t2"],
      })
    ).toBe(false);

    expect(
      resolveBuzzerPress({
        status: QuizStatus.InputOpen,
        boxId: 3,
        gameFormat: GameFormat.Solo,
        boxAssignments: {},
        sessionTeams: [],
        lockedOutIds: [],
      })
    ).toEqual({ accepted: true, responderId: "box-3" });
  });

  it("handles Choice single-correct lock-in, multi-correct toggle & exact match, and allowSingleCorrectWin", () => {
    const singleSlide: QuizQuestionSlide = {
      id: "q-single",
      type: QuizSlideType.Question,
      prompt: "Single",
      options: [
        { id: "a", label: "A", isCorrect: false },
        { id: "b", label: "B", isCorrect: true },
      ],
    };

    const singleLock = resolveChoicePress({
      status: QuizStatus.InputOpen,
      slide: singleSlide,
      optionId: "a",
      selectedOptionIds: [],
    });
    expect(singleLock).toEqual({
      accepted: true,
      action: "lock_in",
      nextSelectedOptionIds: ["a"],
      nextStatus: QuizStatus.LockedIn,
    });
    expect(evaluateChoiceSelection(singleSlide, ["a"]).isCorrect).toBe(false);
    expect(evaluateChoiceSelection(singleSlide, ["b"]).isCorrect).toBe(true);

    const multiSlide: QuizQuestionSlide = {
      id: "q-multi",
      type: QuizSlideType.Question,
      prompt: "Multi",
      allowSingleCorrectWin: false,
      options: sampleOptions,
    };

    const toggleOn1 = resolveChoicePress({
      status: QuizStatus.InputOpen,
      slide: multiSlide,
      optionId: "opt-b",
      selectedOptionIds: [],
    });
    expect(toggleOn1).toEqual({
      accepted: true,
      action: "toggle",
      nextSelectedOptionIds: ["opt-b"],
      nextStatus: QuizStatus.InputOpen,
    });

    const toggleOn2 = resolveChoicePress({
      status: QuizStatus.InputOpen,
      slide: multiSlide,
      optionId: "opt-d",
      selectedOptionIds: toggleOn1.nextSelectedOptionIds,
    });
    expect(toggleOn2.nextSelectedOptionIds).toEqual(["opt-b", "opt-d"]);
    expect(evaluateChoiceSelection(multiSlide, ["opt-b"]).isCorrect).toBe(false);
    expect(evaluateChoiceSelection(multiSlide, ["opt-b", "opt-d"]).isCorrect).toBe(true);
    expect(evaluateChoiceSelection(multiSlide, ["opt-a", "opt-b", "opt-d"]).isCorrect).toBe(false);

    const toggleOff = resolveChoicePress({
      status: QuizStatus.InputOpen,
      slide: multiSlide,
      optionId: "opt-b",
      selectedOptionIds: toggleOn2.nextSelectedOptionIds,
    });
    expect(toggleOff.nextSelectedOptionIds).toEqual(["opt-d"]);

    const anyWinSlide: QuizQuestionSlide = {
      ...multiSlide,
      allowSingleCorrectWin: true,
    };
    const anyWinLock = resolveChoicePress({
      status: QuizStatus.InputOpen,
      slide: anyWinSlide,
      optionId: "opt-b",
      selectedOptionIds: [],
    });
    expect(anyWinLock).toEqual({
      accepted: true,
      action: "lock_in",
      nextSelectedOptionIds: ["opt-b"],
      nextStatus: QuizStatus.LockedIn,
    });
    expect(evaluateChoiceSelection(anyWinSlide, ["opt-b"]).isCorrect).toBe(true);
    expect(evaluateChoiceSelection(anyWinSlide, ["opt-a"]).isCorrect).toBe(false);
  });

  it("computes monotonic remaining timer ms cleanly", () => {
    expect(computeRemainingTimerMs(15000, null, 100000)).toBe(15000);
    expect(computeRemainingTimerMs(15000, 100000, 104250)).toBe(10750);
    expect(computeRemainingTimerMs(15000, 100000, 125000)).toBe(0);
  });

  it("computes Team leaderboard rankings with ties and returns empty in SharedScore mode", () => {
    const teams = [
      makeTeam("t1", "Alpha", 200, "#ff0000"),
      makeTeam("t2", "Beta", 300, "#00ff00"),
      makeTeam("t3", "Gamma", 200, "#0000ff"),
    ];
    const teamBoard = computeQuizLeaderboard(QuizScoringMode.Teams, teams);
    expect(teamBoard).toEqual([
      { id: "t2", name: "Beta", color: "#00ff00", score: 300, rank: 1 },
      { id: "t1", name: "Alpha", color: "#ff0000", score: 200, rank: 2 },
      { id: "t3", name: "Gamma", color: "#0000ff", score: 200, rank: 2 },
    ]);

    expect(computeQuizLeaderboard(QuizScoringMode.SharedScore, teams)).toEqual([]);
  });

  it("builds 2 offline-capable built-in demo programs and resolves initial slide statuses", () => {
    const enT = ((key: Parameters<typeof getTranslation>[1]) =>
      getTranslation(LanguageCode.En, key)) as Parameters<typeof buildDefaultQuizPrograms>[0];
    const demos = buildDefaultQuizPrograms(enT);
    expect(demos).toHaveLength(2);
    expect(demos[0]?.id).toBe("builtin-quiz-buzzer-demo");
    expect(demos[0]?.inputMode).toBe(QuizInputMode.BuzzerRun);
    expect(demos[1]?.id).toBe("builtin-quiz-choice-demo");
    expect(demos[1]?.inputMode).toBe(QuizInputMode.Choice);
    expect(getInitialStatusForSlide(demos[0]?.slides[0] ?? null)).toBe(QuizStatus.InfoSlide);
    expect(getInitialStatusForSlide(demos[0]?.slides[1] ?? null)).toBe(QuizStatus.ShowQuestion);
    expect(getInitialStatusForSlide(demos[0]?.slides[1] ?? null, true)).toBe(QuizStatus.InputOpen);
    expect(getInitialStatusForSlide(null)).toBe(QuizStatus.Idle);
  });

  it("returns 0 for points, penalty, and timer when disabled at program level", () => {
    const enT = ((key: Parameters<typeof getTranslation>[1]) =>
      getTranslation(LanguageCode.En, key)) as Parameters<typeof buildDefaultQuizPrograms>[0];
    const baseProgram = buildDefaultQuizPrograms(enT)[0]!;
    const questionSlide: QuizQuestionSlide = {
      id: "q-x",
      type: QuizSlideType.Question,
      prompt: "Question",
      points: 250,
      penaltyPoints: 75,
      timerSeconds: 30,
    };

    expect(getSlidePoints(questionSlide, baseProgram)).toBe(250);
    expect(getSlidePenalty(questionSlide, baseProgram)).toBe(75);
    expect(getSlideTimerMs(questionSlide, baseProgram)).toBe(30000);

    const disabledProgram = {
      ...baseProgram,
      pointsEnabled: false,
      timerEnabled: false,
    };
    expect(getSlidePoints(questionSlide, disabledProgram)).toBe(0);
    expect(getSlidePenalty(questionSlide, disabledProgram)).toBe(0);
    expect(getSlideTimerMs(questionSlide, disabledProgram)).toBe(0);
  });
});

describe("quizHardwareSync Mode 11 choreography", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("diffs Choice LEDs, uses SET_COLOR on multi-select toggle, and calls reapplyStandbyColors on reset", async () => {
    const configBoxSpy = vi.spyOn(serialReceiver, "configBox").mockResolvedValue();
    const setColorSpy = vi.spyOn(serialReceiver, "setColor").mockResolvedValue();
    const restoreSpy = vi.spyOn(serialReceiver, "restoreStandby").mockResolvedValue();
    const reapplyStandby = vi.fn().mockResolvedValue(undefined);

    const hw = createQuizHardwareSync();
    const boxes = [makeBox(1), makeBox(2)];
    const mappedOptionBoxes = { "opt-a": 1, "opt-b": 2 };
    const optionColors = { "opt-a": "#ff0000", "opt-b": "#0000ff" };

    await hw.syncChoiceQuestion({
      boxes,
      mappedOptionBoxes,
      optionColors,
      selectedOptionIds: [],
      isOpen: true,
    });
    expect(configBoxSpy).toHaveBeenCalledTimes(2);
    expect(configBoxSpy).toHaveBeenCalledWith(1, 255, 0, 0, ButtonAnimationMode.Breathing, false);
    expect(configBoxSpy).toHaveBeenCalledWith(2, 0, 0, 255, ButtonAnimationMode.Breathing, false);

    // Identical state is skipped by per-box diffing
    await hw.syncChoiceQuestion({
      boxes,
      mappedOptionBoxes,
      optionColors,
      selectedOptionIds: [],
      isOpen: true,
    });
    expect(configBoxSpy).toHaveBeenCalledTimes(2);

    // Multi-select toggle uses SET_COLOR (preserves NVS standby)
    await hw.toggleChoiceMultiSelect({
      boxId: 1,
      optionHex: "#ff0000",
      isSelected: true,
    });
    expect(setColorSpy).toHaveBeenCalledWith(1, 255, 0, 0, ButtonAnimationMode.Still);

    await hw.syncResetToStandby(reapplyStandby);
    expect(restoreSpy).toHaveBeenCalledTimes(1);
    expect(reapplyStandby).toHaveBeenCalledTimes(1);
  });

  it("orchestrates BuzzerRun LEDs across InfoSlide, ShowQuestion, InputOpen, Buzzed, TimeUp, and RevealAnswer", async () => {
    const configAllSpy = vi.spyOn(serialReceiver, "configAll").mockResolvedValue();
    const configBoxSpy = vi.spyOn(serialReceiver, "configBox").mockResolvedValue();
    const highlightSpy = vi.spyOn(serialReceiver, "highlightWinner").mockResolvedValue();
    const lockAllSpy = vi.spyOn(serialReceiver, "lockAll").mockResolvedValue();

    const hw = createQuizHardwareSync();
    const boxes = [makeBox(1), makeBox(2)];
    const teams = [
      makeTeam("t1", "Alpha", 0, "#ff0000"),
      makeTeam("t2", "Beta", 0, "#00ff00"),
    ];
    const boxAssignments = { 1: "t1", 2: "t2" };

    await hw.syncInfoSlide(boxes);
    expect(configAllSpy).toHaveBeenCalledWith(30, 41, 82, ButtonAnimationMode.Breathing, true);

    await hw.syncBuzzerQuestion({
      boxes,
      boxAssignments,
      sessionTeams: teams,
      gameFormat: GameFormat.Team,
      lockedOutIds: [],
      isOpen: false,
    });
    expect(configBoxSpy).toHaveBeenCalledWith(1, 255, 0, 0, ButtonAnimationMode.Still, true);
    expect(configBoxSpy).toHaveBeenCalledWith(2, 0, 255, 0, ButtonAnimationMode.Still, true);

    await hw.syncBuzzerQuestion({
      boxes,
      boxAssignments,
      sessionTeams: teams,
      gameFormat: GameFormat.Team,
      lockedOutIds: ["t1"],
      isOpen: true,
    });
    expect(configBoxSpy).toHaveBeenCalledWith(1, 0, 0, 0, ButtonAnimationMode.Still, true);
    expect(configBoxSpy).toHaveBeenCalledWith(2, 0, 255, 0, ButtonAnimationMode.Breathing, false);

    await hw.syncBuzzedOrLockedIn({ winnerBoxId: 2, hexColor: "#00ff00" });
    expect(highlightSpy).toHaveBeenCalledWith(2, 0, 255, 0);

    await hw.syncTimeUp();
    expect(lockAllSpy).toHaveBeenCalledTimes(1);

    await hw.syncRevealAnswer({
      boxes,
      winningBoxId: 2,
      isCorrect: true,
      isChoiceMode: false,
    });
    expect(configBoxSpy).toHaveBeenCalledWith(2, 0, 255, 0, ButtonAnimationMode.Pulse, true);
    expect(configBoxSpy).toHaveBeenCalledWith(1, 0, 0, 0, ButtonAnimationMode.Still, true);
  });
});
