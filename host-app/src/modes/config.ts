import {
  OperatingMode,
  ButtonAssignmentMode,
  GameFormat,
  QuizInputMode,
  QuizScoringMode,
} from "../types/enums";
import type { TranslateFn, TranslationKey } from "../hooks/useI18n";

export const DEFAULT_BOX_COLOR_HEX = "#38bdf8";
export const DEFAULT_SIMON_COLOR_HEX = "#8b5cf6";
export const DEFAULT_FASTEST_FINGER_COLOR_HEX = "#eab308";
export const DEFAULT_TARGET_COLOR_HEX = "#ef4444";
export const DEFAULT_TEAM_COLOR_HEX = "#3b82f6";

export function hexToRgb(hex: string, fallback = { r: 56, g: 189, b: 248 }): { r: number; g: number; b: number } {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!match || !match[1] || !match[2] || !match[3]) return fallback;
  return {
    r: parseInt(match[1], 16),
    g: parseInt(match[2], 16),
    b: parseInt(match[3], 16),
  };
}

export interface ModeMetadata {
  id: OperatingMode;
  nameKey: TranslationKey;
  descKey: TranslationKey;
  supportsTeamMode: boolean;
  supportsSoloMode: boolean;
  defaultFormat: GameFormat;
  assignmentStrategy: {
    [GameFormat.Solo]: ButtonAssignmentMode;
    [GameFormat.Team]: ButtonAssignmentMode;
  };
  border: string;
  glow: string;
}

