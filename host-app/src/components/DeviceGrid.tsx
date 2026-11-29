import { Cpu, RotateCcw } from "lucide-react";
import { DeviceCard } from "./DeviceCard";
import { ModeSelector } from "./ModeSelector";
import { RoundControlCenter } from "./RoundControlCenter";
import { OperatingMode, RoundStatus, ButtonAssignmentMode } from "../modes/types";
import { ModalId } from "../types/enums";
import { Grid, EmptyState, Button } from "@/components/ui";
import { getAssignmentMode } from "../modes/config";
import { QuickAssignmentToolbar } from "./BoxAssignment/QuickAssignmentToolbar";
import { TeamTurnBanner } from "./RoundControlCenter/TeamTurnBanner";
import { useT } from "../contexts/I18nContext";
import { useBoxes, useDevicesActions } from "../contexts/DevicesContext";
import { useGameSessionState, useGameState } from "../contexts/GameSessionContext";
import { useShellUiActions } from "../contexts/ShellUiContext";
import { useTeamsSelector } from "../contexts/TeamsContext";

export function DeviceGrid() {
  const t = useT();
  const boxes = useBoxes();
  const { resetAllDevices, clearAllPressedStates } = useDevicesActions();
  const { mode, quizInputMode, quizScoringMode, quizPointsEnabled } =
    useGameSessionState();
  const roundStatus = useGameState((s) => s.common?.roundStatus ?? RoundStatus.Active);
  const { openModal } = useShellUiActions();
  const gameFormat = useTeamsSelector((state) => state.gameFormat);

  const assignmentMode = getAssignmentMode(
    mode,
    gameFormat,
    quizInputMode,
    quizScoringMode,
    quizPointsEnabled
  );
  const isDedicatedMode = assignmentMode === ButtonAssignmentMode.DedicatedPerTeam;
  const isSharedRotationMode = assignmentMode === ButtonAssignmentMode.SharedTeamRotation;

  return (
    <main className="flex-1 min-h-0 min-w-0 flex flex-col overflow-y-auto p-5 md:p-8 pb-28 md:pb-32 custom-scrollbar">
      <div className="mb-4">
        <h2 className="text-xl font-bold text-foreground tracking-tight">{t("gameFormat")}</h2>
        <p className="text-xs text-muted-foreground mt-0.5 font-sans">{t("gameFormatDesc")}</p>
      </div>

      <ModeSelector />

      <RoundControlCenter />

      {isSharedRotationMode && (
        <TeamTurnBanner
          onOpenLeaderboard={() => openModal(ModalId.Leaderboard)}
          roundStatus={roundStatus}
          onResetRound={clearAllPressedStates}
          hideAutoAdvance={mode === OperatingMode.Quiz}
          hideLeaderboardButton={mode === OperatingMode.Quiz}
        />
      )}

      {isDedicatedMode && <QuickAssignmentToolbar boxes={boxes} />}

      <div className="flex justify-between items-center mb-4 mt-2">
        <div>
          <h2 className="text-xl font-bold text-foreground tracking-tight">
            {t("interactiveDevices")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5 font-sans">{t("subHeader")}</p>
        </div>

        {boxes.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={resetAllDevices}
            className="px-3.5 text-xs text-muted-foreground hover:text-red-600 dark:hover:text-red-400 hover:border-red-500/50 rounded-xl"
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
            {t("resetDevices")}
          </Button>
        )}
      </div>

      {boxes.length === 0 ? (
        <EmptyState
          icon={<Cpu className="w-6 h-6 animate-pulse text-muted-foreground" />}
          title={t("awaitingConnections")}
          description={t("noBoxesRegistered")}
        />
      ) : (
        <Grid cols={3}>
          {boxes.map((box, index) => (
            <DeviceCard key={box.id} boxId={box.id} ordinal={index + 1} />
          ))}
        </Grid>
      )}
    </main>
  );
}
