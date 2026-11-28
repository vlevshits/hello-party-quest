import { useMemo, useState, lazy, Suspense } from "react";
import { Image as ImageIcon, RotateCcw, Settings, Timer } from "lucide-react";
import { useGuessPictureMode } from "@/modes/guessPicture";
import { Button } from "@/components/ui";
import { GuessPictureStatus, GameStateSync, ButtonBox } from "@/modes/types";
import { useT } from "@/contexts/I18nContext";
import { useTeamsActions, useTeamsState } from "@/contexts/TeamsContext";
import { ModeHeader, useModeBridge } from "../shared";
import { SetupPanel } from "./SetupPanel";
import { RoundPanel } from "./RoundPanel";
import { TeamPanel } from "./TeamPanel";

const PictureManagerModal = lazy(() =>
  import("../../PictureManager/picture-manager-modal").then((m) => ({
    default: m.PictureManagerModal,
  }))
);

interface GuessPictureAdminControlsProps {
  boxes?: ButtonBox[];
  isMasterPaused?: boolean;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

function formatTime(ms: number) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const tenths = Math.floor((ms % 1000) / 100);
  return `${minutes.toString().padStart(2, "0")}:${seconds
    .toString()
    .padStart(2, "0")}.${tenths}`;
}

export function GuessPictureAdminControls({
  boxes = [],
  isMasterPaused = false,
  onRoundActiveChange,
  onGameStateChange,
}: GuessPictureAdminControlsProps) {
  const t = useT();
  const { sessionTeams, boxAssignments } = useTeamsState();
  const { updateTeamScore } = useTeamsActions();
  const teamQuizBridge = useMemo(
    () => ({ sessionTeams, boxAssignments, updateTeamScore }),
    [sessionTeams, boxAssignments, updateTeamScore]
  );
  const {
    gameState,
    syncState,
    currentPicture,
    currentSet,
    stagePoints,
    nextStage,
    handleCorrect,
    handleIncorrect,
    nextPicture,
    resetPicture,
    resetGame,
    setRevealMode,
    setPrimarySetId,
    setSecondarySetId,
    setTotalRounds,
    addPictureSet,
    updatePictureSet,
    deletePictureSet,
    addPictureToSet,
    addPicturesToSet,
    updatePictureInSet,
    removePictureFromSet,
    startPictureSession,
    exportSetsToJson,
    importSetsFromJson,
  } = useGuessPictureMode({ boxes, teamManager: teamQuizBridge, isMasterPaused });

  const [isManagerOpen, setIsManagerOpen] = useState(false);

  const {
    sets,
    primarySetId,
    secondarySetId,
    activeItems,
    currentItemIndex,
    currentStage,
    revealMode,
    status,
    activeTeamId,
    teams,
    elapsedTimeMs,
  } = gameState;

  const isActive =
    status === GuessPictureStatus.Guessing ||
    status === GuessPictureStatus.Buzzed ||
    status === GuessPictureStatus.PictureSuccess ||
    status === GuessPictureStatus.PictureFailed;

  useModeBridge({
    isRoundActive: isActive,
    sync: { guessPicture: syncState },
    onRoundActiveChange,
    onGameStateChange,
  });

  const setupActions = useMemo(
    () => ({
      onPrimarySetChange: setPrimarySetId,
      onSecondarySetChange: setSecondarySetId,
      onRevealModeChange: setRevealMode,
      onTotalRoundsChange: setTotalRounds,
      onStart: startPictureSession,
    }),
    [setPrimarySetId, setSecondarySetId, setRevealMode, setTotalRounds, startPictureSession]
  );

  const roundActions = useMemo(
    () => ({
      onNextStage: nextStage,
      onNextPicture: nextPicture,
      onResetPicture: resetPicture,
    }),
    [nextStage, nextPicture, resetPicture]
  );

  return (
    <div className="flex flex-col gap-5">
      <ModeHeader
        icon={<ImageIcon />}
        title={t("modeGuessPicture")}
        tone="cyan"
        rightSlot={
          <>
            {status !== GuessPictureStatus.Idle && (
              <div className="flex items-center gap-1.5 min-h-11 px-3 py-1.5 bg-muted/60 dark:bg-zinc-950/80 border border-border rounded-xl text-xs font-mono text-foreground">
                <Timer className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400 animate-pulse" />
                <span>{formatTime(elapsedTimeMs)}</span>
              </div>
            )}
            {status !== GuessPictureStatus.Idle && (
              <Button
                variant="outline"
                size="sm"
                onClick={resetGame}
                className="min-h-11 gap-1.5 font-semibold text-xs text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 border-red-500/30 hover:bg-red-500/10 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t("resetGame")}</span>
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsManagerOpen(true)}
              className="min-h-11 gap-2 font-semibold text-xs cursor-pointer"
            >
              <Settings className="w-4 h-4 text-cyan-700 dark:text-cyan-400" />
              <span>{t("manageSets")}</span>
            </Button>
          </>
        }
      />

      {status === GuessPictureStatus.Idle && (
        <SetupPanel
          sets={sets}
          primarySetId={primarySetId}
          secondarySetId={secondarySetId}
          revealMode={revealMode}
          activeItemsCount={activeItems.length}
          canStart={activeItems.length > 0 && boxes.length > 0}
          actions={setupActions}
        />
      )}

      {status !== GuessPictureStatus.Idle && (
        <RoundPanel
          currentStage={currentStage}
          stagePoints={stagePoints}
          currentItemIndex={currentItemIndex}
          totalItems={activeItems.length}
          currentSet={currentSet}
          currentPicture={currentPicture}
          status={status}
          actions={roundActions}
        />
      )}

      {status !== GuessPictureStatus.Idle && (
        <TeamPanel
          teams={teams}
          activeTeamId={activeTeamId}
          isBuzzed={status === GuessPictureStatus.Buzzed}
          stagePoints={stagePoints}
          onCorrect={handleCorrect}
          onIncorrect={handleIncorrect}
        />
      )}

      {isManagerOpen && (
        <Suspense fallback={null}>
          <PictureManagerModal
            isOpen={isManagerOpen}
            onClose={() => setIsManagerOpen(false)}
            sets={sets}
            onAddSet={addPictureSet}
            onUpdateSet={updatePictureSet}
            onDeleteSet={deletePictureSet}
            onAddPicture={addPictureToSet}
            onAddPictures={addPicturesToSet}
            onUpdatePicture={updatePictureInSet}
            onRemovePicture={removePictureFromSet}
            onExportJson={exportSetsToJson}
            onImportJson={importSetsFromJson}
          />
        </Suspense>
      )}
    </div>
  );
}

export { GuessPictureAdminControls as AdminControls };
