import { Lock, Unlock, Timer } from "lucide-react";
import { MonospaceReadout } from "../ui/display/monospace-readout";
import { OperatingMode, BoxEventStatus } from "../../modes/types";

interface DeviceCardStatusProps {
  isLocked: boolean;
  lastEvent: string;
  lastEventTime?: string;
  timerValue: number;
  mode: OperatingMode;
  isWinner: boolean;
  isSuccess: boolean;
  t: (key: any) => string;
}

export function DeviceCardStatus({
  isLocked,
  lastEvent,
  lastEventTime,
  timerValue,
  mode,
  isWinner,
  isSuccess,
  t,
}: DeviceCardStatusProps) {
  const getEventText = () => {
    switch (lastEvent) {
      case BoxEventStatus.Idle:
        return t("statusIdle");
      case BoxEventStatus.Pressed:
        return t("statusPressed");
      case BoxEventStatus.Locked:
        return t("statusLocked");
      case BoxEventStatus.Success:
        return t("statusSuccess");
      default:
        return lastEvent;
    }
  };

  const timerVariant = isWinner
    ? "amber"
    : isSuccess
    ? "emerald"
    : isLocked
    ? "zinc"
    : "sky";

  return (
    <div className="flex flex-col gap-2.5">
      {/* Lock status & broadcast */}
      <div className="bg-zinc-950/80 rounded-xl p-3 border border-zinc-900 flex flex-col gap-2 text-xs">
        <div className="flex justify-between items-center gap-2">
          <span className="text-zinc-500 whitespace-nowrap">{t("lockStatus")}</span>
          <span
            className={`font-semibold flex items-center gap-1 ${
              isLocked ? "text-red-400" : "text-emerald-400"
            }`}
          >
            {isLocked ? (
              <>
                <Lock className="w-3 h-3" /> {t("locked")}
              </>
            ) : (
              <>
                <Unlock className="w-3 h-3" /> {t("enabled")}
              </>
            )}
          </span>
        </div>

        <div className="flex justify-between items-center gap-2">
          <span className="text-zinc-500 whitespace-nowrap">{t("lastBroadcast")}</span>
          <span className="font-mono text-[10px] text-zinc-300 truncate" title={lastEvent}>
            {getEventText()} {lastEventTime ? `(${lastEventTime})` : ""}
          </span>
        </div>
      </div>

      {/* Timer readout if not in Simple mode */}
      {mode !== OperatingMode.Simple && (
        <div className="bg-zinc-950/80 rounded-xl p-3 border border-zinc-900 flex items-center justify-between gap-3 text-xs">
          <span className="text-zinc-500 flex items-center gap-1.5 font-sans">
            <Timer className="w-3.5 h-3.5 text-sky-400" />
            {t("activeTime")}
          </span>
          <MonospaceReadout
            value={(timerValue / 1000).toFixed(2)}
            unit="s"
            variant={timerVariant}
            size="md"
          />
        </div>
      )}
    </div>
  );
}
