import { useEventCallback } from "../infra/useEventCallback";
import { serialReceiver } from "../../services/serialReceiver";
import { getAssignmentMode } from "../../modes/config";
import {
  ButtonAssignmentMode,
  ButtonBox,
  GameFormat,
  OperatingMode,
  Team,
} from "../../modes/types";

interface UseModeSwitchOptions {
  boxes: ButtonBox[];
  boxAssignments: Record<number, string>;
  sessionTeams: Team[];
  gameFormat: GameFormat;
  setMode: (mode: OperatingMode) => void;
  setRoundActive: (isActive: boolean) => void;
  resetGameState: () => void;
  clearStageResults: () => void;
  reapplyStandbyColors: () => Promise<void>;
  clearAllPressedStates: () => Promise<void>;
}

export function useModeSwitch({
  boxes,
  boxAssignments,
  sessionTeams,
  gameFormat,
  setMode,
  setRoundActive,
  resetGameState,
  clearStageResults,
  reapplyStandbyColors,
  clearAllPressedStates,
}: UseModeSwitchOptions) {
  return useEventCallback(async (newMode: OperatingMode) => {
    setRoundActive(false);
    resetGameState();
    clearStageResults();
    setMode(newMode);

    // Restore standby colors & unlock buttons so switching away from WhackMole/ColorMatch/Simon never leaves LEDs black
    await serialReceiver.restoreStandby().catch(console.error);
    await reapplyStandbyColors();
    await clearAllPressedStates();

    const nextAssignmentMode = getAssignmentMode(newMode, gameFormat);
    if (nextAssignmentMode === ButtonAssignmentMode.DedicatedPerTeam) {
      for (const box of boxes) {
        const teamId = boxAssignments[box.id];
        if (teamId) {
          const team = sessionTeams.find((item) => item.id === teamId);
          if (team?.color) {
            await serialReceiver.setHexColor(box.id, team.color).catch(console.error);
          }
        }
      }
    }
  });
}
