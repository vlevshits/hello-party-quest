import { useEffect } from "react";
import { Swords, RotateCcw, Play } from "lucide-react";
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
    startRound,
    resetRound,
    timers,
    ffPhase
  } = useEliminationMode({ boxes });

  const totalPlayers = boxes.length;
  const maxRounds = Math.max(1, totalPlayers - 1);
  const isFinished = elimWinnerId !== null && elimWinnerId !== undefined;
  const isActive = ffPhase === "waiting" || ffPhase === "active";

  useEffect(() => {
    onRoundActiveChange?.(isActive);
  }, [isActive, onRoundActiveChange]);

  useEffect(() => {
    onGameStateChange?.({
      roundStatus,
      elimPressTimestamps,
      elimEliminatedIds,
      elimRound,
      elimWinnerId,
      timers,
      ffPhase
    });
  }, [roundStatus, elimPressTimestamps, elimEliminatedIds, elimRound, elimWinnerId, timers, ffPhase, onGameStateChange]);

  const pressedCount = Object.keys(elimPressTimestamps).length;
  const activeCount = boxes.filter((b) => !elimEliminatedIds.includes(b.id)).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Swords className="w-5 h-5 text-red-400" />
          <h4 className="text-sm font-bold text-zinc-200">{t("modeElimination")}</h4>
        </div>
        {(isFinished || ffPhase !== "idle" || elimRound > 0) && (
          <StatusBadge
            variant={
              isFinished
                ? "winner"
                : ffPhase === "active"
                ? "danger"
                : ffPhase === "waiting"
                ? "warning"
                : "info"
            }
            pulse={isFinished || ffPhase === "active"}
            label={
              isFinished
                ? `${t("winnerLabel")} #${elimWinnerId}`
                : ffPhase === "waiting"
                ? t("ffPhaseWaiting")
                : ffPhase === "active"
                ? t("ffPhaseActive")
                : `${t("elimRoundLabel")} ${elimRound}/${maxRounds}`
            }
          />
        )}
      </div>

      <div className="flex items-center justify-between p-3 bg-zinc-950/80 rounded-xl border border-zinc-900">
        <MonospaceReadout label={t("pressedThisRound")} value={`${pressedCount}/${activeCount}`} variant="red" size="sm" />
        <MonospaceReadout
          label={t("eliminatedTotal")}
          value={`${elimEliminatedIds.length}/${totalPlayers}`}
          variant="red"
          size="sm"
        />
      </div>

      {elimEliminatedIds.length > 0 && (
        <div className="text-[11px] font-mono text-red-400 bg-red-950/20 p-2 rounded-lg border border-red-900/40">
          {t("elimEliminatedLabel")}: {elimEliminatedIds.map((id) => `#${id}`).join(", ")}
        </div>
      )}

      <div className="flex items-center gap-2">
        {isFinished ? (
          <Button variant="secondary" onClick={resetRound} className="flex-1">
            <RotateCcw className="w-4 h-4" /> {t("resetRound")}
          </Button>
        ) : ffPhase === "idle" || ffPhase === "finished" ? (
          <>
            <Button variant="primary" onClick={startRound} disabled={boxes.length === 0} className="flex-1">
              <Play className="w-4 h-4 fill-current" /> {elimRound === 0 ? t("startRound") : t("elimNextRoundBtn")}
            </Button>
            {elimRound > 0 && (
              <Button variant="secondary" onClick={resetRound}>
                <RotateCcw className="w-4 h-4" />
              </Button>
            )}
          </>
        ) : (
          <Button variant="secondary" onClick={resetRound} className="flex-1">
            <RotateCcw className="w-4 h-4" /> {t("resetRound")}
          </Button>
        )}
      </div>
    </div>
  );
}

export { EliminationAdminControls as AdminControls };

