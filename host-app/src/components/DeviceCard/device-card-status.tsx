import { Lock, Unlock, Timer, Palette, WifiOff } from "lucide-react";
import { MonospaceReadout } from "@/components/ui";
import { OperatingMode, BoxEventStatus } from "../../modes/types";
import { Language, useI18n } from "../../hooks/useI18n";
import { LanguageCode } from "../../types/enums";

interface DeviceCardStatusProps {
  isLocked: boolean;
  isOffline?: boolean;
  lastEvent: string;
  lastEventTime?: string;
  timerValue: number;
  mode: OperatingMode;
  isWinner: boolean;
  isSuccess: boolean;
  isMole?: boolean;
  assignedColor?: string;
}

function getColorName(hex: string, lang?: Language): string {
  const h = hex.toLowerCase();
  const names: Record<string, { en: string; ru: string }> = {
    "#ff0000": { en: "Red", ru: "Красный" },
    "#00ff00": { en: "Green", ru: "Зеленый" },
    "#0000ff": { en: "Blue", ru: "Синий" },
    "#ffff00": { en: "Yellow", ru: "Желтый" },
    "#ff00ff": { en: "Magenta", ru: "Пурпурный" },
    "#00ffff": { en: "Cyan", ru: "Голубой" },
    "#ff8000": { en: "Orange", ru: "Оранжевый" },
    "#8000ff": { en: "Purple", ru: "Фиолетовый" },
    "#ff0080": { en: "Pink", ru: "Розовый" },
  };
  return names[h]?.[lang || LanguageCode.En] || names[h]?.en || hex;
}

export function DeviceCardStatus({
  isLocked,
  isOffline,
  lastEvent,
  lastEventTime,
  timerValue,
  mode,
  isWinner,
  isSuccess,
  isMole,
  assignedColor,
}: DeviceCardStatusProps) {
  const { language, t } = useI18n();
  const getEventText = () => {
    switch (lastEvent) {
      case BoxEventStatus.Idle:
        return t("statusIdle");
      case BoxEventStatus.Pressed:
      case BoxEventStatus.PressedDown:
        return t("statusPressed");
      case BoxEventStatus.Locked:
        return t("locked");
      case BoxEventStatus.Success:
        return t("statusSuccess");
      case BoxEventStatus.Failed:
        return t("statusFailed");
      case BoxEventStatus.Disqualified:
        return t("statusDisqualified");
      default:
        return lastEvent;
    }
  };

  const timerVariant = isMole
    ? "orange"
    : isWinner
      ? "amber"
      : isSuccess
        ? "emerald"
        : isLocked
          ? "zinc"
          : "sky";

  return (
    <div className="flex flex-col gap-2.5">
      {/* Active Round Color Badge in Color Match Mode */}
      {assignedColor && (
        <div className="bg-muted/60 dark:bg-zinc-950/80 rounded-xl p-3 border border-pink-500/30 flex items-center justify-between gap-2 text-xs animate-in fade-in duration-200">
          <span className="text-muted-foreground flex items-center gap-1.5 font-sans whitespace-nowrap shrink-0">
            <Palette className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400 shrink-0" />
            {t("roundColor")}
          </span>
          <div className="flex items-center gap-1.5 min-w-0">
            <div
              className="w-3.5 h-3.5 rounded-full border border-black/15 dark:border-white/30 shrink-0"
              style={{ backgroundColor: assignedColor, boxShadow: `0 0 10px ${assignedColor}80` }}
            />
            <span className="font-mono text-[11px] font-bold text-foreground uppercase whitespace-nowrap truncate">
              {getColorName(assignedColor, language)}
            </span>
          </div>
        </div>
      )}

      {/* Lock status, connection & broadcast */}
      <div className="bg-muted/60 dark:bg-zinc-950/80 rounded-xl p-3 border border-border/60 dark:border-zinc-900 flex flex-col gap-2 text-xs">
        <div className="flex justify-between items-center gap-2">
          <span className="text-muted-foreground whitespace-nowrap">{t("lockStatus")}</span>
          <div className="flex items-center gap-2">
            {isOffline ? (
              <span className="font-semibold flex items-center gap-1 text-red-600 dark:text-red-400 bg-red-500/10 px-1.5 py-0.5 rounded-md border border-red-500/20 text-[10px] font-mono animate-pulse">
                <WifiOff className="w-3 h-3" /> {t("boxOffline")}
              </span>
            ) : (
              <span
                className={`font-semibold flex items-center gap-1 ${isLocked ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"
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
            )}
          </div>
        </div>

        <div className="flex justify-between items-center gap-2">
          <span className="text-muted-foreground whitespace-nowrap">{t("lastBroadcast")}</span>
          <span className="font-mono text-[10px] text-foreground/90 truncate" title={lastEvent}>
            {getEventText()} {lastEventTime ? `(${lastEventTime})` : ""}
          </span>
        </div>
      </div>

      {/* Timer readout if not in Simple mode */}
      {mode !== OperatingMode.Simple && (
        <div className="bg-muted/60 dark:bg-zinc-950/80 rounded-xl p-3 border border-border/60 dark:border-zinc-900 flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground flex items-center gap-1.5 font-sans whitespace-nowrap shrink-0">
            <Timer className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
            {t("activeTime")}
          </span>
          <MonospaceReadout
            value={timerValue > 0 ? (timerValue / 1000).toFixed(2) : "—"}
            unit={timerValue > 0 ? "s" : ""}
            variant={timerValue > 0 ? timerVariant : "zinc"}
            size="md"
          />
        </div>
      )}
    </div>
  );
}
