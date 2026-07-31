import { useEffect } from "react";
import { Timer, Play, RotateCcw } from "lucide-react";
import { ButtonBox, GameStateSync } from "../../../modes/types";
import { useFastestFingerMode } from "../../../modes/fastestFinger";
import { Button } from "../../ui/button/button";
import { StatusBadge } from "../../ui/display/status-badge";
import { MonospaceReadout } from "../../ui/display/monospace-readout";

interface FastestFingerAdminControlsProps {
  boxes: ButtonBox[];
  t: (key: any) => string;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function FastestFingerAdminControls({ boxes, t, onRoundActiveChange, onGameStateChange }: FastestFingerAdminControlsProps) {
  const {
    roundStatus,
    winnerId,
    roundResult,
    ffPhase,
    ffDisqualified,
    ffReactionMs,
    timers,
    startFastestFinger,
    resetRound
  } = useFastestFingerMode({ boxes });

  const isActive = ffPhase === "waiting" || ffPhase === "active";

  useEffect(() => {
    onRoundActiveChange?.(isActive);
  }, [isActive, onRoundActiveChange]);

  useEffect(() => {
    onGameStateChange?.({
      roundStatus,
      winnerId,
      roundResult,
      ffPhase,
      ffDisqualified,
      ffReactionMs,
      timers
    });
  }, [roundStatus, winnerId, roundResult, ffPhase, ffDisqualified, ffReactionMs, timers, onGameStateChange]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Timer className="w-5 h-5 text-yellow-400" />
          <h4 className="text-sm font-bold text-zinc-200">{t("modeFastestFinger")}</h4>
        </div>
        <StatusBadge
          variant={
            ffPhase === "active"
              ? "success"
              : ffPhase === "waiting"
              ? "warning"
              : ffPhase === "finished"
              ? "info"
              : "neutral"
          }
          label={
            ffPhase === "waiting"
              ? t("ffPhaseWaiting")
              : ffPhase === "active"
              ? t("ffPhaseActive")
              : ffPhase === "finished"
              ? t("statusFinished")
              : t("statusIdle")
          }
        />
      </div>

      {ffReactionMs !== null && ffReactionMs !== undefined && (
        <div className="p-3 bg-zinc-950/80 rounded-xl border border-zinc-900 flex items-center justify-between">
          <span className="text-xs text-zinc-400 font-sans">{t("reactionTime")}</span>
          <MonospaceReadout value={ffReactionMs} unit="ms" variant="yellow" size="lg" />
        </div>
      )}

      {ffDisqualified.length > 0 && (
        <div className="text-[11px] font-mono text-red-400 bg-red-950/20 p-2 rounded-lg border border-red-900/40">
          {t("disqualifiedBoxes")}: {ffDisqualified.map((id) => `#${id}`).join(", ")}
        </div>
      )}

      <div className="flex items-center gap-2">
        {ffPhase === "idle" || ffPhase === "finished" ? (
          <Button variant="primary" onClick={startFastestFinger} className="flex-1">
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

export { FastestFingerAdminControls as AdminControls };
