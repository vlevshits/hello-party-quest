import { useState, useEffect } from "react";
import { Lock, Unlock, MousePointerClick, Radio } from "lucide-react";
import {
  ButtonBox,
  OperatingMode,
  RoundStatus,
  BoxEventStatus,
  RoundResult,
  RoundResultType,
  ButtonAssignmentMode,
  Team,
  GameFormat,
} from "../modes/types";
import { getButtonDisplayLabel } from "../modes/config";
import { GlassCard, GlassCardBody } from "./ui/card/glass-card";
import { Button } from "./ui/button/button";
import { DeviceCardHeader } from "./DeviceCard/device-card-header";
import { DeviceCardStatus } from "./DeviceCard/device-card-status";
import { DeviceCardConfig } from "./DeviceCard/device-card-config";
import { Language, TranslateFn } from "../hooks/useI18n";
import { DeviceFlashType } from "../types/enums";

interface DeviceCardProps {
  box: ButtonBox;
  ordinal: number;
  hotkey: string;
  onColorChange: (boxId: number, hexColor: string) => void;
  onToggleLock: (boxId: number) => void;
  onSaveHotkey: (boxId: number, hotkey: string) => void;
  onRenameBox?: (boxId: number, newName: string) => void;
  t: TranslateFn;
  language?: Language;
  mode: OperatingMode;
  gameFormat?: GameFormat;
  roundStatus?: RoundStatus;
  winnerId?: number | null;
  roundResult?: RoundResultType;
  timerValue?: number;
  onUnregister?: (boxId: number) => void;
  isTestMode?: boolean;
  isConnected?: boolean;
  onEmulateClick?: (boxId: number) => void;
  assignedColor?: string;
  moleBoxId?: number | null;
  targetBoxId?: number | null;
  hotBoxId?: number | null;
  assignmentMode?: ButtonAssignmentMode;
  assignedTeam?: Team | null;
  sessionTeams?: Team[];
  onAssignTeam?: (boxId: number, teamId: string | null) => void;
  isBuzzToAssignTarget?: boolean;
  onProbe?: (boxId: number) => void;
  isProbing?: boolean;
}

export function DeviceCard({
  box,
  ordinal,
  hotkey,
  onColorChange,
  onToggleLock,
  onSaveHotkey,
  onRenameBox,
  t,
  language,
  mode,
  gameFormat = GameFormat.Team,
  roundStatus,
  winnerId,
  roundResult,
  timerValue = 0,
  onUnregister = () => { },
  isTestMode = false,
  isConnected = false,
  onEmulateClick,
  assignedColor,
  moleBoxId = null,
  assignmentMode = ButtonAssignmentMode.DirectEmulation,
  assignedTeam = null,
  sessionTeams = [],
  onAssignTeam,
  isBuzzToAssignTarget = false,
  onProbe,
  isProbing = false,
}: DeviceCardProps) {
  const [flashType, setFlashType] = useState<DeviceFlashType | null>(null);

  useEffect(() => {
    if (!box.lastEventTime) return;
    if (box.lastEvent === BoxEventStatus.Pressed) {
      setFlashType(DeviceFlashType.Pressed);
      const timer = setTimeout(() => setFlashType(null), 600);
      return () => clearTimeout(timer);
    } else if (box.lastEvent === BoxEventStatus.Locked || box.lastEvent === BoxEventStatus.Disqualified) {
      setFlashType(DeviceFlashType.Danger);
      const timer = setTimeout(() => setFlashType(null), 600);
      return () => clearTimeout(timer);
    }
  }, [box.lastEventTime, box.lastEvent]);

  const displayName = getButtonDisplayLabel({
    box,
    ordinal,
    mode,
    gameFormat,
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

  const canProbe = (isConnected || isTestMode) && Boolean(onProbe);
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
        onUnregister={onUnregister}
        onRenameBox={onRenameBox}
        onColorChange={onColorChange}
        t={t}
        assignmentMode={assignmentMode}
        assignedTeam={assignedTeam}
        sessionTeams={sessionTeams}
        onAssignTeam={onAssignTeam}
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
          language={language}
          t={t}
        />

        <DeviceCardConfig
          boxId={box.id}
          color={box.color}
          hotkey={hotkey}
          onColorChange={onColorChange}
          onSaveHotkey={onSaveHotkey}
          t={t}
        />
      </GlassCardBody>

      {/* Action Buttons */}
      {showActions && (
        <div className="flex flex-col gap-2 pt-2">
          {canProbe && onProbe && (
            <Button
              variant="ghost"
              onClick={() => onProbe(box.id)}
              className={`w-full text-xs font-semibold rounded-xl border transition-all ${isProbing
                ? "bg-amber-500/20 text-amber-300 border-amber-500/60 shadow-[0_0_12px_rgba(245,158,11,0.3)] animate-pulse"
                : "border-zinc-800/80 bg-zinc-900/40 hover:bg-zinc-800/60 text-zinc-300 hover:text-zinc-100"
                }`}
            >
              <Radio className={`w-3.5 h-3.5 mr-1.5 ${isProbing ? "text-amber-400 animate-spin" : "text-zinc-400"}`} />
              {isProbing ? t("probingActive") : t("probeButton")}
            </Button>
          )}

          {isTestMode && (
            <Button
              variant="secondary"
              onClick={() => onEmulateClick && onEmulateClick(box.id)}
              className="w-full text-zinc-100 hover:text-white bg-zinc-800/80 hover:bg-zinc-700/80 border border-zinc-700/80 hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 font-semibold shadow-sm"
            >
              <MousePointerClick className="w-3.5 h-3.5 mr-1.5 text-zinc-200" />
              {t("emulateClick")}
            </Button>
          )}

          {mode === OperatingMode.Simple && (
            <Button
              variant={isLocked ? "secondary" : "danger"}
              onClick={() => onToggleLock(box.id)}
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
}