export const MODE_METADATA_CONFIG: Record<OperatingMode, ModeMetadata> = {
  [OperatingMode.Simple]: {
    id: OperatingMode.Simple,
    nameKey: "modeSimple",
    descKey: "modeSimpleDesc",
    supportsTeamMode: false,
    supportsSoloMode: true,
    defaultFormat: GameFormat.Solo,
    assignmentStrategy: {
      [GameFormat.Solo]: ButtonAssignmentMode.DirectEmulation,
      [GameFormat.Team]: ButtonAssignmentMode.DirectEmulation,
    },
    border: "border-amber-500/40 dark:border-amber-500/30 hover:border-amber-500/60 dark:hover:border-amber-500/50",
    glow: "shadow-amber-500/10 dark:shadow-amber-950/20",
  },
  [OperatingMode.FirstWin]: {
    id: OperatingMode.FirstWin,
    nameKey: "modeFirstWin",
    descKey: "modeFirstWinDesc",
    supportsTeamMode: true,
    supportsSoloMode: true,
    defaultFormat: GameFormat.Team,
    assignmentStrategy: {
      [GameFormat.Solo]: ButtonAssignmentMode.SoloIndividual,
      [GameFormat.Team]: ButtonAssignmentMode.DedicatedPerTeam,
    },
    border: "border-green-500/40 dark:border-green-500/30 hover:border-green-500/60 dark:hover:border-green-500/50",
    glow: "shadow-green-500/10 dark:shadow-green-950/20",
  },
  [OperatingMode.PressAll]: {
    id: OperatingMode.PressAll,
    nameKey: "modePressAll",
    descKey: "modePressAllDesc",
    supportsTeamMode: true,
    supportsSoloMode: true,
    defaultFormat: GameFormat.Solo,
    assignmentStrategy: {
      [GameFormat.Solo]: ButtonAssignmentMode.SoloIndividual,
      [GameFormat.Team]: ButtonAssignmentMode.SharedTeamRotation,
    },
    border: "border-sky-500/40 dark:border-sky-500/30 hover:border-sky-500/60 dark:hover:border-sky-500/50",
    glow: "shadow-sky-500/10 dark:shadow-sky-950/20",
  },
  [OperatingMode.ColorMatch]: {
    id: OperatingMode.ColorMatch,
    nameKey: "modeColorMatch",
    descKey: "modeColorMatchDesc",
    supportsTeamMode: true,
    supportsSoloMode: true,
    defaultFormat: GameFormat.Solo,
    assignmentStrategy: {
      [GameFormat.Solo]: ButtonAssignmentMode.SoloIndividual,
      [GameFormat.Team]: ButtonAssignmentMode.SharedTeamRotation,
    },
    border: "border-pink-500/40 dark:border-pink-500/30 hover:border-pink-500/60 dark:hover:border-pink-500/50",
    glow: "shadow-pink-500/10 dark:shadow-pink-950/20",
  },
  [OperatingMode.Simon]: {
    id: OperatingMode.Simon,
    nameKey: "modeSimon",
    descKey: "modeSimonDesc",
    supportsTeamMode: true,
    supportsSoloMode: true,
    defaultFormat: GameFormat.Solo,
    assignmentStrategy: {
      [GameFormat.Solo]: ButtonAssignmentMode.SoloIndividual,
      [GameFormat.Team]: ButtonAssignmentMode.SharedTeamRotation,
    },
    border: "border-violet-500/40 dark:border-violet-500/30 hover:border-violet-500/60 dark:hover:border-violet-500/50",
    glow: "shadow-violet-500/10 dark:shadow-violet-950/20",
  },
  [OperatingMode.HotPotato]: {
    id: OperatingMode.HotPotato,
    nameKey: "modeHotPotato",
    descKey: "modeHotPotatoDesc",
    supportsTeamMode: true,
    supportsSoloMode: true,
    defaultFormat: GameFormat.Solo,
    assignmentStrategy: {
      [GameFormat.Solo]: ButtonAssignmentMode.SoloIndividual,
      [GameFormat.Team]: ButtonAssignmentMode.SoloIndividual,
    },
    border: "border-orange-500/40 dark:border-orange-500/30 hover:border-orange-500/60 dark:hover:border-orange-500/50",
    glow: "shadow-orange-500/10 dark:shadow-orange-950/20",
  },
  [OperatingMode.FastestFinger]: {
    id: OperatingMode.FastestFinger,
    nameKey: "modeFastestFinger",
    descKey: "modeFastestFingerDesc",
    supportsTeamMode: true,
    supportsSoloMode: true,
    defaultFormat: GameFormat.Team,
    assignmentStrategy: {
      [GameFormat.Solo]: ButtonAssignmentMode.SoloIndividual,
      [GameFormat.Team]: ButtonAssignmentMode.DedicatedPerTeam,
    },
    border: "border-yellow-500/40 dark:border-yellow-500/30 hover:border-yellow-500/60 dark:hover:border-yellow-500/50",
    glow: "shadow-yellow-500/10 dark:shadow-yellow-950/20",
  },
  [OperatingMode.WhackMole]: {
    id: OperatingMode.WhackMole,
    nameKey: "modeWhackMole",
    descKey: "modeWhackMoleDesc",
    supportsTeamMode: true,
    supportsSoloMode: true,
    defaultFormat: GameFormat.Solo,
    assignmentStrategy: {
      [GameFormat.Solo]: ButtonAssignmentMode.SoloIndividual,
      [GameFormat.Team]: ButtonAssignmentMode.SharedTeamRotation,
    },
    border: "border-emerald-500/40 dark:border-emerald-500/30 hover:border-emerald-500/60 dark:hover:border-emerald-500/50",
    glow: "shadow-emerald-500/10 dark:shadow-emerald-950/20",
  },
  [OperatingMode.Elimination]: {
    id: OperatingMode.Elimination,
    nameKey: "modeElimination",
    descKey: "modeEliminationDesc",
    supportsTeamMode: true,
    supportsSoloMode: true,
    defaultFormat: GameFormat.Team,
    assignmentStrategy: {
      [GameFormat.Solo]: ButtonAssignmentMode.SoloIndividual,
      [GameFormat.Team]: ButtonAssignmentMode.DedicatedPerTeam,
    },
    border: "border-red-500/40 dark:border-red-500/30 hover:border-red-500/60 dark:hover:border-red-500/50",
    glow: "shadow-red-500/10 dark:shadow-red-950/20",
  },
  [OperatingMode.GuessMovie]: {
    id: OperatingMode.GuessMovie,
    nameKey: "modeGuessMovie",
    descKey: "modeGuessMovieDesc",
    supportsTeamMode: true,
    supportsSoloMode: false,
    defaultFormat: GameFormat.Team,
    assignmentStrategy: {
      [GameFormat.Solo]: ButtonAssignmentMode.DedicatedPerTeam,
      [GameFormat.Team]: ButtonAssignmentMode.DedicatedPerTeam,
    },
    border: "border-rose-500/40 dark:border-rose-500/30 hover:border-rose-500/60 dark:hover:border-rose-500/50",
    glow: "shadow-rose-500/10 dark:shadow-rose-950/20",
  },
  [OperatingMode.GuessPicture]: {
    id: OperatingMode.GuessPicture,
    nameKey: "modeGuessPicture",
    descKey: "modeGuessPictureDesc",
    supportsTeamMode: true,
    supportsSoloMode: false,
    defaultFormat: GameFormat.Team,
    assignmentStrategy: {
      [GameFormat.Solo]: ButtonAssignmentMode.DedicatedPerTeam,
      [GameFormat.Team]: ButtonAssignmentMode.DedicatedPerTeam,
    },
    border: "border-cyan-500/40 dark:border-cyan-500/30 hover:border-cyan-500/60 dark:hover:border-cyan-500/50",
    glow: "shadow-cyan-500/10 dark:shadow-cyan-950/20",
  },
  [OperatingMode.Quiz]: {
    id: OperatingMode.Quiz,
    nameKey: "modeQuiz",
    descKey: "modeQuizDesc",
    supportsTeamMode: true,
    supportsSoloMode: true,
    defaultFormat: GameFormat.Team,
    assignmentStrategy: {
      [GameFormat.Solo]: ButtonAssignmentMode.SoloIndividual,
      [GameFormat.Team]: ButtonAssignmentMode.DedicatedPerTeam,
    },
    border: "border-indigo-500/40 dark:border-indigo-500/30 hover:border-indigo-500/60 dark:hover:border-indigo-500/50",
    glow: "shadow-indigo-500/10 dark:shadow-indigo-950/20",
  },
};

