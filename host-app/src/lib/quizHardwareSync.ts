import { ButtonBox, Team } from "../modes/types";
import { DEFAULT_BOX_COLOR_HEX, hexToRgb } from "../modes/config";
import { TeamManagerHook } from "../hooks/useTeamManager";
import { serialReceiver } from "../services/serialReceiver";
import { ButtonAnimationMode, GameFormat } from "../types/enums";

export type TeamBoxAssignmentsSource = Pick<TeamManagerHook, "boxAssignments">;

export function getBoxIdsForTeam(
  teamId: string,
  boxes: ButtonBox[],
  teamManager?: TeamBoxAssignmentsSource
): number[] {
  const matched: number[] = [];

  if (teamManager) {
    Object.entries(teamManager.boxAssignments).forEach(([boxIdStr, assignedTeamId]) => {
      if (assignedTeamId === teamId) {
        const parsed = Number(boxIdStr);
        if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 10) {
          matched.push(parsed);
        }
      }
    });
  }

  if (matched.length === 0 && teamId.startsWith("box-")) {
    const parsed = Number(teamId.replace("box-", ""));
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 10 && boxes.some((b) => b.id === parsed)) {
      matched.push(parsed);
    }
  }

  return matched;
}

export async function syncHardwareOnTeamBuzz(
  teamId: string,
  teamColor: string | undefined,
  boxes: ButtonBox[],
  teamManager?: TeamBoxAssignmentsSource,
  isMasterPaused?: boolean
): Promise<void> {
  if (isMasterPaused) return;
  const targetBoxIds = getBoxIdsForTeam(teamId, boxes, teamManager);
  const firstBoxId = targetBoxIds[0];
  if (firstBoxId !== undefined) {
    const { r, g, b } = hexToRgb(teamColor || DEFAULT_BOX_COLOR_HEX);
    await serialReceiver.highlightWinner(firstBoxId, r, g, b).catch(console.error);
  } else {
    await serialReceiver.lockAll().catch(console.error);
  }
}

export async function syncHardwareForGuessingTeams(
  teamsMap: Record<string, Team>,
  boxes: ButtonBox[],
  teamManager?: TeamBoxAssignmentsSource,
  isMasterPaused?: boolean
): Promise<void> {
  if (isMasterPaused) return;
  const handledBoxes = new Set<number>();

  for (const team of Object.values(teamsMap)) {
    const boxIds = getBoxIdsForTeam(team.id, boxes, teamManager);
    for (const boxId of boxIds) {
      handledBoxes.add(boxId);
      if (team.isLockedOut) {
        await serialReceiver.lockBox(boxId).catch(console.error);
      } else {
        await serialReceiver.unlockBox(boxId).catch(console.error);
        await serialReceiver.setHexColor(boxId, team.color || DEFAULT_BOX_COLOR_HEX).catch(console.error);
      }
    }
  }

  // Ensure unassigned boxes are unlocked or restored cleanly
  for (const box of boxes) {
    if (!handledBoxes.has(box.id)) {
      await serialReceiver.unlockBox(box.id).catch(console.error);
      if (box.color) {
        await serialReceiver.setHexColor(box.id, box.color).catch(console.error);
      }
    }
  }
}

export async function syncHardwareResetQuiz(
  lockAllAfterRestore: boolean,
  teamsMap: Record<string, Team>,
  boxes: ButtonBox[],
  teamManager?: TeamBoxAssignmentsSource,
  isMasterPaused?: boolean
): Promise<void> {
  if (isMasterPaused) return;
  await serialReceiver.restoreStandby().catch(console.error);
  if (lockAllAfterRestore) {
    await serialReceiver.lockAll().catch(console.error);
    return;
  }
  await syncHardwareForGuessingTeams(teamsMap, boxes, teamManager, isMasterPaused);
}

export interface BoxHardwareTarget {
  r: number;
  g: number;
  b: number;
  anim: ButtonAnimationMode;
  locked: boolean;
}

function isSameBoxTarget(a: BoxHardwareTarget | undefined, b: BoxHardwareTarget): boolean {
  return (
    a !== undefined &&
    a.r === b.r &&
    a.g === b.g &&
    a.b === b.b &&
    a.anim === b.anim &&
    a.locked === b.locked
  );
}

const BLACK_LOCKED_TARGET: BoxHardwareTarget = {
  r: 0,
  g: 0,
  b: 0,
  anim: ButtonAnimationMode.Still,
  locked: true,
};

