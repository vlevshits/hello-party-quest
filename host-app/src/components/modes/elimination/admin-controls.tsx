import { useEffect } from "react";
import { Swords, RotateCcw, ChevronRight } from "lucide-react";
import { ButtonBox, GameStateSync } from "../../../modes/types";
import { useEliminationMode } from "../../../modes/elimination";
import { Button } from "../../ui/button/button";
import { StatusBadge } from "../../ui/display/status-badge";
import { MonospaceReadout } from "../../ui/display/monospace-readout";

interface EliminationAdminControlsProps {
  boxes: ButtonBox[];
  t: (key: any) => string;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function EliminationAdminControls({ boxes, t, onRoundActiveChange, onGameStateChange }: EliminationAdminControlsProps) {
  const {
    roundStatus,
    elimPressTimestamps,
    elimEliminatedIds,
    elimRound,
    elimWinnerId,
    elimEvaluate,
    resetRound
  } = useEliminationMode({ boxes });

  const isFinished = elimWinnerId !== null && elimWinnerId !== undefined;
  const isActive = elimRound > 0 && !isFinished;

  useEffect(() => {
    onRoundActiveChange?.(isActive);
  }, [isActive, onRoundActiveChange]);

  useEffect(() => {
    onGameStateChange?.({
      roundStatus,
      elimPressTimestamps,
      elimEliminatedIds,
      elimRound,
      elimWinnerId
    });
  }, [roundStatus, elimPressTimestamps, elimEliminatedIds, elimRound, elimWinnerId, onGameStateChange]);
  const pressedCount = Object.keys(elimPressTimestamps).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Swords className="w-5 h-5 text-red-400" />
          <h4 className="text-sm font-bold text-zinc-200">{t("modeElimination")}</h4>
        </div>
        <StatusBadge
          variant={isFinished ? "winner" : "danger"}
          pulse={isFinished}
          label={
            isFinished
              ? `${t("winnerLabel")} #${elimWinnerId}`
              : `${t("simonRound")} #${elimRound}`
          }
        />
      </div>

      <div className="flex items-center justify-between p-3 bg-zinc-950/80 rounded-xl border border-zinc-900">
        <MonospaceReadout label={t("pressedThisRound")} value={pressedCount} variant="sky" size="sm" />
        <MonospaceReadout
          label={t("eliminatedTotal")}
          value={elimEliminatedIds.length}
          variant="red"
          size="sm"
        />
      </div>

      <div className="flex items-center gap-2">
        {isFinished ? (
          <Button variant="secondary" onClick={resetRound} className="flex-1">
            <RotateCcw className="w-4 h-4" /> {t("resetRound")}
          </Button>
        ) : (
          <>
            <Button variant="primary" onClick={elimEvaluate} className="flex-1">
              <ChevronRight className="w-4 h-4" /> {t("elimEvaluateRound")}
            </Button>
            <Button variant="secondary" onClick={resetRound}>
              <RotateCcw className="w-4 h-4" />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export { EliminationAdminControls as AdminControls };
