import { memo, useMemo } from "react";
import { Timer, AlertTriangle, Trophy, XCircle, Medal } from "lucide-react";
import { ButtonBox, FastestFingerPhase, GameFormat, Team } from "../../../modes/types";
import {
  buildFastestFingerStandings,
  resolveFastestFingerBoxDisplay,
} from "../../../modes/fastestFinger/standings";
import { useT } from "../../../contexts/I18nContext";

interface FastestFingerPresenterViewProps {
  ffPhase: FastestFingerPhase | `${FastestFingerPhase}`;
  ffDisqualified: number[];
  ffReactionMs: number | null;
  winnerId: number | null;
  boxes: ButtonBox[];
  timers?: Record<number, number>;
  currentRound?: number;
  roundsLimit?: number;
  scores?: Record<number, number>;
  bestReactions?: Record<number, number>;
  boxAssignments?: Record<number, string>;
  sessionTeams?: Team[];
  gameFormat?: GameFormat;
}

export const FastestFingerPresenterView = memo(function FastestFingerPresenterView({
  ffPhase,
  ffDisqualified,
  ffReactionMs,
  winnerId,
  boxes,
  timers = {},
  currentRound = 0,
  roundsLimit = 5,
  scores = {},
  bestReactions = {},
  boxAssignments = {},
  sessionTeams = [],
  gameFormat = GameFormat.Team,
}: FastestFingerPresenterViewProps) {
  const t = useT();
  const isGameCompleted = ffPhase === FastestFingerPhase.Finished && currentRound >= roundsLimit;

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

  const resolveBox = (box: ButtonBox, index: number) =>
    resolveFastestFingerBoxDisplay({
      box,
      ordinal: index + 1,
      gameFormat,
      sessionTeams,
      boxAssignments,
      t,
    });

  // 1. GAME COMPLETED SCREEN
  if (isGameCompleted) {
    const matchWinner = standings[0];
    const topScore = matchWinner ? matchWinner.score : 0;

    return (
      <div className="flex flex-col items-center w-full max-w-4xl animate-in zoom-in duration-300">
        <div className="w-28 h-28 rounded-full flex items-center justify-center border-4 border-yellow-500/40 shadow-2xl mb-6 bg-yellow-500/15 dark:bg-yellow-500/20 shadow-yellow-500/30 animate-pulse">
          <Trophy className="w-14 h-14 text-yellow-600 dark:text-yellow-400 animate-bounce" />
        </div>

        <h1 className="text-4xl md:text-6xl font-black tracking-wide uppercase text-yellow-700 dark:text-yellow-400">
          {t("gameCompleted")}
        </h1>

        {matchWinner && topScore > 0 ? (
          <div className="flex flex-col items-center mt-6 mb-6">
            <span className="text-muted-foreground font-bold tracking-widest text-xs uppercase font-mono">
              {t("ffMatchWinner")}
            </span>
            <h2
              className="text-4xl md:text-5xl font-black mt-1 text-foreground uppercase"
              style={{ textShadow: `0 0 30px ${matchWinner.color}60` }}
            >
              {matchWinner.label}
            </h2>
            <div className="mt-3 px-4 py-1.5 rounded-full border border-yellow-500/30 bg-yellow-500/10 text-yellow-800 dark:text-yellow-300 font-mono text-xs font-bold flex items-center gap-2">
              <Medal className="w-3.5 h-3.5" />
              <span>
                {topScore} / {roundsLimit} {t("ffWins")}
              </span>
            </div>
          </div>
        ) : (
          <div className="mt-4 mb-6">
            <span className="text-muted-foreground font-bold tracking-widest text-sm uppercase">
              {t("noWinner")}
            </span>
          </div>
        )}

        {/* Standings Table */}
        <div className="w-full max-w-2xl bg-card/90 dark:bg-zinc-900/90 border border-border rounded-3xl p-6 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-xs font-black text-muted-foreground uppercase tracking-widest">
              {t("playersStandings")}
            </h4>
            <span className="text-xs font-mono font-bold text-yellow-700 dark:text-yellow-400 bg-yellow-500/10 px-2.5 py-0.5 rounded-full border border-yellow-500/20">
              {currentRound} / {roundsLimit} {t("rounds")}
            </span>
          </div>

          <div className="flex flex-col gap-2.5">
            {standings.map((entry, index) => {
              const isFirst = index === 0 && entry.score > 0;

              return (
                <div
                  key={entry.key}
                  className={`flex justify-between items-center px-4 py-3 rounded-2xl border transition-all ${isFirst
                      ? "border-yellow-500/40 bg-yellow-500/10 text-yellow-900 dark:text-yellow-200"
                      : "border-border bg-muted/50 dark:bg-zinc-950/60 text-foreground"
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-black font-mono text-muted-foreground w-5">
                      {index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : `#${index + 1}`}
                    </span>
                    <div
                      className="w-3.5 h-3.5 rounded-full shrink-0 shadow-sm"
                      style={{ backgroundColor: entry.color }}
                    />
                    <span className="font-bold text-sm text-foreground">{entry.label}</span>
                  </div>

                  <div className="flex items-center gap-4 font-mono">
                    {entry.bestReaction !== undefined && (
                      <span className="text-xs text-muted-foreground">
                        {entry.bestReaction} ms
                      </span>
                    )}
                    <span
                      className={`px-3 py-1 rounded-xl text-xs font-black uppercase tracking-wider ${entry.score > 0
                          ? "bg-yellow-500/15 dark:bg-yellow-500/20 text-yellow-800 dark:text-yellow-400 border border-yellow-500/30"
                          : "bg-secondary text-muted-foreground"
                        }`}
                    >
                      {entry.score} {t("ffWins")}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // 2. WAITING FOR GO SIGNAL
  if (ffPhase === FastestFingerPhase.Waiting) {
    return (
      <div className="flex flex-col items-center animate-in zoom-in duration-300">
        {currentRound > 0 && (
          <span className="text-xs font-mono font-bold text-yellow-700 dark:text-yellow-400 bg-yellow-500/10 px-3.5 py-1 rounded-full border border-yellow-500/20 mb-6 uppercase tracking-widest">
            {t("rounds")} {currentRound} / {roundsLimit}
          </span>
        )}

        <div className="w-32 h-32 rounded-full bg-amber-500/10 border-4 border-amber-500/40 flex items-center justify-center mb-8 animate-pulse">
          <Timer className="w-16 h-16 text-amber-600 dark:text-amber-500" />
        </div>
        <h1 className="text-5xl md:text-7xl font-black text-amber-600 dark:text-amber-400 tracking-widest uppercase animate-pulse">
          {t("ffGetReady")}
        </h1>
        <p className="text-muted-foreground text-sm mt-4 text-center">
          {t("ffWaitDesc")}
        </p>

        {ffDisqualified.length > 0 && (
          <div className="mt-8 flex flex-col items-center bg-red-500/10 dark:bg-red-950/15 border border-red-500/30 dark:border-red-900/30 px-6 py-3 rounded-2xl">
            <span className="text-xs font-black text-red-600 dark:text-red-500 uppercase tracking-widest flex items-center gap-1.5 font-mono">
              <AlertTriangle className="w-3.5 h-3.5" /> {t("earlyDisqualifications")}
            </span>
            <div className="flex flex-wrap gap-2 mt-1.5">
              {ffDisqualified.map((id) => {
                const idx = boxes.findIndex((b) => b.id === id);
                const box = idx !== -1 ? boxes[idx] : undefined;
                const label = box
                  ? resolveBox(box, idx).label
                  : `${t("buttonBoxPrefix")}${id}`;
                return (
                  <span key={id} className="text-xs font-bold text-red-700 dark:text-red-400 font-mono">
                    [{label}]
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // 3. ACTIVE (GO!) SCREEN
  if (ffPhase === FastestFingerPhase.Active) {
    return (
      <div className="fixed inset-0 z-[100] bg-emerald-500 flex flex-col justify-center items-center p-8 animate-in fade-in duration-75 select-none">
        {currentRound > 0 && (
          <span className="mb-4 text-xs font-black font-mono tracking-widest uppercase bg-zinc-950/20 text-zinc-950 px-4 py-1 rounded-full border border-zinc-950/30">
            {t("rounds")} {currentRound} / {roundsLimit}
          </span>
        )}
        <h1 className="text-8xl md:text-9xl font-black text-zinc-950 tracking-wider animate-bounce uppercase">
          {t("ffGo")}
        </h1>
        <p className="text-zinc-900 font-bold text-lg tracking-widest mt-4 uppercase">
          {t("pressNow")}
        </p>
      </div>
    );
  }

  // 4. ROUND FINISHED (IN-BETWEEN ROUNDS)
  if (ffPhase === FastestFingerPhase.Finished) {
    const winnerIndex = winnerId !== null ? boxes.findIndex((b) => b.id === winnerId) : -1;
    const winnerBox = winnerIndex !== -1 ? boxes[winnerIndex] : undefined;
    const winnerDisplay = winnerBox ? resolveBox(winnerBox, winnerIndex) : null;

    const hasAssignedBoxes =
      gameFormat === GameFormat.Team &&
      sessionTeams.length > 0 &&
      boxes.some((b) => Boolean(boxAssignments[b.id]));

    const roundResultBoxes = hasAssignedBoxes
      ? boxes.filter(
          (b) =>
            Boolean(boxAssignments[b.id]) ||
            ffDisqualified.includes(b.id) ||
            timers[b.id] !== undefined
        )
      : boxes;

    return (
      <div className="flex flex-col items-center w-full max-w-4xl animate-in zoom-in duration-300">
        {currentRound > 0 && (
          <span className="text-xs font-mono font-bold text-yellow-700 dark:text-yellow-400 bg-yellow-500/10 px-3.5 py-1 rounded-full border border-yellow-500/20 mb-6 uppercase tracking-widest">
            {t("rounds")} {currentRound} / {roundsLimit}
          </span>
        )}

        {winnerBox && winnerDisplay ? (
          <div className="flex flex-col items-center mb-8">
            <div className="relative mb-6">
              <div
                style={{ backgroundColor: winnerDisplay.color }}
                className="absolute inset-0 rounded-full opacity-10 animate-ping duration-1000"
              />
              <div
                style={{ backgroundColor: winnerDisplay.color }}
                className="w-36 h-36 rounded-full flex items-center justify-center border-4 border-white/20 shadow-2xl relative z-10"
              >
                <Trophy className="w-14 h-14 text-zinc-950 fill-zinc-950 opacity-90" />
              </div>
            </div>
            <h2 className="text-muted-foreground font-black tracking-widest text-xs uppercase font-mono">
              {t("ffWinnerLabel")}
            </h2>
            <h1
              className="text-5xl font-black mt-2 text-foreground uppercase"
              style={{ textShadow: `0 0 30px ${winnerDisplay.color}50` }}
            >
              {winnerDisplay.label}
            </h1>
            <div className="mt-4 px-5 py-2 rounded-full border border-border bg-card/80 dark:bg-zinc-900/60 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
              <Timer className="w-4 h-4" />
              <span>
                {t("ffReactionLabel")}: {ffReactionMs ? `${ffReactionMs} ms` : "N/A"}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center mb-8">
            <div className="w-20 h-20 rounded-full bg-secondary flex items-center justify-center mb-4">
              <XCircle className="w-10 h-10 text-muted-foreground" />
            </div>
            <h1 className="text-3xl font-black text-muted-foreground uppercase tracking-widest">
              {t("noWinner")}
            </h1>
          </div>
        )}

        {/* Round Results Table */}
        <div className="w-full max-w-2xl bg-card/90 dark:bg-zinc-900 border border-border rounded-3xl p-6 shadow-xl">
          <h4 className="text-xs font-black text-muted-foreground uppercase tracking-widest mb-4">
            {t("results")}
          </h4>
          <div className="flex flex-col gap-3">
            {roundResultBoxes.map((box) => {
              const boxIndex = boxes.findIndex((b) => b.id === box.id);
              const { label, color } = resolveBox(box, boxIndex);
              const isDisq = ffDisqualified.includes(box.id);
              const isWinner = box.id === winnerId;
              const reactionTime = timers[box.id];
              return (
                <div
                  key={box.id}
                  className={`flex justify-between items-center px-4 py-3 rounded-xl border text-xs ${isWinner
                      ? "border-emerald-500/30 bg-emerald-500/10 dark:bg-emerald-500/5 text-emerald-700 dark:text-emerald-300"
                      : isDisq
                        ? "border-red-500/20 bg-red-500/10 dark:bg-red-500/5 text-red-700 dark:text-red-400"
                        : "border-border text-muted-foreground"
                    }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    <span className="font-bold truncate">{label}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono">
                    {reactionTime !== undefined && (
                      <span className="font-bold text-foreground">{reactionTime} ms</span>
                    )}
                    <span className="uppercase font-black tracking-wider text-xs">
                      {isWinner
                        ? t("projectorWinner")
                        : isDisq
                          ? t("projectorDisqualified")
                          : t("projectorCompleted")}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Cumulative Match Scores Footer */}
          {standings.length > 0 && Object.keys(scores).length > 0 && (
            <div className="mt-5 pt-4 border-t border-border/80 flex flex-wrap items-center justify-center gap-3">
              {standings.map((entry) => (
                <div
                  key={entry.key}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-muted/60 dark:bg-zinc-950/80 border border-border text-xs font-mono"
                >
                  <div
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: entry.color }}
                  />
                  <span className="text-muted-foreground truncate max-w-[120px]">{entry.label}:</span>
                  <span className="font-bold text-yellow-700 dark:text-yellow-400">{entry.score}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 5. IDLE STATE
  return (
    <div className="flex flex-col items-center">
      <div className="w-24 h-24 rounded-full bg-yellow-500/10 border-2 border-yellow-500/30 flex items-center justify-center mb-6 animate-pulse">
        <Timer className="w-10 h-10 text-yellow-600 dark:text-yellow-500" />
      </div>
      <h2 className="text-2xl font-black text-foreground/80 uppercase tracking-widest text-center">
        {t("projectorWaiting")}
      </h2>
      <span className="text-xs font-mono text-muted-foreground mt-2">
        {roundsLimit} {t("rounds")}
      </span>
    </div>
  );
});

export { FastestFingerPresenterView as PresenterView };
