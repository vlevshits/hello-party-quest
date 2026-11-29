import { describe, it, expect } from "vitest";
import { getAssignmentMode, getButtonDisplayLabel } from "@/modes/config";
import { getBilingualText } from "@/modes/types";
import { getTranslation } from "@/hooks/useI18n";
import { BoxEventStatus, ButtonAssignmentMode, GameFormat, LanguageCode, OperatingMode, QuizInputMode, QuizScoringMode } from "@/types/enums";

describe("getAssignmentMode", () => {
  it.each([
    [OperatingMode.Simple, GameFormat.Solo, ButtonAssignmentMode.DirectEmulation],
    [OperatingMode.Simple, GameFormat.Team, ButtonAssignmentMode.DirectEmulation],
    [OperatingMode.FirstWin, GameFormat.Solo, ButtonAssignmentMode.SoloIndividual],
    [OperatingMode.FirstWin, GameFormat.Team, ButtonAssignmentMode.DedicatedPerTeam],
    [OperatingMode.PressAll, GameFormat.Solo, ButtonAssignmentMode.SoloIndividual],
    [OperatingMode.PressAll, GameFormat.Team, ButtonAssignmentMode.SharedTeamRotation],
    [OperatingMode.ColorMatch, GameFormat.Solo, ButtonAssignmentMode.SoloIndividual],
    [OperatingMode.ColorMatch, GameFormat.Team, ButtonAssignmentMode.SharedTeamRotation],
    [OperatingMode.Simon, GameFormat.Solo, ButtonAssignmentMode.SoloIndividual],
    [OperatingMode.Simon, GameFormat.Team, ButtonAssignmentMode.SharedTeamRotation],
    [OperatingMode.HotPotato, GameFormat.Solo, ButtonAssignmentMode.SoloIndividual],
    [OperatingMode.HotPotato, GameFormat.Team, ButtonAssignmentMode.SoloIndividual],
    [OperatingMode.FastestFinger, GameFormat.Solo, ButtonAssignmentMode.SoloIndividual],
    [OperatingMode.FastestFinger, GameFormat.Team, ButtonAssignmentMode.DedicatedPerTeam],
    [OperatingMode.WhackMole, GameFormat.Solo, ButtonAssignmentMode.SoloIndividual],
    [OperatingMode.WhackMole, GameFormat.Team, ButtonAssignmentMode.SharedTeamRotation],
    [OperatingMode.Elimination, GameFormat.Solo, ButtonAssignmentMode.SoloIndividual],
    [OperatingMode.Elimination, GameFormat.Team, ButtonAssignmentMode.DedicatedPerTeam],
    [OperatingMode.GuessMovie, GameFormat.Solo, ButtonAssignmentMode.DedicatedPerTeam],
    [OperatingMode.GuessMovie, GameFormat.Team, ButtonAssignmentMode.DedicatedPerTeam],
    [OperatingMode.GuessPicture, GameFormat.Solo, ButtonAssignmentMode.DedicatedPerTeam],
    [OperatingMode.GuessPicture, GameFormat.Team, ButtonAssignmentMode.DedicatedPerTeam],
  ])("maps mode %s + format %s -> %s", (mode, format, expected) => {
    expect(getAssignmentMode(mode, format)).toBe(expected);
  });

  it("falls back to DirectEmulation for unknown modes", () => {
    expect(getAssignmentMode(999 as OperatingMode, GameFormat.Solo)).toBe(
      ButtonAssignmentMode.DirectEmulation
    );
  });

  it("resolves OperatingMode.Quiz dynamically by quizInputMode, scoringMode, and pointsEnabled regardless of gameFormat", () => {
    expect(
      getAssignmentMode(OperatingMode.Quiz, GameFormat.Team, QuizInputMode.BuzzerRun, QuizScoringMode.Teams, true)
    ).toBe(ButtonAssignmentMode.DedicatedPerTeam);
    expect(
      getAssignmentMode(OperatingMode.Quiz, GameFormat.Solo, QuizInputMode.BuzzerRun, QuizScoringMode.Teams, true)
    ).toBe(ButtonAssignmentMode.DedicatedPerTeam);
    expect(
      getAssignmentMode(OperatingMode.Quiz, GameFormat.Team, QuizInputMode.BuzzerRun, QuizScoringMode.SharedScore, true)
    ).toBe(ButtonAssignmentMode.SoloIndividual);
    expect(
      getAssignmentMode(OperatingMode.Quiz, GameFormat.Solo, QuizInputMode.BuzzerRun, QuizScoringMode.SharedScore, false)
    ).toBe(ButtonAssignmentMode.DedicatedPerTeam);

    expect(
      getAssignmentMode(OperatingMode.Quiz, GameFormat.Team, QuizInputMode.Choice, QuizScoringMode.Teams, true)
    ).toBe(ButtonAssignmentMode.SharedTeamRotation);
    expect(
      getAssignmentMode(OperatingMode.Quiz, GameFormat.Solo, QuizInputMode.Choice, QuizScoringMode.Teams, true)
    ).toBe(ButtonAssignmentMode.SharedTeamRotation);
    expect(
      getAssignmentMode(OperatingMode.Quiz, GameFormat.Team, QuizInputMode.Choice, QuizScoringMode.SharedScore, true)
    ).toBe(ButtonAssignmentMode.SoloIndividual);
    expect(
      getAssignmentMode(OperatingMode.Quiz, GameFormat.Team, QuizInputMode.Choice, QuizScoringMode.Teams, false)
    ).toBe(ButtonAssignmentMode.SoloIndividual);
  });
});

