import { memo } from "react";
import { Trophy, AlertTriangle, Radio, UserCheck, Target, Zap } from "lucide-react";
import { ButtonBox, RoundStatus } from "../../../modes/types";
import { useT } from "../../../contexts/I18nContext";

interface EliminationPresenterViewProps {
  roundStatus: RoundStatus;
  elimPressTimestamps: Record<number, number>;
  elimEliminatedIds: number[];
  elimRound: number;
  elimWinnerId: number | null;
  boxes: ButtonBox[];
}

export const EliminationPresenterView = memo(function EliminationPresenterView({
  roundStatus,
  elimPressTimestamps,
  elimEliminatedIds,
  elimRound,
  elimWinnerId,
  boxes,
}: EliminationPresenterViewProps) {
  const t = useT();
  const activeCount = boxes.filter((b) => !elimEliminatedIds.includes(b.id)).length;
  const pressedEntries = Object.entries(elimPressTimestamps)
    .map(([id, ts]) => ({ id: Number(id), ts }))
    .sort((a, b) => a.ts - b.ts);

  // Winner Screen
  if (elimWinnerId !== null && elimWinnerId !== undefined) {
    const winnerBox = boxes.find((b) => b.id === elimWinnerId);
    return (
      <div className="flex flex-col items-center w-full max-w-4xl animate-in zoom-in duration-300">
        {winnerBox ? (
          <div className="flex flex-col items-center mb-8">
            <div className="relative mb-6">
              <div
                style={{ backgroundColor: winnerBox.color }}
                className="absolute inset-0 rounded-full opacity-20 animate-ping duration-1000"
              />
              <div
                style={{ backgroundColor: winnerBox.color }}
                className="w-40 h-40 rounded-full flex items-center justify-center border-4 border-white/20 shadow-2xl relative z-10 animate-pulse"
              >
                <Trophy className="w-20 h-20 text-zinc-950 fill-zinc-950 opacity-90" />
              </div>
            </div>
            <h2 className="text-muted-foreground font-black tracking-widest text-sm uppercase">
              {t("elimRoundLabel")} {elimRound} • {t("elimWinnerLabel")}
            </h2>
            <h1
              className="text-6xl font-black mt-2 text-foreground uppercase tracking-tight"
              style={{ textShadow: `0 0 40px ${winnerBox.color}80` }}
            >
              {winnerBox.name}
            </h1>
          </div>
        ) : (
          <div className="flex flex-col items-center mb-8">
            <div className="w-20 h-20 rounded-full bg-secondary flex items-center justify-center mb-4">
              <AlertTriangle className="w-10 h-10 text-orange-600 dark:text-orange-400" />
            </div>
            <h1 className="text-3xl font-black text-foreground/80 uppercase tracking-widest">
              {t("roundCompleted")}
            </h1>
          </div>
        )}

        <div className="w-full max-w-2xl bg-card/90 dark:bg-zinc-900/80 border border-border rounded-3xl p-6 font-mono backdrop-blur-md">
          <h4 className="text-xs font-black text-muted-foreground uppercase tracking-widest mb-4">{t("leaderboard")}</h4>
          <div className="flex flex-col gap-3">
            {boxes.map((box) => {
              const isWinner = box.id === elimWinnerId;
              const isElim = elimEliminatedIds.includes(box.id);
              return (
                <div
                  key={box.id}
                  className={`flex justify-between items-center px-4 py-3 rounded-xl border text-xs font-bold ${isWinner
                      ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : isElim
                        ? "border-red-500/20 bg-red-500/5 text-red-600/60 dark:text-red-500/50 line-through"
                        : "border-border text-foreground"
                    }`}
                >
                  <span className="font-bold">{box.name}</span>
                  <span className="uppercase font-black tracking-wider">
                    {isWinner ? t("projectorWinner") : isElim ? t("projectorEliminated") : t("projectorActive")}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Get Ready Waiting Phase
  if (roundStatus === RoundStatus.Waiting) {
    return (
      <div className="flex flex-col items-center justify-center text-center animate-in zoom-in duration-200">
        <div className="relative mb-6">
          <div className="absolute inset-0 rounded-full bg-red-500/20 animate-ping duration-750" />
          <div className="w-36 h-36 rounded-full bg-red-500/20 border-4 border-red-500 flex items-center justify-center relative z-10 shadow-lg shadow-red-500/20">
            <Zap className="w-16 h-16 text-red-600 dark:text-red-400 fill-red-600 dark:fill-red-400 animate-pulse" />
          </div>
        </div>
        <h2 className="text-4xl font-black text-red-600 dark:text-red-400 uppercase tracking-widest">
          {t("ffGetReady")}
        </h2>
        <p className="text-muted-foreground text-sm mt-3 font-mono">
          {t("ffWaitDesc")}
        </p>
      </div>
    );
  }

  // Active / Finished Round Phase
  if (roundStatus === RoundStatus.Active || roundStatus === RoundStatus.Finished) {
    return (
      <div className="w-full max-w-5xl flex flex-col md:flex-row gap-8 animate-in zoom-in duration-300">
        <div className="flex-1 bg-card/85 dark:bg-zinc-900/60 border border-border/80 rounded-3xl p-6 font-mono backdrop-blur-md">
          <h4 className="text-xs font-black text-muted-foreground uppercase tracking-widest mb-4">
            {t("elimRoundLabel")} {elimRound} • {t("playersStandings")}
          </h4>
          <div className="flex flex-col gap-3">
            {boxes.map((box) => {
              const isElim = elimEliminatedIds.includes(box.id);
              const hasPressed = elimPressTimestamps[box.id] !== undefined;

              return (
                <div
                  key={box.id}
                  className={`flex items-center justify-between px-4 py-3.5 rounded-xl border text-xs transition duration-200 ${isElim
                      ? "border-red-500/20 bg-red-500/5 opacity-50 line-through text-red-700 dark:text-red-400"
                      : hasPressed
                        ? "border-emerald-500/30 bg-emerald-500/10 dark:bg-emerald-500/5 text-emerald-700 dark:text-emerald-300"
                        : "border-border bg-muted/40 dark:bg-zinc-950/20 text-foreground"
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      style={hasPressed && !isElim ? { backgroundColor: box.color } : undefined}
                      className={`w-7 h-7 rounded-full border flex items-center justify-center ${hasPressed && !isElim
                          ? "border-white/20"
                          : "bg-secondary dark:bg-zinc-700 border-border"
                        }`}
                    >
                      {hasPressed && !isElim && <UserCheck className="w-4 h-4 text-white" />}
                    </div>
                    <span className="font-bold">{box.name}</span>
                  </div>
                  <span className="uppercase font-black text-xs">
                    {isElim
                      ? t("projectorEliminated")
                      : hasPressed
                        ? t("projectorSafe")
                        : t("projectorWaitingLabel")}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex-1 bg-card/85 dark:bg-zinc-900/60 border border-border/80 rounded-3xl p-6 font-mono backdrop-blur-md">
          <h4 className="text-xs font-black text-muted-foreground uppercase tracking-widest mb-4">
            {t("elimPressOrder")}
          </h4>
          {pressedEntries.length === 0 ? (
            <div className="h-48 border border-dashed border-border rounded-2xl flex flex-col justify-center items-center text-muted-foreground text-xs font-bold uppercase tracking-wider">
              <Radio className="w-6 h-6 animate-pulse mb-3 text-emerald-700 dark:text-emerald-400" />
              {t("pressNow")}
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {pressedEntries.map((entry, idx) => {
                const box = boxes.find((b) => b.id === entry.id);
                const isFalseStart = entry.ts >= 999999;
                const isSlowest = (idx === activeCount - 1) || isFalseStart;
                const isAllPressed = pressedEntries.length === activeCount;

                return (
                  <div
                    key={entry.id}
                    className={`flex justify-between items-center px-4 py-3 rounded-xl border text-xs ${isSlowest && isAllPressed
                        ? "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400 font-bold"
                        : "border-border bg-muted/40 dark:bg-zinc-950/40 text-foreground"
                      }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-black text-muted-foreground">#{idx + 1}</span>
                      <span className="font-bold">{box ? box.name : `Player ${entry.id}`}</span>
                    </div>
                    <span className="font-bold">
                      {isFalseStart
                        ? t("ffDisqualifiedLabel")
                        : isSlowest && isAllPressed
                          ? `${entry.ts} ms (${t("projectorSlowest")})`
                          : `${entry.ts} ms`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Idle Standby Phase
  return (
    <div className="flex flex-col items-center text-center">
      <div className="w-24 h-24 rounded-full bg-red-500/10 border-2 border-red-500/30 flex items-center justify-center mb-6 animate-pulse">
        <Target className="w-10 h-10 text-red-600 dark:text-red-500" />
      </div>
      <h2 className="text-2xl font-black text-foreground/80 uppercase tracking-widest text-center">
        {t("projectorWaiting")}
      </h2>
      <p className="text-muted-foreground text-xs font-mono mt-2">
        {t("modeEliminationDesc")}
      </p>
    </div>
  );
});

export { EliminationPresenterView as PresenterView };

