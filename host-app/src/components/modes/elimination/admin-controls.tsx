import { useEffect } from "react";
import { Swords, RotateCcw, Play, UserX } from "lucide-react";
import { ButtonBox, GameStateSync, FastestFingerPhase } from "../../../modes/types";
import { useEliminationMode } from "../../../modes/elimination";
import { Button } from "../../ui/button/button";
import { MonospaceReadout } from "../../ui/display/monospace-readout";
import { TranslateFn } from "../../../hooks/useI18n";

interface EliminationAdminControlsProps {
  boxes: ButtonBox[];
  t: TranslateFn;
  isMasterPaused?: boolean;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function EliminationAdminControls({
  boxes,
  t,
  isMasterPaused = false,
  onRoundActiveChange,
  onGameStateChange,
}: EliminationAdminControlsProps) {
  const {
    roundStatus,
    elimPressTimestamps,
    elimEliminatedIds,
    elimRound,
    elimWinnerId,
    excludedBoxIds,
    excludeBoxFromRound,
    startRound,
    resetRound,
    timers,
    ffPhase
  } = useEliminationMode({ boxes, isMasterPaused });

  const totalPlayers = boxes.length;
  const isFinished = elimWinnerId !== null && elimWinnerId !== undefined;
  const isActive = ffPhase === FastestFingerPhase.Waiting || ffPhase === FastestFingerPhase.Active;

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
      excludedBoxIds,
      timers,
      ffPhase
    });
  }, [roundStatus, elimPressTimestamps, elimEliminatedIds, elimRound, elimWinnerId, excludedBoxIds, timers, ffPhase, onGameStateChange]);

  const pressedCount = Object.keys(elimPressTimestamps).length;
  const activeCount = boxes.filter((b) => !elimEliminatedIds.includes(b.id) && !excludedBoxIds.includes(b.id)).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Swords className="w-5 h-5 text-red-400" />
          <h4 className="text-sm font-bold text-zinc-200">{t("modeElimination")}</h4>
        </div>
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

      {isActive && boxes.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 p-2.5 bg-zinc-950/60 rounded-xl border border-zinc-800/80">
          <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider mr-1">
            {t("buttons")}:
          </span>
          {boxes.map((box) => {
            const isEliminated = elimEliminatedIds.includes(box.id);
            const isExcluded = excludedBoxIds.includes(box.id);
            const isPressed = elimPressTimestamps[box.id] !== undefined;

            return (
              <div
                key={box.id}
                className={`flex items-center gap-1.5 min-h-11 px-3 py-1 rounded-xl border text-xs font-mono transition-all ${isEliminated
                    ? "border-red-900/50 bg-red-950/40 text-red-500 line-through opacity-60"
                    : isExcluded
                      ? "border-zinc-800 bg-zinc-900/40 text-zinc-500 line-through"
                      : isPressed
                        ? "border-emerald-500/50 bg-emerald-950/30 text-emerald-300"
                        : "border-red-500/40 bg-red-950/20 text-red-300 animate-pulse"
                  }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: box.color || "#ef4444" }}
                />
                <span>#{box.id}</span>
                {!isPressed && !isEliminated && !isExcluded && (
                  <button
                    type="button"
                    onClick={() => excludeBoxFromRound(box.id)}
                    title={t("excludeFromRound")}
                    className="ml-1 min-h-9 min-w-9 flex items-center justify-center text-zinc-400 hover:text-red-400 hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                  >
                    <UserX className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-2">
        {isFinished ? (
          <Button variant="secondary" onClick={resetRound} className="flex-1">
            <RotateCcw className="w-4 h-4" /> {t("resetRound")}
          </Button>
        ) : ffPhase === FastestFingerPhase.Idle || ffPhase === FastestFingerPhase.Finished ? (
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