describe("getBilingualText", () => {
  it("prefers Russian text when language is ru", () => {
    expect(getBilingualText("Matrix", "Матрица", LanguageCode.Ru)).toBe("Матрица");
  });

  it("prefers English text when language is en", () => {
    expect(getBilingualText("Matrix", "Матрица", LanguageCode.En)).toBe("Matrix");
  });

  it("falls back to the other language when preferred text is missing", () => {
    expect(getBilingualText("Matrix", undefined, LanguageCode.Ru)).toBe("Matrix");
    expect(getBilingualText(undefined, "Матрица", LanguageCode.En)).toBe("Матрица");
  });

  it("returns empty string when both texts are missing", () => {
    expect(getBilingualText(undefined, undefined, LanguageCode.En)).toBe("");
    expect(getBilingualText("", "", LanguageCode.Ru)).toBe("");
  });
});

describe("getButtonDisplayLabel", () => {
  const ruT = ((key: Parameters<typeof getTranslation>[1]) =>
    getTranslation(LanguageCode.Ru, key)) as Parameters<typeof getButtonDisplayLabel>[0]["t"];
  const enT = ((key: Parameters<typeof getTranslation>[1]) =>
    getTranslation(LanguageCode.En, key)) as Parameters<typeof getButtonDisplayLabel>[0]["t"];

  const baseBox = {
    id: 1,
    name: "Кнопка #1",
    color: "#38bdf8",
    isLocked: false,
    lastEvent: BoxEventStatus.Idle,
    lastEventTime: "",
  };

  it("formats default button label without extra space after #", () => {
    expect(
      getButtonDisplayLabel({
        box: baseBox,
        ordinal: 1,
        mode: OperatingMode.Simple,
        gameFormat: GameFormat.Solo,
        hotkey: "1",
        t: ruT,
      })
    ).toBe("Кнопка #1 (1)");

    expect(
      getButtonDisplayLabel({
        box: { ...baseBox, name: "Button #2" },
        ordinal: 2,
        mode: OperatingMode.Simple,
        gameFormat: GameFormat.Solo,
        t: enT,
      })
    ).toBe("Button #2");
  });

  it("applies custom name even if it starts with Кнопка # or Button #", () => {
    expect(
      getButtonDisplayLabel({
        box: { ...baseBox, name: "Кнопка #1 — Старт", hasCustomName: true },
        ordinal: 1,
        mode: OperatingMode.Simple,
        gameFormat: GameFormat.Solo,
        hotkey: "1",
        t: ruT,
      })
    ).toBe("Кнопка #1 — Старт");
  });

  it("adapts Quiz button labels for BuzzerRun (always team/unassigned even in Solo) and Choice", () => {
    const team = {
      id: "t1",
      name: "Alpha",
      color: "#ef4444",
      score: 0,
      isLockedOut: false,
      buttonKey: "KeyA",
    };

    expect(
      getButtonDisplayLabel({
        box: baseBox,
        ordinal: 1,
        mode: OperatingMode.Quiz,
        gameFormat: GameFormat.Team,
        quizInputMode: QuizInputMode.BuzzerRun,
        assignedTeam: team,
        t: enT,
      })
    ).toBe("Alpha");

    expect(
      getButtonDisplayLabel({
        box: baseBox,
        ordinal: 1,
        mode: OperatingMode.Quiz,
        gameFormat: GameFormat.Solo,
        quizInputMode: QuizInputMode.BuzzerRun,
        assignedTeam: null,
        t: enT,
      })
    ).toBe("Unassigned");

    expect(
      getButtonDisplayLabel({
        box: baseBox,
        ordinal: 1,
        mode: OperatingMode.Quiz,
        gameFormat: GameFormat.Team,
        quizInputMode: QuizInputMode.Choice,
        assignedTeam: team,
        t: enT,
      })
    ).toBe("Button #1");
  });
});
