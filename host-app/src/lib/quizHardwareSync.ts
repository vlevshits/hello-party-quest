import { ButtonBox, Team } from "../modes/types";
import { DEFAULT_BOX_COLOR_HEX, hexToRgb } from "../modes/config";
import { TeamManagerHook } from "../hooks/useTeamManager";
import { serialReceiver } from "../services/serialReceiver";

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

