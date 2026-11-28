import { useMemo } from "react";
import { Timer, Play, RotateCcw, Trophy, AlertTriangle } from "lucide-react";
import { ButtonBox, GameStateSync, FastestFingerPhase, RoundStatus } from "../../../modes/types";
import { useFastestFingerMode } from "../../../modes/fastestFinger";
import {
  buildFastestFingerStandings,
  resolveFastestFingerBoxDisplay,
} from "../../../modes/fastestFinger/standings";
import { Button, Stepper, Progress, MonospaceReadout } from "@/components/ui";
import { cn } from "../../../lib/utils";
import { useT } from "../../../contexts/I18nContext";
import { useTeamsState } from "../../../contexts/TeamsContext";
import { ModeHeader, useModeBridge } from "../shared";

interface FastestFingerAdminControlsProps {
  boxes: ButtonBox[];
  isMasterPaused?: boolean;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function FastestFingerAdminControls({
  boxes,
  isMasterPaused = false,
  onRoundActiveChange,
  onGameStateChange,
}: FastestFingerAdminControlsProps) {
  const t = useT();
  const { sessionTeams, boxAssignments, gameFormat } = useTeamsState();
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

  useModeBridge({
    isRoundActive: isActive,
    sync: {
      common: {
        roundStatus,
        winnerId,
        roundResult,
        timers,
      },
      fastestFinger: {
        phase: ffPhase,
        disqualified: ffDisqualified,
        reactionMs: ffReactionMs,
        currentRound,
        roundsLimit,
        scores,
        bestReactions,
      },
    },
    onRoundActiveChange,
    onGameStateChange,
  });

  const standings = useMemo(
    () =>
      buildFastestFingerStandings({
        boxes,
        scores,
        bestReactions,
        gameFormat,
        sessionTeams,
        boxAssignments,
        t,
      }),
    [boxes, scores, bestReactions, gameFormat, sessionTeams, boxAssignments, t]
  );

  const getDisqualifiedLabel = (boxId: number) => {
    const idx = boxes.findIndex((b) => b.id === boxId);
    const box = idx !== -1 ? boxes[idx] : undefined;
    if (!box) return `#${boxId}`;
    return resolveFastestFingerBoxDisplay({
      box,
      ordinal: idx + 1,
      gameFormat,
      sessionTeams,
      boxAssignments,
      t,
    }).label;
  };

  const bestOverallReaction =
    Object.values(bestReactions).length > 0
      ? Math.min(...Object.values(bestReactions))
      : null;

  return (
    <div className="flex flex-col gap-5">
      {/* Top Configuration & Controls Card */}
      <div className="flex flex-col gap-4">
        <ModeHeader icon={<Timer />} title={t("modeFastestFinger")} tone="yellow" />

        {/* Stepper Panel */}
        <div className="bg-muted/50 dark:bg-zinc-950/80 p-3 rounded-xl border border-border/60 dark:border-zinc-900">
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
          <div className="p-3 bg-muted/50 dark:bg-zinc-950/80 rounded-xl border border-border/60 dark:border-zinc-900 flex items-center justify-between">
            <span className="text-xs text-muted-foreground font-sans">{t("reactionTime")}</span>
            <MonospaceReadout value={ffReactionMs} unit="ms" variant="yellow" size="lg" />
          </div>
        )}

        {ffDisqualified.length > 0 && (
          <div className="text-[11px] font-mono text-red-700 dark:text-red-400 bg-red-500/10 dark:bg-red-950/20 p-2.5 rounded-lg border border-red-500/30 dark:border-red-900/40 flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-600 dark:text-red-400" />
            <span>
              {t("disqualifiedBoxes")}: {ffDisqualified.map(getDisqualifiedLabel).join(", ")}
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
      <div className="bg-card/80 dark:bg-zinc-900/40 border border-border/80 rounded-2xl p-4 flex flex-col gap-3 backdrop-blur-md shadow-lg shadow-zinc-900/5 dark:shadow-xl transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-yellow-700 dark:text-yellow-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-yellow-700 dark:text-yellow-400" />
            {t("scoreboard")}
          </span>

          {isGameCompleted && (
            <span className="text-xs font-mono font-bold text-yellow-700 dark:text-yellow-400 bg-yellow-500/10 px-2 py-0.5 rounded-full border border-yellow-500/20">
              {t("gameCompleted")}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 bg-muted/50 dark:bg-zinc-950/80 p-3 rounded-xl border border-border/60 dark:border-zinc-900">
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

        {/* Players / Teams Standings */}
        {standings.length > 0 && (
          <div className="flex flex-col gap-1.5 mt-1">
            {standings.map((entry, index) => {
              const isLeader = isGameCompleted && index === 0 && entry.score > 0;

              return (
                <div
                  key={entry.key}
                  className={cn(
                    "flex items-center justify-between px-3 py-2 rounded-xl border text-xs transition-colors",
                    isLeader
                      ? "bg-yellow-500/10 border-yellow-500/30 text-yellow-800 dark:text-yellow-300"
                      : "bg-muted/40 dark:bg-zinc-950/60 border-border/60 dark:border-zinc-900 text-foreground"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-[10px] font-mono font-bold text-muted-foreground w-4">
                      #{index + 1}
                    </span>
                    <div
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: entry.color }}
                    />
                    <span className="font-semibold truncate text-foreground">
                      {entry.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 font-mono">
                    {entry.bestReaction !== undefined && (
                      <span className="text-[11px] text-muted-foreground">
                        {entry.bestReaction} ms
                      </span>
                    )}
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-lg text-xs font-bold font-mono",
                        entry.score > 0
                          ? "bg-yellow-500/15 dark:bg-yellow-500/20 text-yellow-800 dark:text-yellow-400"
                          : "bg-secondary text-muted-foreground"
                      )}
                    >
                      {entry.score} {t("ffWins")}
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
