import { describe, it, expect } from "vitest";
import { getAssignmentMode } from "@/modes/config";
import { getBilingualText } from "@/modes/types";
import { ButtonAssignmentMode, GameFormat, LanguageCode, OperatingMode } from "@/types/enums";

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
