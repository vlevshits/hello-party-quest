import { useT } from "@/contexts/I18nContext";
import { useToast } from "@/contexts/ToastContext";
import { useAsyncAction } from "../infra/useAsyncAction";
import { useEventCallback } from "../infra/useEventCallback";
import { serialReceiver } from "../../services/serialReceiver";
import { getAssignmentMode } from "../../modes/config";
import {
  ButtonAssignmentMode,
  ButtonBox,
  GameFormat,
  OperatingMode,
  QuizInputMode,
  QuizScoringMode,
  Team,
} from "../../modes/types";

interface UseModeSwitchOptions {
  boxes: ButtonBox[];
  boxAssignments: Record<number, string>;
  sessionTeams: Team[];
  gameFormat: GameFormat;
  quizInputMode?: QuizInputMode;
  quizScoringMode?: QuizScoringMode;
  quizPointsEnabled?: boolean;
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
  quizInputMode = QuizInputMode.BuzzerRun,
  quizScoringMode = QuizScoringMode.Teams,
  quizPointsEnabled = true,
  setMode,
  setRoundActive,
  resetGameState,
  clearStageResults,
  reapplyStandbyColors,
  clearAllPressedStates,
}: UseModeSwitchOptions) {
  const t = useT();
  const { toast } = useToast();

  const { run: syncHardwareOnModeSwitch } = useAsyncAction(
    async (newMode: OperatingMode) => {
      // Restore standby colors & unlock buttons so switching away from WhackMole/ColorMatch/Simon never leaves LEDs black
      await serialReceiver.restoreStandby();
      await reapplyStandbyColors();
      await clearAllPressedStates();

      const nextAssignmentMode = getAssignmentMode(
        newMode,
        gameFormat,
        quizInputMode,
        quizScoringMode,
        quizPointsEnabled
      );
      if (nextAssignmentMode === ButtonAssignmentMode.DedicatedPerTeam) {
        for (const box of boxes) {
          const teamId = boxAssignments[box.id];
          if (teamId) {
            const team = sessionTeams.find((item) => item.id === teamId);
            if (team?.color) {
              await serialReceiver.setHexColor(box.id, team.color);
            }
          }
        }
      }
    },
    {
      errorMessage: "Failed to sync hardware on mode switch:",
      onError: () => toast.error(t("errorHardwareCommand")),
    }
  );

  return useEventCallback(async (newMode: OperatingMode) => {
    setRoundActive(false);
    resetGameState();
    clearStageResults();
    setMode(newMode);
    await syncHardwareOnModeSwitch(newMode);
  });
}
