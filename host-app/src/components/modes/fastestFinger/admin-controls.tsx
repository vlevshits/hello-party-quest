import { useEffect } from "react";
import { Timer, Play, RotateCcw, Trophy, AlertTriangle } from "lucide-react";
import { ButtonBox, GameStateSync, FastestFingerPhase, RoundStatus } from "../../../modes/types";
import { useFastestFingerMode } from "../../../modes/fastestFinger";
import { Button } from "../../ui/button/button";
import { Stepper } from "../../ui/button/stepper";
import { Progress } from "../../ui/display/progress";
import { MonospaceReadout } from "../../ui/display/monospace-readout";
import { cn } from "../../../lib/utils";
import { TranslateFn } from "../../../hooks/useI18n";

interface FastestFingerAdminControlsProps {
  boxes: ButtonBox[];
  t: TranslateFn;
  isMasterPaused?: boolean;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function FastestFingerAdminControls({
  boxes,
  t,
  isMasterPaused = false,
  onRoundActiveChange,
  onGameStateChange,
}: FastestFingerAdminControlsProps) {
  const {
    roundStatus,
    winnerId,
    roundResult,
    ffPhase,
    ffDisqualified,
    ffReactionMs,
    timers,
    roundsLimit,
    setRoundsLimit,
    currentRound,
    scores,
    bestReactions,
    startRound,
    nextRound,
    resetRound,
  } = useFastestFingerMode({ boxes, isMasterPaused });

  const isActive = ffPhase === FastestFingerPhase.Waiting || ffPhase === FastestFingerPhase.Active;
  const isGameCompleted = (ffPhase === FastestFingerPhase.Finished || roundStatus === RoundStatus.Finished) && currentRound >= roundsLimit;
  const isRoundFinished = (ffPhase === FastestFingerPhase.Finished || roundStatus === RoundStatus.Finished) && currentRound > 0 && currentRound < roundsLimit;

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
      timers,
      ffCurrentRound: currentRound,
      ffRoundsLimit: roundsLimit,
      ffScores: scores,
      ffBestReactions: bestReactions,
    });
  }, [
    roundStatus,
    winnerId,
    roundResult,
    ffPhase,
    ffDisqualified,
    ffReactionMs,
    timers,
    currentRound,
    roundsLimit,
    scores,
    bestReactions,
    onGameStateChange,
  ]);

  const sortedBoxes = [...boxes].sort((a, b) => {
    const scoreA = scores[a.id] || 0;
    const scoreB = scores[b.id] || 0;
    if (scoreB !== scoreA) return scoreB - scoreA;
    const reactionA = bestReactions[a.id] ?? 999999;
    const reactionB = bestReactions[b.id] ?? 999999;
    return reactionA - reactionB;
  });

  const bestOverallReaction =
    Object.values(bestReactions).length > 0
      ? Math.min(...Object.values(bestReactions))
      : null;

  return (
    <div className="flex flex-col gap-5">
      {/* Top Configuration & Controls Card */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Timer className="w-5 h-5 text-yellow-400" />
            <h4 className="text-sm font-bold text-zinc-200">{t("modeFastestFinger")}</h4>
          </div>
        </div>

        {/* Stepper Panel */}
        <div className="bg-zinc-950/80 p-3 rounded-xl border border-zinc-900">
          <Stepper
            value={roundsLimit}
            onChange={(v) => setRoundsLimit(v)}
            min={1}
            max={50}
            label={t("roundsLimit")}
            disabled={currentRound > 0 && !isGameCompleted}
            variant="yellow"
          />
        </div>

        {/* Live Reaction / Disqualification Banner */}
        {ffReactionMs !== null && ffReactionMs !== undefined && (
          <div className="p-3 bg-zinc-950/80 rounded-xl border border-zinc-900 flex items-center justify-between">
            <span className="text-xs text-zinc-400 font-sans">{t("reactionTime")}</span>
            <MonospaceReadout value={ffReactionMs} unit="ms" variant="yellow" size="lg" />
          </div>
        )}

        {ffDisqualified.length > 0 && (
          <div className="text-[11px] font-mono text-red-400 bg-red-950/20 p-2.5 rounded-lg border border-red-900/40 flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-400" />
            <span>
              {t("disqualifiedBoxes")}: {ffDisqualified.map((id) => `#${id}`).join(", ")}
            </span>
          </div>
        )}

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {currentRound === 0 ? (
            <Button variant="primary" onClick={startRound} disabled={boxes.length === 0} className="flex-1">
              <Play className="w-4 h-4 fill-current" /> {t("startRound")}
            </Button>
          ) : isActive ? (
            <Button variant="secondary" onClick={resetRound} className="flex-1">
              <RotateCcw className="w-4 h-4" /> {t("resetRound")}
            </Button>
          ) : isRoundFinished ? (
            <div className="flex items-center gap-2 flex-1">
              <Button variant="primary" onClick={nextRound} disabled={boxes.length === 0} className="flex-1">
                <Play className="w-4 h-4 fill-current" /> {t("nextRoundBtn")}
              </Button>
              <Button variant="secondary" onClick={resetRound}>
                <RotateCcw className="w-4 h-4" />
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-1">
              <Button variant="primary" onClick={startRound} disabled={boxes.length === 0} className="flex-1">
                <Play className="w-4 h-4 fill-current" /> {t("startRound")}
              </Button>
              <Button variant="secondary" onClick={resetRound}>
                <RotateCcw className="w-4 h-4" />
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Dedicated Scoreboard & Standings Section */}
      <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex flex-col gap-3 backdrop-blur-md shadow-xl transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-yellow-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-yellow-400" />
            {t("scoreboard")}
          </span>

          {isGameCompleted && (
            <span className="text-xs font-mono font-bold text-yellow-400 bg-yellow-500/10 px-2 py-0.5 rounded-full border border-yellow-500/20">
              {t("gameCompleted")}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 bg-zinc-950/80 p-3 rounded-xl border border-zinc-900">
          <MonospaceReadout
            label={t("rounds")}
            value={currentRound > 0 ? `${currentRound} / ${roundsLimit}` : `${roundsLimit}`}
            variant="yellow"
            size="lg"
          />
          <MonospaceReadout
            label={t("ffBestReaction")}
            value={bestOverallReaction !== null ? `${bestOverallReaction}` : "—"}
            unit={bestOverallReaction !== null ? "ms" : ""}
            variant="emerald"
            size="lg"
          />
        </div>

        <Progress value={currentRound} max={roundsLimit} variant="yellow" />

        {/* Players Standings */}
        {boxes.length > 0 && (
          <div className="flex flex-col gap-1.5 mt-1">
            {sortedBoxes.map((box, index) => {
              const boxScore = scores[box.id] || 0;
              const bestTime = bestReactions[box.id];
              const isLeader = isGameCompleted && index === 0 && boxScore > 0;

              return (
                <div
                  key={box.id}
                  className={cn(
                    "flex items-center justify-between px-3 py-2 rounded-xl border text-xs transition-colors",
                    isLeader
                      ? "bg-yellow-500/10 border-yellow-500/30 text-yellow-300"
                      : "bg-zinc-950/60 border-zinc-900 text-zinc-300"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-[10px] font-mono font-bold text-zinc-500 w-4">
                      #{index + 1}
                    </span>
                    <div
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: box.color || "#eab308" }}
                    />
                    <span className="font-semibold truncate text-zinc-200">
                      {box.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 font-mono">
                    {bestTime !== undefined && (
                      <span className="text-[11px] text-zinc-400">
                        {bestTime} ms
                      </span>
                    )}
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-lg text-xs font-bold font-mono",
                        boxScore > 0
                          ? "bg-yellow-500/20 text-yellow-400"
                          : "bg-zinc-900 text-zinc-500"
                      )}
                    >
                      {boxScore} {t("ffWins")}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export { FastestFingerAdminControls as AdminControls };
