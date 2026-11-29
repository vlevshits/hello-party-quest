import { memo, useState, useEffect } from "react";
import { Lock, Unlock, MousePointerClick, Radio } from "lucide-react";
import {
  OperatingMode,
  RoundStatus,
  BoxEventStatus,
  RoundResult,
} from "../modes/types";
import { getAssignmentMode, getButtonDisplayLabel } from "../modes/config";
import { GlassCard, GlassCardBody, Button } from "@/components/ui";
import { DeviceCardHeader } from "./DeviceCard/device-card-header";
import { DeviceCardStatus } from "./DeviceCard/device-card-status";
import { DeviceCardConfig } from "./DeviceCard/device-card-config";
import { useT } from "../contexts/I18nContext";
import { useConnectionState } from "../contexts/ConnectionContext";
import {
  useBox,
  useBoxHotkey,
  useDevicesActions,
  useProbingBoxId,
} from "../contexts/DevicesContext";
import { useGameSessionState, useGameState } from "../contexts/GameSessionContext";
import { useSettingsState } from "../contexts/SettingsContext";
import {
  useBoxTeam,
  useTeamSelectOptions,
  useTeamsActions,
  useTeamsSelector,
} from "../contexts/TeamsContext";
import { DeviceFlashType } from "../types/enums";

interface DeviceCardProps {
  boxId: number;
  ordinal: number;
}