import { ButtonBox, Team } from "./types";

export interface ButtonDisplayLabelOptions {
  box: ButtonBox;
  ordinal: number;
  mode: OperatingMode;
  gameFormat: GameFormat;
  quizInputMode?: QuizInputMode;
  quizScoringMode?: QuizScoringMode;
  quizPointsEnabled?: boolean;
  assignedTeam?: Team | null;
  hotkey?: string;
  t: TranslateFn;
}

export function getAssignmentMode(
  mode: OperatingMode,
  format: GameFormat,
  quizInputMode: QuizInputMode = QuizInputMode.BuzzerRun,
  quizScoringMode: QuizScoringMode = QuizScoringMode.Teams,
  quizPointsEnabled = true
): ButtonAssignmentMode {
  if (mode === OperatingMode.Quiz) {
    if (quizInputMode === QuizInputMode.Choice) {
      return quizPointsEnabled && quizScoringMode === QuizScoringMode.Teams
        ? ButtonAssignmentMode.SharedTeamRotation
        : ButtonAssignmentMode.SoloIndividual;
    }
    return quizPointsEnabled && quizScoringMode === QuizScoringMode.SharedScore
      ? ButtonAssignmentMode.SoloIndividual
      : ButtonAssignmentMode.DedicatedPerTeam;
  }
  const config = MODE_METADATA_CONFIG[mode];
  if (!config) return ButtonAssignmentMode.DirectEmulation;
  return config.assignmentStrategy[format] || ButtonAssignmentMode.DirectEmulation;
}

/**
 * Unified reactive selector to derive the user-facing display label of any button box.
 */
export function getButtonDisplayLabel({
  box,
  ordinal,
  mode,
  gameFormat,
  quizInputMode,
  quizScoringMode,
  quizPointsEnabled,
  assignedTeam,
  hotkey,
  t,
}: ButtonDisplayLabelOptions): string {
  const assignmentMode = getAssignmentMode(
    mode,
    gameFormat,
    quizInputMode,
    quizScoringMode,
    quizPointsEnabled
  );

  // 1. SHARED_TEAM_ROTATION (WhackMole, PressAll, ColorMatch, Simon, Quiz Choice): Always neutral sensor "Кнопка #N" / "Button #N"
  if (assignmentMode === ButtonAssignmentMode.SharedTeamRotation) {
    return `${t("buttonBoxPrefix")}${ordinal}`;
  }

  // 2. DEDICATED_PER_TEAM (FirstWin, GuessMovie, GuessPicture, Elimination, FastestFinger, Quiz Buzzer):
  if (assignmentMode === ButtonAssignmentMode.DedicatedPerTeam) {
    return assignedTeam ? assignedTeam.name : t("unassignedBox");
  }

  // 3. SOLO_INDIVIDUAL (HotPotato, Solo FirstWin):
  if (assignmentMode === ButtonAssignmentMode.SoloIndividual) {
    return `${t("playerPrefix")} ${ordinal}`;
  }

  // 4. DIRECT_EMULATION (Simple Mode 0):
  if (box.hasCustomName && box.name) {
    return box.name;
  }
  if (box.name && !box.name.startsWith("Button #") && !box.name.startsWith("Кнопка #")) {
    return box.name;
  }
  if (hotkey) {
    return `${t("buttonBoxPrefix")}${ordinal} (${hotkey})`;
  }
  return `${t("buttonBoxPrefix")}${ordinal}`;
}