export interface QuizHardwareSyncController {
  resetDiffCache: () => void;
  invalidateEpoch: () => number;
  syncInfoSlide: (boxes: readonly ButtonBox[], isMasterPaused?: boolean) => Promise<void>;
  syncBuzzerQuestion: (params: {
    boxes: readonly ButtonBox[];
    boxAssignments: Record<number, string>;
    sessionTeams: readonly Team[];
    gameFormat: GameFormat;
    lockedOutIds: readonly string[];
    isOpen: boolean;
    isMasterPaused?: boolean;
  }) => Promise<void>;
  syncChoiceQuestion: (params: {
    boxes: readonly ButtonBox[];
    mappedOptionBoxes: Record<string, number>;
    optionColors: Record<string, string>;
    selectedOptionIds: readonly string[];
    isOpen: boolean;
    isMasterPaused?: boolean;
  }) => Promise<void>;
  toggleChoiceMultiSelect: (params: {
    boxId: number;
    optionHex: string;
    isSelected: boolean;
    isMasterPaused?: boolean;
  }) => Promise<void>;
  syncBuzzedOrLockedIn: (params: {
    winnerBoxId: number | null;
    hexColor: string;
    isMasterPaused?: boolean;
  }) => Promise<void>;
  syncTimeUp: (isMasterPaused?: boolean) => Promise<void>;
  syncRevealAnswer: (params: {
    boxes: readonly ButtonBox[];
    winningBoxId: number | null;
    isCorrect: boolean | null;
    correctBoxIds?: readonly number[];
    wrongSelectedBoxIds?: readonly number[];
    isChoiceMode: boolean;
    isMasterPaused?: boolean;
  }) => Promise<void>;
  syncResetToStandby: (
    reapplyStandbyColors?: () => Promise<void>,
    isMasterPaused?: boolean
  ) => Promise<void>;
}

/**
 * Stateful per-session Quiz hardware LED sync controller with per-box diffing
 * and monotonic `syncEpoch` cancellation for rapid stage transitions.
 */
