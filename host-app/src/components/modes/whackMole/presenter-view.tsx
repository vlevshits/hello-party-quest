import { memo } from "react";
import { Target, Trophy } from "lucide-react";
import { ButtonBox, RoundStatus } from "../../../modes/types";
import { useT } from "../../../contexts/I18nContext";

interface WhackMolePresenterViewProps {
  roundStatus: RoundStatus;
  moleBoxId: number | null;
  moleScore: number;
  moleMisses: number;
  moleScoreLimit: number;
  moleTimeLimit: number;
  moleTimeRemaining: number;
  boxes: ButtonBox[];
}

export const WhackMolePresenterView = memo(function WhackMolePresenterView({
  roundStatus,
  moleBoxId,
  moleScore,
  moleMisses,
  moleScoreLimit,
  moleTimeLimit,
  moleTimeRemaining,
  boxes,
}: WhackMolePresenterViewProps) {
  const t = useT();
  if (roundStatus === RoundStatus.Finished) {
    return (
      <div className="flex flex-col items-center animate-in zoom-in duration-300">
        <div className="w-32 h-32 rounded-full bg-pink-500/10 border-4 border-pink-500/40 flex items-center justify-center mb-8 shadow-2xl shadow-pink-500/10">
          <Trophy className="w-14 h-14 text-pink-600 dark:text-pink-400" />
        </div>
        <h1 className="text-4xl md:text-6xl font-black text-pink-600 dark:text-pink-400 uppercase tracking-wider">
          {t("statusFinished").toUpperCase()}
        </h1>

        <div className="mt-8 flex gap-8 font-mono">
          <div className="bg-card/90 dark:bg-zinc-900 border border-border px-8 py-5 rounded-3xl flex flex-col items-center">
            <span className="text-xs font-black text-muted-foreground uppercase tracking-widest">{t("moleScoreLabel")}</span>
            <span className="text-3xl font-black text-foreground mt-1">
              {moleScore} / {moleScoreLimit}
            </span>
          </div>
          <div className="bg-card/90 dark:bg-zinc-900 border border-border px-8 py-5 rounded-3xl flex flex-col items-center">
            <span className="text-xs font-black text-muted-foreground uppercase tracking-widest">{t("moleMissLabel")}</span>
            <span className="text-3xl font-black text-foreground mt-1">{moleMisses}</span>
          </div>
        </div>
      </div>
    );
  }

  if (roundStatus === RoundStatus.Active) {
    const activeMoleBox = boxes.find((b) => b.id === moleBoxId);
    const moleOrdinalIndex = activeMoleBox ? boxes.findIndex((b) => b.id === activeMoleBox.id) : -1;
    const moleOrdinal = moleOrdinalIndex >= 0 ? moleOrdinalIndex + 1 : moleBoxId;

    return (
      <div className="w-full max-w-4xl flex flex-col items-center animate-in zoom-in duration-300">
        <div className="flex gap-6 w-full max-w-2xl justify-center mb-8">
          <div className="flex-1 bg-card/90 dark:bg-zinc-900 border border-border p-6 rounded-3xl flex flex-col items-center font-mono">
            <span className="text-xs font-black text-muted-foreground uppercase tracking-widest">{t("moleScoreLabel")}</span>
            <span className="text-4xl font-black text-pink-600 dark:text-pink-500 mt-1">{moleScore}</span>
            <span className="text-xs text-muted-foreground mt-1">{t("targetScore").toUpperCase()}: {moleScoreLimit}</span>
          </div>

          <div className="flex-1 bg-card/90 dark:bg-zinc-900 border border-border p-6 rounded-3xl flex flex-col items-center font-mono">
            <span className="text-xs font-black text-muted-foreground uppercase tracking-widest">{t("moleMissLabel")}</span>
            <span className="text-4xl font-black text-red-600 dark:text-red-500 mt-1">{moleMisses}</span>
          </div>

          <div className="flex-1 bg-card/90 dark:bg-zinc-900 border border-border p-6 rounded-3xl flex flex-col items-center font-mono">
            <span className="text-xs font-black text-muted-foreground uppercase tracking-widest">{t("moleTimeLabel")}</span>
            <span className="text-4xl font-black text-foreground mt-1">{moleTimeRemaining}s</span>
            <span className="text-xs text-muted-foreground mt-1">{t("timeLimit").toUpperCase()}: {moleTimeLimit}s</span>
          </div>
        </div>

        {moleTimeLimit > 0 && (
          <div className="w-full max-w-2xl bg-muted dark:bg-zinc-950 rounded-full h-3 border border-border p-0.5 mb-12">
            <div
              style={{ width: `${(moleTimeRemaining / moleTimeLimit) * 100}%` }}
              className="h-full rounded-full bg-pink-500/80 transition-all duration-1000 shadow-md shadow-pink-500/25"
            />
          </div>
        )}

        {activeMoleBox ? (
          <div className="flex flex-col items-center animate-bounce duration-1000">
            <div
              style={{
                backgroundColor: activeMoleBox.color && activeMoleBox.color !== "#000000" ? activeMoleBox.color : "#ff6600",
                boxShadow: `0 0 65px ${activeMoleBox.color && activeMoleBox.color !== "#000000" ? activeMoleBox.color : "#ff6600"}90`,
              }}
              className="w-48 h-48 rounded-full border-4 border-white/30 flex flex-col items-center justify-center animate-pulse"
            >
              <Target className="w-14 h-14 text-zinc-950 opacity-80 animate-spin duration-3000" />
              <span className="text-3xl font-black font-mono text-zinc-950 mt-0.5 drop-shadow-md">
                {t("ordinalPrefix")}{moleOrdinal}
              </span>
            </div>
            <div className="flex items-center gap-3 mt-6">
              <span className="text-4xl md:text-6xl font-black uppercase text-orange-600 dark:text-orange-400 tracking-wider">
                {t("hitMoleTarget")}
              </span>
              <span className="text-4xl md:text-6xl font-black font-mono text-white bg-orange-500/90 px-5 py-1 rounded-2xl shadow-xl border-2 border-orange-400/80">
                {t("ordinalPrefix")}{moleOrdinal}
              </span>
            </div>
          </div>
        ) : (
          <div className="text-muted-foreground font-bold uppercase tracking-wider animate-pulse">
            {t("awaitingNextMole")}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      <div className="w-24 h-24 rounded-full bg-pink-500/10 border-2 border-pink-500/30 flex items-center justify-center mb-6 animate-pulse">
        <Target className="w-10 h-10 text-pink-600 dark:text-pink-500" />
      </div>
      <h2 className="text-2xl font-black text-foreground/80 uppercase tracking-widest text-center">
        {t("projectorWaiting")}
      </h2>
    </div>
  );
});

export { WhackMolePresenterView as PresenterView };
