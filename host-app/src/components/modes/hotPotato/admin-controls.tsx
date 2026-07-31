import { useEffect } from "react";
import { Flame, Play, RotateCcw } from "lucide-react";
import { useHotPotatoMode } from "../../../modes/hotPotato";
import { Button } from "../../ui/button/button";
import { StatusBadge } from "../../ui/display/status-badge";
import { MonospaceReadout } from "../../ui/display/monospace-readout";
import { ButtonBox, GameStateSync, RoundStatus } from "../../../modes/types";

interface HotPotatoAdminControlsProps {
  boxes: ButtonBox[];
  t: (key: any) => string;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function HotPotatoAdminControls({ boxes, t, onRoundActiveChange, onGameStateChange }: HotPotatoAdminControlsProps) {
  const { roundStatus, hotBoxId, winnerId, roundResult, startRound, resetRound } = useHotPotatoMode({ boxes });
  const isRunning = roundStatus === RoundStatus.Active;

  useEffect(() => {
    onRoundActiveChange?.(isRunning);
  }, [isRunning, onRoundActiveChange]);

  useEffect(() => {
    onGameStateChange?.({ roundStatus, hotBoxId, winnerId, roundResult });
  }, [roundStatus, hotBoxId, winnerId, roundResult, onGameStateChange]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Flame className="w-5 h-5 text-orange-400 animate-pulse" />
          <h4 className="text-sm font-bold text-zinc-200">{t("modeHotPotato")}</h4>
        </div>
        {(isRunning || roundResult !== null) && (
          <StatusBadge
            variant={
              roundResult === "SUCCESS"
                ? "success"
                : roundResult === "FAILED"
                ? "danger"
                : "warning"
            }
            pulse={isRunning}
            label={
              roundResult === "SUCCESS"
                ? t("statusSuccess")
                : roundResult === "FAILED"
                ? t("statusFailed")
                : t("statusActive")
            }
          />
        )}
      </div>

      {hotBoxId !== null && (
        <div className="p-3 bg-orange-950/20 border border-orange-500/30 rounded-xl flex items-center justify-between">
          <span className="text-xs text-zinc-400 font-sans">{t("hotBoxHolder")}</span>
          <MonospaceReadout value={`Box #${hotBoxId}`} variant="orange" size="md" />
        </div>
      )}

      <div className="flex items-center gap-2">
        {roundStatus === RoundStatus.Idle ? (
          <Button variant="primary" onClick={startRound} disabled={boxes.length === 0} className="flex-1">
            <Play className="w-4 h-4 fill-current" /> {t("startRound")}
          </Button>
        ) : (
          <Button variant="secondary" onClick={resetRound} className="flex-1">
            <RotateCcw className="w-4 h-4" /> {t("resetRound")}
          </Button>
        )}
      </div>
    </div>
  );
}

export { HotPotatoAdminControls as AdminControls };