export const DeviceCard = memo(function DeviceCard({
  boxId,
  ordinal,
}: DeviceCardProps) {
  const t = useT();
  const { mode, quizInputMode, quizScoringMode, quizPointsEnabled } =
    useGameSessionState();
  const roundStatus = useGameState((s) => s.common?.roundStatus);
  const winnerId = useGameState((s) => s.common?.winnerId ?? null);
  const roundResult = useGameState((s) => s.common?.roundResult ?? null);
  const timerValue = useGameState((s) => s.common?.timers?.[boxId] ?? 0);
  const assignedColor = useGameState((s) => s.common?.boxColors?.[boxId]);
  const moleBoxId = useGameState((s) => s.whackMole?.moleBoxId ?? null);
  const box = useBox(boxId);
  const hotkey = useBoxHotkey(boxId);
  const probingBoxId = useProbingBoxId();
  const { isTestMode } = useSettingsState();
  const { isConnected } = useConnectionState();
  const assignedTeam = useBoxTeam(boxId);
  const sessionTeams = useTeamSelectOptions();
  const gameFormat = useTeamsSelector((state) => state.gameFormat);
  const assignmentMode = getAssignmentMode(
    mode,
    gameFormat,
    quizInputMode,
    quizScoringMode,
    quizPointsEnabled
  );
  const isBuzzToAssignTarget = useTeamsSelector((state) => state.buzzToAssignTeamId !== null);
  const { assignBoxToTeam } = useTeamsActions();
  const {
    handleColorChange,
    toggleLock,
    saveHotkey,
    renameBox,
    unregisterDevice,
    probeBox,
    emulateClick,
  } = useDevicesActions();

  const [flashType, setFlashType] = useState<DeviceFlashType | null>(null);

  const lastEventTime = box?.lastEventTime;
  const lastEvent = box?.lastEvent;

  useEffect(() => {
    if (!lastEventTime) return;
    if (lastEvent === BoxEventStatus.Pressed) {
      setFlashType(DeviceFlashType.Pressed);
      const timer = setTimeout(() => setFlashType(null), 600);
      return () => clearTimeout(timer);
    } else if (lastEvent === BoxEventStatus.Locked || lastEvent === BoxEventStatus.Disqualified) {
      setFlashType(DeviceFlashType.Danger);
      const timer = setTimeout(() => setFlashType(null), 600);
      return () => clearTimeout(timer);
    }
  }, [lastEventTime, lastEvent]);

  if (!box) return null;

  const isProbing = probingBoxId === boxId;

  const displayName = getButtonDisplayLabel({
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
  });

  const isMole = mode === OperatingMode.WhackMole && roundStatus === RoundStatus.Active && moleBoxId === box.id;

  const isWinner =
    (mode === OperatingMode.FirstWin && roundStatus === RoundStatus.Checking && box.id === winnerId) ||
    (mode === OperatingMode.ColorMatch && roundStatus === RoundStatus.Finished && roundResult === RoundResult.Success && box.id === winnerId);

  const isFailed =
    (mode === OperatingMode.ColorMatch && roundStatus === RoundStatus.Finished && roundResult === RoundResult.Failed) ||
    box.lastEvent === BoxEventStatus.Failed;

  const isSuccess = isWinner || box.lastEvent === BoxEventStatus.Success;
  const isLocked = box.isLocked || box.lastEvent === BoxEventStatus.Locked;

  const variant = box.isOffline
    ? "danger"
    : isMole
      ? "warning"
      : isWinner
        ? "warning"
        : isSuccess
          ? "success"
          : isFailed || isLocked
            ? "danger"
            : "default";

  const flashClass = isProbing
    ? "ring-2 ring-amber-400 shadow-[0_0_25px_rgba(251,191,36,0.5)] border-amber-400/80 bg-amber-500/10 animate-pulse"
    : isMole
      ? "ring-2 ring-orange-500 shadow-[0_0_25px_rgba(249,115,22,0.6)] border-orange-500/80 bg-orange-500/10"
      : flashType === DeviceFlashType.Pressed
        ? "ring-2 ring-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.3)]"
        : flashType === DeviceFlashType.Danger
          ? "ring-2 ring-red-500 shadow-[0_0_15px_rgba(239,68,68,0.3)]"
          : "";

  const canProbe = isConnected || isTestMode;
  const showActions = canProbe || isTestMode || mode === OperatingMode.Simple;

  return (
    <GlassCard
      id={`box-card-${box.id}`}
      variant={variant}
      className={`min-w-0 flex flex-col transition-all duration-300 ${isBuzzToAssignTarget ? "ring-2 ring-amber-500/80 shadow-[0_0_20px_rgba(245,158,11,0.3)] animate-pulse" : ""
        } ${flashClass}`}
    >
      <DeviceCardHeader
        displayName={displayName}
        boxId={box.id}
        ordinal={ordinal}
        isWinner={isWinner}
        isSuccess={isSuccess}
        assignedColor={assignedColor}
        onUnregister={unregisterDevice}
        onRenameBox={renameBox}
        onColorChange={handleColorChange}
        assignmentMode={assignmentMode}
        assignedTeam={assignedTeam}
        sessionTeams={sessionTeams}
        onAssignTeam={assignBoxToTeam}
        isBuzzToAssignTarget={isBuzzToAssignTarget}
      />

      <GlassCardBody>
        <DeviceCardStatus
          isLocked={isLocked}
          isOffline={box.isOffline}
          lastEvent={box.lastEvent}
          lastEventTime={box.lastEventTime}
          timerValue={timerValue}
          mode={mode}
          isWinner={isWinner}
          isSuccess={isSuccess}
          isMole={isMole}
          assignedColor={assignedColor}
        />

        <DeviceCardConfig
          boxId={box.id}
          color={box.color}
          hotkey={hotkey}
          onColorChange={handleColorChange}
          onSaveHotkey={saveHotkey}
        />
      </GlassCardBody>

      {/* Action Buttons */}
      {showActions && (
        <div className="flex flex-col gap-2 pt-2">
          {canProbe && (
            <Button
              variant="ghost"
              onClick={() => probeBox(box.id)}
              className={`w-full text-xs font-semibold rounded-xl border transition-all ${isProbing
                ? "bg-amber-500/15 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/60 shadow-[0_0_12px_rgba(245,158,11,0.3)] animate-pulse"
                : "border-border/80 bg-secondary/60 dark:bg-zinc-900/40 hover:bg-accent text-foreground/90 hover:text-foreground"
                }`}
            >
              <Radio className={`w-3.5 h-3.5 mr-1.5 ${isProbing ? "text-amber-600 dark:text-amber-400 animate-spin" : "text-muted-foreground"}`} />
              {isProbing ? t("probingActive") : t("probeButton")}
            </Button>
          )}

          {isTestMode && (
            <Button
              variant="secondary"
              onClick={() => emulateClick(box.id)}
              className="w-full text-foreground bg-secondary hover:bg-accent border border-border hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 font-semibold shadow-sm"
            >
              <MousePointerClick className="w-3.5 h-3.5 mr-1.5 text-foreground/80" />
              {t("emulateClick")}
            </Button>
          )}

          {mode === OperatingMode.Simple && (
            <Button
              variant={isLocked ? "secondary" : "danger"}
              onClick={() => toggleLock(box.id)}
              className="w-full"
            >
              {isLocked ? (
                <>
                  <Unlock className="w-3.5 h-3.5" /> {t("unlockBox")}
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" /> {t("lockMacro")}
                </>
              )}
            </Button>
          )}
        </div>
      )}
    </GlassCard>
  );
});
