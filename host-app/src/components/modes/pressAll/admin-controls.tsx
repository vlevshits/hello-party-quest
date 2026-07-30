import { useEffect } from "react";
import { CheckSquare, Play, RotateCcw } from "lucide-react";
import { ButtonBox, RoundStatus, GameStateSync } from "../../../modes/types";
import { usePressAllMode } from "../../../modes/pressAll";
import { Button } from "../../ui/button/button";
import { StatusBadge } from "../../ui/display/status-badge";

interface PressAllAdminControlsProps {
  boxes: ButtonBox[];
  t: (key: any) => string;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function PressAllAdminControls({ boxes, t, onRoundActiveChange, onGameStateChange }: PressAllAdminControlsProps) {
  const { roundStatus, timers, startRound, resetRound } = usePressAllMode({ boxes });
  const pressedCount = boxes.filter((b) => b.isLocked || b.lastEvent === "PRESSED").length;
  const isActive = roundStatus === RoundStatus.Active;

  useEffect(() => {
    onRoundActiveChange?.(isActive);
  }, [isActive, onRoundActiveChange]);

  useEffect(() => {
    onGameStateChange?.({ roundStatus, timers });
  }, [roundStatus, timers, onGameStateChange]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CheckSquare className="w-5 h-5 text-sky-400" />
          <h4 className="text-sm font-bold text-zinc-200">{t("modePressAll")}</h4>
        </div>
        <StatusBadge
          variant={
            roundStatus === RoundStatus.AllPressed
              ? "success"
              : roundStatus === RoundStatus.Active
              ? "info"
              : "neutral"
          }
          pulse={roundStatus === RoundStatus.Active}
          label={
            roundStatus === RoundStatus.AllPressed
              ? t("allPressedComplete")
              : roundStatus === RoundStatus.Active
              ? `${pressedCount}/${boxes.length} ${t("pressed")}`
              : t("statusIdle")
          }
        />
      </div>

      <div className="flex items-center gap-3">
        {roundStatus === RoundStatus.Idle && (
          <Button variant="primary" onClick={startRound} className="flex-1">
            <Play className="w-4 h-4 fill-current" /> {t("startRound")}
          </Button>
        )}
        {roundStatus === RoundStatus.Active && (
          <div className="flex-1 p-3 bg-sky-950/20 border border-sky-500/30 rounded-xl text-xs text-sky-400 font-mono text-center animate-pulse">
            {t("waitingAllPresses")} ({pressedCount}/{boxes.length})
          </div>
        )}
        {roundStatus === RoundStatus.AllPressed && (
          <Button variant="secondary" onClick={resetRound} className="flex-1">
            <RotateCcw className="w-4 h-4" /> {t("resetRound")}
          </Button>
        )}
      </div>
    </div>
  );
}

export { PressAllAdminControls as AdminControls };
