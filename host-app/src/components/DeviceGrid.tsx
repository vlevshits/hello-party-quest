import { useState } from "react";
import { Cpu, RotateCcw } from "lucide-react";
import { DeviceCard } from "./DeviceCard";
import { ModeSelector } from "./ModeSelector";
import { RoundControlCenter } from "./RoundControlCenter";
import { GameStateSync, ButtonBox, OperatingMode, RoundStatus, ButtonAssignmentMode } from "../modes/types";
import { Grid } from "./ui/layout/grid";
import { EmptyState } from "./ui/layout/empty-state";
import { Button } from "./ui/button/button";
import { TeamManagerHook } from "../hooks/useTeamManager";
import { getAssignmentMode } from "../modes/config";
import { QuickAssignmentToolbar } from "./BoxAssignment/QuickAssignmentToolbar";
import { TeamTurnBanner } from "./RoundControlCenter/TeamTurnBanner";
import { StageLeaderboardModal } from "./RoundControlCenter/StageLeaderboardModal";

interface DeviceGridProps {
  boxes: ButtonBox[];
  hotkeys: Record<number, string>;
  onColorChange: (boxId: number, hexColor: string) => void;
  onToggleLock: (boxId: number) => void;
  onSaveHotkey: (boxId: number, hotkey: string) => void;
  onRenameBox?: (boxId: number, newName: string) => void;
  unregisterDevice: (boxId: number) => void;
  onResetAllDevices?: () => void;
  t: (key: any) => string;
  language: "en" | "ru";
  
  mode: OperatingMode;
  handleModeChange: (mode: OperatingMode) => void;
  onGameStateChange?: (state: GameStateSync) => void;
  roundStatus?: RoundStatus;
  winnerId?: number | null;
  timers?: Record<number, number>;
  boxColors?: Record<number, string>;
  roundResult?: any;
  moleBoxId?: number | null;
  targetBoxId?: number | null;
  hotBoxId?: number | null;
  isTestMode?: boolean;
  onEmulateClick?: (boxId: number) => void;
  onResetPressed?: () => void;
  teamManager?: TeamManagerHook;
  onProbe?: (boxId: number) => void;
  probingBoxId?: number | null;
}

export function DeviceGrid({
  boxes,
  hotkeys,
  onColorChange,
  onToggleLock,
  onSaveHotkey,
  onRenameBox,
  unregisterDevice,
  onResetAllDevices,
  t,
  language,
  mode,
  handleModeChange,
  onGameStateChange,
  roundStatus = RoundStatus.Active,
  winnerId = null,
  timers = {},
  boxColors = {},
  roundResult = null,
  moleBoxId = null,
  targetBoxId = null,
  hotBoxId = null,
  isTestMode = false,
  onEmulateClick,
  onResetPressed,
  teamManager,
  onProbe,
  probingBoxId = null,
}: DeviceGridProps) {


  const [isGameActive, setIsGameActive] = useState<boolean>(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState<boolean>(false);

  const onModeChange = (newMode: OperatingMode) => {
    setIsGameActive(false);
    handleModeChange(newMode);
  };

  const assignmentMode = teamManager
    ? getAssignmentMode(mode, teamManager.gameFormat)
    : ButtonAssignmentMode.DirectEmulation;

  const isDedicatedMode = assignmentMode === ButtonAssignmentMode.DedicatedPerTeam;
  const isSharedRotationMode = assignmentMode === ButtonAssignmentMode.SharedTeamRotation;

  return (
    <main className="flex-1 min-h-0 min-w-0 flex flex-col overflow-y-auto p-5 md:p-8 pb-28 md:pb-32 custom-scrollbar">
      {/* Operating Modes Section Header */}
      <div className="mb-4">
        <h2 className="text-xl font-bold text-zinc-100 tracking-tight">
          {t("gameFormat")}
        </h2>
        <p className="text-xs text-zinc-500 mt-0.5 font-sans">
          {t("gameFormatDesc")}
        </p>
      </div>

      {/* Mode Selector */}
      <ModeSelector
        mode={mode}
        handleModeChange={onModeChange}
        isGameActive={isGameActive}
        t={t}
      />

      {/* Round Control Center */}
      <RoundControlCenter
        mode={mode}
        boxes={boxes}
        t={t}
        language={language}
        onRoundActiveChange={setIsGameActive}
        onGameStateChange={onGameStateChange}
        onResetPressed={onResetPressed}
        teamManager={teamManager}
        assignmentMode={assignmentMode}
      />

      {/* Shared Rotation Team Turn Banner */}
      {isSharedRotationMode && teamManager && (
        <TeamTurnBanner
          teamManager={teamManager}
          onOpenLeaderboard={() => setIsLeaderboardOpen(true)}
          t={t}
          roundStatus={roundStatus}
          onResetRound={onResetPressed}
        />
      )}


      {/* Dedicated Per-Team Quick Assignment Toolbar */}
      {isDedicatedMode && teamManager && (
        <QuickAssignmentToolbar
          teamManager={teamManager}
          boxes={boxes}
          t={t}
        />
      )}

      {/* Devices Section Header */}
      <div className="flex justify-between items-center mb-4 mt-2">
        <div>
          <h2 className="text-xl font-bold text-zinc-100 tracking-tight">
            {t("interactiveDevices")}
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5 font-sans">
            {t("subHeader")}
          </p>
        </div>

        {onResetAllDevices && boxes.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={onResetAllDevices}
            className="h-8 px-3 text-xs text-zinc-400 hover:text-red-400 hover:border-red-500/50 rounded-xl"
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
            {t("resetDevices")}
          </Button>
        )}
      </div>

      {/* Device Cards Grid */}
      {boxes.length === 0 ? (
        <EmptyState
          icon={<Cpu className="w-6 h-6 animate-pulse text-zinc-400" />}
          title={t("awaitingConnections")}
          description={t("noBoxesRegistered")}
        />
      ) : (
        <Grid cols={3}>
          {boxes.map((box, index) => {
            const assignedTeam = teamManager ? teamManager.getTeamForBox(box.id) : null;
            const isBuzzTarget = teamManager?.buzzToAssignTeamId !== null;

            return (
              <DeviceCard
                key={box.id}
                box={box}
                ordinal={index + 1}
                hotkey={hotkeys[box.id] || ""}
                onColorChange={onColorChange}
                onToggleLock={onToggleLock}
                onSaveHotkey={onSaveHotkey}
                onRenameBox={onRenameBox}
                t={t}
                language={language}
                mode={mode}
                gameFormat={teamManager?.gameFormat}
                roundStatus={roundStatus}
                winnerId={winnerId}
                roundResult={roundResult}
                timerValue={timers[box.id] || 0}
                onUnregister={unregisterDevice}
                isTestMode={isTestMode}
                onEmulateClick={onEmulateClick}
                assignedColor={boxColors[box.id]}
                moleBoxId={moleBoxId}
                targetBoxId={targetBoxId}
                hotBoxId={hotBoxId}
                assignmentMode={assignmentMode}
                assignedTeam={assignedTeam}
                sessionTeams={teamManager?.sessionTeams || []}
                onAssignTeam={teamManager?.assignBoxToTeam}
                isBuzzToAssignTarget={isBuzzTarget}
                onProbe={onProbe}
                isProbing={probingBoxId === box.id}
              />
            );

          })}
        </Grid>
      )}

      {/* Stage Leaderboard Modal */}
      {teamManager && (
        <StageLeaderboardModal
          isOpen={isLeaderboardOpen}
          onClose={() => setIsLeaderboardOpen(false)}
          teamManager={teamManager}
          t={t}
        />
      )}
    </main>
  );
}