export function createQuizHardwareSync(): QuizHardwareSyncController {
  const lastSyncedMap = new Map<number, BoxHardwareTarget>();
  let syncEpoch = 0;

  const invalidateEpoch = (): number => {
    syncEpoch += 1;
    return syncEpoch;
  };

  const resetDiffCache = (): void => {
    lastSyncedMap.clear();
  };

  const applyTargets = async (
    targets: Map<number, BoxHardwareTarget>,
    isMasterPaused?: boolean
  ): Promise<void> => {
    if (isMasterPaused) return;
    const epoch = invalidateEpoch();

    for (const [boxId, target] of targets.entries()) {
      if (epoch !== syncEpoch) return;
      const prev = lastSyncedMap.get(boxId);
      if (isSameBoxTarget(prev, target)) continue;
      lastSyncedMap.set(boxId, target);
      await serialReceiver
        .configBox(boxId, target.r, target.g, target.b, target.anim, target.locked)
        .catch(console.error);
    }
  };

  return {
    resetDiffCache,
    invalidateEpoch,

    async syncInfoSlide(boxes, isMasterPaused) {
      if (isMasterPaused) return;
      const epoch = invalidateEpoch();
      const target: BoxHardwareTarget = {
        r: 30,
        g: 41,
        b: 82,
        anim: ButtonAnimationMode.Breathing,
        locked: true,
      };
      const allMatch =
        boxes.length > 0 && boxes.every((box) => isSameBoxTarget(lastSyncedMap.get(box.id), target));
      if (allMatch) return;

      for (const box of boxes) {
        lastSyncedMap.set(box.id, target);
      }
      if (epoch !== syncEpoch) return;
      await serialReceiver
        .configAll(30, 41, 82, ButtonAnimationMode.Breathing, true)
        .catch(console.error);
    },

    async syncBuzzerQuestion({
      boxes,
      boxAssignments,
      sessionTeams,
      gameFormat,
      lockedOutIds,
      isOpen,
      isMasterPaused,
    }) {
      const lockedSet = new Set(lockedOutIds);
      const teamById = new Map(sessionTeams.map((team) => [team.id, team]));
      const targets = new Map<number, BoxHardwareTarget>();

      for (const box of boxes) {
        if (box.isExcluded || box.isOffline) {
          targets.set(box.id, BLACK_LOCKED_TARGET);
          continue;
        }

        if (gameFormat === GameFormat.Team) {
          const teamId = boxAssignments[box.id];
          const team = teamId ? teamById.get(teamId) : undefined;
          if (!teamId || !team || lockedSet.has(teamId)) {
            targets.set(box.id, BLACK_LOCKED_TARGET);
            continue;
          }
          const { r, g, b } = hexToRgb(team.color || DEFAULT_BOX_COLOR_HEX);
          targets.set(box.id, {
            r,
            g,
            b,
            anim: isOpen ? ButtonAnimationMode.Breathing : ButtonAnimationMode.Still,
            locked: !isOpen,
          });
        } else {
          const soloId = `box-${box.id}`;
          if (lockedSet.has(soloId)) {
            targets.set(box.id, BLACK_LOCKED_TARGET);
            continue;
          }
          const { r, g, b } = hexToRgb(box.color || DEFAULT_BOX_COLOR_HEX);
          targets.set(box.id, {
            r,
            g,
            b,
            anim: isOpen ? ButtonAnimationMode.Breathing : ButtonAnimationMode.Still,
            locked: !isOpen,
          });
        }
      }

      await applyTargets(targets, isMasterPaused);
    },

    async syncChoiceQuestion({
      boxes,
      mappedOptionBoxes,
      optionColors,
      selectedOptionIds,
      isOpen,
      isMasterPaused,
    }) {
      const boxToOption = new Map<number, string>();
      for (const [optionId, boxId] of Object.entries(mappedOptionBoxes)) {
        boxToOption.set(boxId, optionId);
      }
      const selectedSet = new Set(selectedOptionIds);
      const targets = new Map<number, BoxHardwareTarget>();

      for (const box of boxes) {
        if (box.isExcluded || box.isOffline) {
          targets.set(box.id, BLACK_LOCKED_TARGET);
          continue;
        }

        const optionId = boxToOption.get(box.id);
        if (!optionId) {
          targets.set(box.id, BLACK_LOCKED_TARGET);
          continue;
        }

        const hex = optionColors[optionId] || DEFAULT_BOX_COLOR_HEX;
        const { r, g, b } = hexToRgb(hex);
        const isSelected = selectedSet.has(optionId);
        targets.set(box.id, {
          r,
          g,
          b,
          anim:
            !isOpen || isSelected
              ? ButtonAnimationMode.Still
              : ButtonAnimationMode.Breathing,
          locked: !isOpen,
        });
      }

      await applyTargets(targets, isMasterPaused);
    },

    async toggleChoiceMultiSelect({ boxId, optionHex, isSelected, isMasterPaused }) {
      if (isMasterPaused) return;
      const { r, g, b } = hexToRgb(optionHex || DEFAULT_BOX_COLOR_HEX);
      const anim = isSelected ? ButtonAnimationMode.Still : ButtonAnimationMode.Breathing;
      lastSyncedMap.set(boxId, { r, g, b, anim, locked: false });
      await serialReceiver.setColor(boxId, r, g, b, anim).catch(console.error);
    },

    async syncBuzzedOrLockedIn({ winnerBoxId, hexColor, isMasterPaused }) {
      if (isMasterPaused) return;
      const epoch = invalidateEpoch();
      resetDiffCache();
      if (epoch !== syncEpoch) return;
      if (winnerBoxId !== null) {
        const { r, g, b } = hexToRgb(hexColor || DEFAULT_BOX_COLOR_HEX);
        await serialReceiver.highlightWinner(winnerBoxId, r, g, b).catch(console.error);
      } else {
        await serialReceiver.lockAll().catch(console.error);
      }
    },

    async syncTimeUp(isMasterPaused) {
      if (isMasterPaused) return;
      const epoch = invalidateEpoch();
      resetDiffCache();
      if (epoch !== syncEpoch) return;
      await serialReceiver.lockAll().catch(console.error);
    },

    async syncRevealAnswer({
      boxes,
      winningBoxId,
      isCorrect,
      correctBoxIds = [],
      wrongSelectedBoxIds = [],
      isChoiceMode,
      isMasterPaused,
    }) {
      const targets = new Map<number, BoxHardwareTarget>();
      if (isChoiceMode) {
        const correctSet = new Set(correctBoxIds);
        const wrongSet = new Set(wrongSelectedBoxIds);
        for (const box of boxes) {
          if (correctSet.has(box.id)) {
            targets.set(box.id, {
              r: 0,
              g: 255,
              b: 0,
              anim: ButtonAnimationMode.Pulse,
              locked: true,
            });
          } else if (wrongSet.has(box.id)) {
            targets.set(box.id, {
              r: 255,
              g: 0,
              b: 0,
              anim: ButtonAnimationMode.Still,
              locked: true,
            });
          } else {
            targets.set(box.id, BLACK_LOCKED_TARGET);
          }
        }
      } else {
        for (const box of boxes) {
          if (winningBoxId !== null && box.id === winningBoxId) {
            targets.set(
              box.id,
              isCorrect
                ? { r: 0, g: 255, b: 0, anim: ButtonAnimationMode.Pulse, locked: true }
                : { r: 255, g: 0, b: 0, anim: ButtonAnimationMode.Still, locked: true }
            );
          } else {
            targets.set(box.id, BLACK_LOCKED_TARGET);
          }
        }
      }

      await applyTargets(targets, isMasterPaused);
    },

    async syncResetToStandby(reapplyStandbyColors, isMasterPaused) {
      invalidateEpoch();
      resetDiffCache();
      if (isMasterPaused) return;
      await serialReceiver.restoreStandby().catch(console.error);
      if (reapplyStandbyColors) {
        await reapplyStandbyColors().catch(console.error);
      }
    },
  };
}

