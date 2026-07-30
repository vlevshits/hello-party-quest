import { useEffect } from "react";
import { Palette, Play, SkipForward, RotateCcw } from "lucide-react";
import { ButtonBox, RoundStatus, GameStateSync } from "../../../modes/types";
import { useColorMatchMode } from "../../../modes/colorMatch";
import { Button } from "../../ui/button/button";
import { StatusBadge } from "../../ui/display/status-badge";

interface ColorMatchAdminControlsProps {
  boxes: ButtonBox[];
  t: (key: any) => string;
  language: "en" | "ru";
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

function getColorName(hex: string, lang: "en" | "ru"): string {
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
  return names[h]?.[lang] || names[h]?.en || hex;
}

export function ColorMatchAdminControls({
  boxes,
  t,
  language,
  onRoundActiveChange,
  onGameStateChange,
}: ColorMatchAdminControlsProps) {
  const {
    roundStatus,
    targetBoxId,
    winnerId,
    boxColors,
    roundResult,
    startRound,
    nextRound,
    skipRound,
    resetRound
  } = useColorMatchMode({ boxes });

  const isActive = roundStatus === RoundStatus.Active;

  useEffect(() => {
    onRoundActiveChange?.(isActive);
  }, [isActive, onRoundActiveChange]);

  useEffect(() => {
    onGameStateChange?.({ roundStatus, targetBoxId, roundResult, winnerId, boxColors });
  }, [roundStatus, targetBoxId, roundResult, winnerId, boxColors, onGameStateChange]);

  const targetBox = boxes.find((b) => b.id === targetBoxId);
  const targetColorHex = targetBoxId !== null ? (boxColors[targetBoxId] || targetBox?.color || "#FF0000") : null;
  const targetColorName = targetColorHex ? getColorName(targetColorHex, language) : "";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Palette className="w-5 h-5 text-pink-400" />
          <h4 className="text-sm font-bold text-zinc-200">{t("modeColorMatch")}</h4>
        </div>
        <StatusBadge
          variant={
            roundResult === "SUCCESS"
              ? "success"
              : roundResult === "FAILED"
              ? "danger"
              : roundStatus === RoundStatus.Active
              ? "info"
              : "neutral"
          }
          label={
            roundResult === "SUCCESS"
              ? t("statusSuccess")
              : roundResult === "FAILED"
              ? t("statusFailed")
              : roundStatus === RoundStatus.Active
              ? t("statusActive")
              : t("statusIdle")
          }
        />
      </div>

      {roundStatus === RoundStatus.Active && targetColorHex && (
        <div className="flex items-center gap-3 p-3 bg-zinc-950/80 rounded-xl border border-zinc-800">
          <div
            className="w-6 h-6 rounded-full border border-white/20 shadow-md shrink-0"
            style={{ backgroundColor: targetColorHex }}
          />
          <span className="text-xs text-zinc-300 font-sans">
            {t("targetColor")}: <strong className="text-pink-400 font-mono">{targetColorName}</strong>
          </span>
        </div>
      )}

      <div className="flex items-center gap-2">
        {roundStatus === RoundStatus.Idle && (
          <Button variant="primary" onClick={startRound} className="flex-1">
            <Play className="w-4 h-4 fill-current" /> {t("startRound")}
          </Button>
        )}
        {roundStatus === RoundStatus.Active && (
          <Button variant="secondary" onClick={skipRound} className="flex-1">
            <SkipForward className="w-4 h-4" /> {t("skip")}
          </Button>
        )}
        {roundStatus === RoundStatus.Finished && (
          <div className="flex items-center gap-2 flex-1">
            <Button variant="primary" onClick={nextRound} className="flex-1">
              <Play className="w-4 h-4 fill-current" /> {t("nextRoundBtn")}
            </Button>
            <Button variant="secondary" onClick={resetRound}>
              <RotateCcw className="w-4 h-4" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export { ColorMatchAdminControls as AdminControls };
