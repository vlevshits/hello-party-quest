import { Lock, Unlock } from "lucide-react";
import { ButtonBox, OperatingMode, RoundStatus } from "../hooks/useSerialHub";
import { GlassCard, GlassCardBody } from "./ui/card/glass-card";
import { Button } from "./ui/button/button";
import { DeviceCardHeader } from "./DeviceCard/device-card-header";
import { DeviceCardStatus } from "./DeviceCard/device-card-status";
import { DeviceCardConfig } from "./DeviceCard/device-card-config";

interface DeviceCardProps {
  box: ButtonBox;
  hotkey: string;
  onColorChange: (boxId: number, hexColor: string) => void;
  onToggleLock: (boxId: number) => void;
  onSaveHotkey: (boxId: number, hotkey: string) => void;
  t: (key: any) => string;
  mode: OperatingMode;
  roundStatus: RoundStatus;
  winnerId: number | null;
  timerValue: number;
  onUnregister: (boxId: number) => void;
}

export function DeviceCard({
  box,
  hotkey,
  onColorChange,
  onToggleLock,
  onSaveHotkey,
  t,
  mode,
  roundStatus,
  winnerId,
  timerValue,
  onUnregister,
}: DeviceCardProps) {
  const displayName =
    box.id === 1 && box.name === "Default Box 1"
      ? t("defaultBoxName")
      : `${t("buttonBoxPrefix")} ${box.id}`;

  const isWinner =
    (mode === OperatingMode.FirstWin && roundStatus === RoundStatus.Checking && box.id === winnerId) ||
    (mode === OperatingMode.ColorMatch && roundStatus === RoundStatus.Finished && box.id === winnerId);

  const isFailed = mode === OperatingMode.ColorMatch && box.lastEvent === "FAILED";
  const isLocked = box.isLocked;
  const isSuccess = box.lastEvent === "SUCCESS";

  const variant = isWinner
    ? "warning"
    : isSuccess
    ? "success"
    : isFailed || isLocked
    ? "danger"
    : "default";

  return (
    <GlassCard id={`box-card-${box.id}`} variant={variant}>
      <DeviceCardHeader
        displayName={displayName}
        boxId={box.id}
        isWinner={isWinner}
        isSuccess={isSuccess}
        onUnregister={onUnregister}
        t={t}
      />

      <GlassCardBody>
        <DeviceCardStatus
          isLocked={isLocked}
          lastEvent={box.lastEvent}
          lastEventTime={box.lastEventTime}
          timerValue={timerValue}
          mode={mode}
          isWinner={isWinner}
          isSuccess={isSuccess}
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

      {/* Action Buttons - Only in Simple Mode */}
      {mode === OperatingMode.Simple && (
        <div className="flex gap-3 pt-2">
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
        </div>
      )}
    </GlassCard>
  );
}
