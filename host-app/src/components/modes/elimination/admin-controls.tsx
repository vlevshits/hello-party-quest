import { Swords, RotateCcw, Play, UserX } from "lucide-react";
import { ButtonBox, GameStateSync, FastestFingerPhase } from "../../../modes/types";
import { useEliminationMode } from "../../../modes/elimination";
import { Button, MonospaceReadout } from "@/components/ui";
import { useT } from "../../../contexts/I18nContext";
import { ModeHeader, useModeBridge } from "../shared";

interface EliminationAdminControlsProps {
  boxes: ButtonBox[];
  isMasterPaused?: boolean;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function EliminationAdminControls({
  boxes,
  isMasterPaused = false,
  onRoundActiveChange,
  onGameStateChange,
}: EliminationAdminControlsProps) {
  const t = useT();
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

  useModeBridge({
    isRoundActive: isActive,
    sync: {
      common: { roundStatus, timers },
      elimination: {
        pressTimestamps: elimPressTimestamps,
        eliminatedIds: elimEliminatedIds,
        round: elimRound,
        winnerId: elimWinnerId,
        excludedBoxIds,
        phase: ffPhase,
      },
    },
    onRoundActiveChange,
    onGameStateChange,
  });

  const pressedCount = Object.keys(elimPressTimestamps).length;
  const activeCount = boxes.filter((b) => !elimEliminatedIds.includes(b.id) && !excludedBoxIds.includes(b.id)).length;

  return (
    <div className="flex flex-col gap-4">
      <ModeHeader icon={<Swords />} title={t("modeElimination")} tone="red" />

      <div className="flex items-center justify-between p-3 bg-muted/50 dark:bg-zinc-950/80 rounded-xl border border-border/60 dark:border-zinc-900">
        <MonospaceReadout label={t("pressedThisRound")} value={`${pressedCount}/${activeCount}`} variant="red" size="sm" />
        <MonospaceReadout
          label={t("eliminatedTotal")}
          value={`${elimEliminatedIds.length}/${totalPlayers}`}
          variant="red"
          size="sm"
        />
      </div>

      {elimEliminatedIds.length > 0 && (
        <div className="text-[11px] font-mono text-red-700 dark:text-red-400 bg-red-500/10 dark:bg-red-950/20 p-2 rounded-lg border border-red-500/30 dark:border-red-900/40">
          {t("elimEliminatedLabel")}: {elimEliminatedIds.map((id) => `#${id}`).join(", ")}
        </div>
      )}

      {isActive && boxes.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 p-2.5 bg-muted/50 dark:bg-zinc-950/60 rounded-xl border border-border/80">
          <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mr-1">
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
                    ? "border-red-500/30 dark:border-red-900/50 bg-red-500/10 dark:bg-red-950/40 text-red-700 dark:text-red-500 line-through opacity-60"
                    : isExcluded
                      ? "border-border bg-muted/60 text-muted-foreground line-through"
                      : isPressed
                        ? "border-emerald-500/50 bg-emerald-500/10 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300"
                        : "border-red-500/40 bg-red-500/10 dark:bg-red-950/20 text-red-700 dark:text-red-300 animate-pulse"
                  }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: box.color || "#ef4444" }}
                />
                <span>#{box.id}</span>
                {!isPressed && !isEliminated && !isExcluded && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => excludeBoxFromRound(box.id)}
                    title={t("excludeFromRound")}
                    className="ml-1 text-muted-foreground hover:text-red-600 dark:hover:text-red-400 hover:bg-accent rounded-lg"
                  >
                    <UserX className="w-3.5 h-3.5" />
                  </Button>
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
