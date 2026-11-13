import { OperatingMode, ButtonAssignmentMode, GameFormat } from "../types/enums";
import type { TranslateFn, TranslationKey } from "../hooks/useI18n";

export const DEFAULT_BOX_COLOR_HEX = "#38bdf8";
export const DEFAULT_SIMON_COLOR_HEX = "#8b5cf6";
export const DEFAULT_FASTEST_FINGER_COLOR_HEX = "#eab308";
export const DEFAULT_TARGET_COLOR_HEX = "#ef4444";
export const DEFAULT_TEAM_COLOR_HEX = "#3b82f6";

export function hexToRgb(hex: string, fallback = { r: 56, g: 189, b: 248 }): { r: number; g: number; b: number } {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!match) return fallback;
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
  },
};

import { ButtonBox, Team } from "./types";

export interface ButtonDisplayLabelOptions {
  box: ButtonBox;
  ordinal: number;
  mode: OperatingMode;
  gameFormat: GameFormat;
  assignedTeam?: Team | null;
  hotkey?: string;
  t: TranslateFn;
}

export function getAssignmentMode(mode: OperatingMode, format: GameFormat): ButtonAssignmentMode {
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
  assignedTeam,
  hotkey,
  t,
}: ButtonDisplayLabelOptions): string {
  const assignmentMode = getAssignmentMode(mode, gameFormat);

  // 1. SHARED_TEAM_ROTATION (WhackMole, PressAll, ColorMatch, Simon): Always neutral sensor "Кнопка #N" / "Button #N"
  if (assignmentMode === ButtonAssignmentMode.SharedTeamRotation) {
    return `${t("buttonBoxPrefix")}${ordinal}`;
  }

  // 2. DEDICATED_PER_TEAM (FirstWin, GuessMovie, GuessPicture, Elimination, FastestFinger):
  if (assignmentMode === ButtonAssignmentMode.DedicatedPerTeam) {
    if (gameFormat === GameFormat.Team) {
      return assignedTeam ? assignedTeam.name : t("unassignedBox");
    }
    // Solo format
    return `${t("playerPrefix")} ${ordinal}`;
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
