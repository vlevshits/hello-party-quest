import { useEffect } from "react";
import { Flame, Play, RotateCcw } from "lucide-react";
import { useHotPotatoMode } from "../../../modes/hotPotato";
import { Button } from "../../ui/button/button";
import { StatusBadge } from "../../ui/display/status-badge";
import { MonospaceReadout } from "../../ui/display/monospace-readout";
import { GameStateSync } from "../../../modes/types";

interface HotPotatoAdminControlsProps {
  t: (key: any) => string;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function HotPotatoAdminControls({ t, onRoundActiveChange, onGameStateChange }: HotPotatoAdminControlsProps) {
  const { roundStatus, hotBoxId, startRound, resetRound } = useHotPotatoMode();
  const isRunning = hotBoxId !== null && hotBoxId !== undefined;

  useEffect(() => {
    onRoundActiveChange?.(isRunning);
  }, [isRunning, onRoundActiveChange]);

  useEffect(() => {
    onGameStateChange?.({ roundStatus, hotBoxId });
  }, [roundStatus, hotBoxId, onGameStateChange]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Flame className="w-5 h-5 text-orange-400 animate-pulse" />
          <h4 className="text-sm font-bold text-zinc-200">{t("modeHotPotato")}</h4>
        </div>
        <StatusBadge
          variant={isRunning ? "warning" : "neutral"}
          pulse={isRunning}
          label={isRunning ? t("statusActive") : t("statusIdle")}
        />
      </div>

      {isRunning && (
        <div className="p-3 bg-orange-950/20 border border-orange-500/30 rounded-xl flex items-center justify-between">
          <span className="text-xs text-zinc-400 font-sans">{t("hotBoxHolder")}</span>
          <MonospaceReadout value={`Box #${hotBoxId}`} variant="orange" size="md" />
        </div>
      )}

      <div className="flex items-center gap-2">
        {!isRunning ? (
          <Button variant="primary" onClick={startRound} className="flex-1">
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
