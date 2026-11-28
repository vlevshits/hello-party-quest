import { memo } from "react";
import { CheckCircle2, XCircle, Target, Trophy } from "lucide-react";
import { ButtonBox, RoundStatus, RoundResult, RoundResultType } from "../../../modes/types";
import { Language, useI18n } from "../../../hooks/useI18n";

interface ColorMatchPresenterViewProps {
  roundStatus: RoundStatus;
  targetBoxId: number | null;
  boxColors?: Record<number, string>;
  roundResult: RoundResultType;
  boxes: ButtonBox[];
  currentRound?: number;
  roundsLimit?: number;
  score?: number;
  misses?: number;
}

function getColorName(hex: string, lang: Language): string {
  const h = hex.toLowerCase();
  const names: Record<string, { en: string; ru: string }> = {
    "#ff0000": { en: "Red", ru: "Красный" },
    "#00ff00": { en: "Green", ru: "Зеленый" },
    "#0000ff": { en: "Blue", ru: "Синий" },
    "#ffff00": { en: "Yellow", ru: "Желтый" },
    "#ff00ff": { en: "Magenta", ru: "Пурпурный" },
    "#00ffff": { en: "Cyan", ru: "Голубой" },
    "#ff8000": { en: "Orange", ru: "Оранжевый" },
    "#8000ff": { en: "Purple", ru: "Фиолетовый" },
    "#ff0080": { en: "Pink", ru: "Розовый" },
  };
  return names[h]?.[lang] || names[h]?.en || hex;
}

export const ColorMatchPresenterView = memo(function ColorMatchPresenterView({
  roundStatus,
  targetBoxId,
  boxColors = {},
  roundResult,
  boxes,
  currentRound = 0,
  roundsLimit = 5,
  score = 0,
  misses = 0,
}: ColorMatchPresenterViewProps) {
  const { language, t } = useI18n();
  const targetBox = boxes.find((b) => b.id === targetBoxId);
  const targetColorHex = targetBoxId !== null ? (boxColors[targetBoxId] || targetBox?.color || "#FF0000") : null;

  const isGameCompleted = roundStatus === RoundStatus.Finished && currentRound >= roundsLimit;

  if (isGameCompleted) {
    return (
      <div className="flex flex-col items-center animate-in zoom-in duration-300">
        <div className="w-28 h-28 rounded-full flex items-center justify-center border-4 border-pink-500/40 shadow-2xl mb-6 bg-pink-500/15 dark:bg-pink-500/20 shadow-pink-500/30">
          <Trophy className="w-14 h-14 text-pink-600 dark:text-pink-400 animate-bounce" />
        </div>
        <h1 className="text-4xl md:text-6xl font-black tracking-wide uppercase text-pink-600 dark:text-pink-400">
          {t("gameCompleted")}
        </h1>
        <div className="mt-6 flex items-center gap-6 bg-card/90 dark:bg-zinc-900/80 border border-border px-6 py-4 rounded-2xl">
          <div className="flex flex-col items-center">
            <span className="text-[10px] uppercase font-mono text-muted-foreground">{t("rounds")}</span>
            <span className="text-2xl font-black font-mono text-foreground">{currentRound} / {roundsLimit}</span>
          </div>
          <div className="w-px h-8 bg-border" />
          <div className="flex flex-col items-center">
            <span className="text-[10px] uppercase font-mono text-muted-foreground">{t("score")}</span>
            <span className="text-2xl font-black font-mono text-emerald-700 dark:text-emerald-400">{score}</span>
          </div>
          <div className="w-px h-8 bg-border" />
          <div className="flex flex-col items-center">
            <span className="text-[10px] uppercase font-mono text-muted-foreground">{t("misses")}</span>
            <span className="text-2xl font-black font-mono text-red-600 dark:text-red-400">{misses}</span>
          </div>
        </div>
      </div>
    );
  }

  if (roundStatus === RoundStatus.Finished) {
    const success = roundResult === RoundResult.Success;
    return (
      <div className="flex flex-col items-center animate-in zoom-in duration-300">
        {currentRound > 0 && (
          <span className="text-xs font-mono font-bold text-pink-600 dark:text-pink-400 bg-pink-500/10 px-3 py-1 rounded-full border border-pink-500/20 mb-4 uppercase tracking-widest">
            {t("rounds")} {currentRound} / {roundsLimit}
          </span>
        )}
        <div
          className={`w-32 h-32 rounded-full flex items-center justify-center border-4 border-white/20 shadow-2xl mb-6 ${success ? "bg-emerald-500 shadow-emerald-500/20" : "bg-red-500 shadow-red-500/20"
            }`}
        >
          {success ? <CheckCircle2 className="w-16 h-16 text-zinc-950" /> : <XCircle className="w-16 h-16 text-zinc-950" />}
        </div>
        <h1
          className={`text-4xl md:text-6xl font-black tracking-wide uppercase ${success ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
            }`}
        >
          {success ? t("statusSuccess") : t("statusFailed")}
        </h1>
        <p className="text-muted-foreground text-sm mt-3 text-center max-w-sm">
          {success ? t("correctButtonPressed") : t("wrongButtonPressed")}
        </p>
      </div>
    );
  }

  if (roundStatus === RoundStatus.Active && targetColorHex) {
    return (
      <div className="flex flex-col items-center animate-in zoom-in duration-300">
        {currentRound > 0 && (
          <span className="text-xs font-mono font-bold text-pink-600 dark:text-pink-400 bg-pink-500/10 px-3 py-1 rounded-full border border-pink-500/20 mb-6 uppercase tracking-widest">
            {t("rounds")} {currentRound} / {roundsLimit}
          </span>
        )}
        <div
          style={{
            backgroundColor: targetColorHex,
            boxShadow: `0 0 60px ${targetColorHex}90, 0 0 120px ${targetColorHex}40`,
          }}
          className="w-48 h-48 md:w-56 md:h-56 rounded-full border-4 border-black/15 dark:border-white/30 mb-8 animate-pulse duration-1000"
        />
        <h2 className="text-muted-foreground font-black tracking-widest text-xs uppercase">{t("targetColorLabel")}</h2>
        <h1
          className="text-4xl md:text-6xl font-black mt-2 text-foreground uppercase tracking-wide"
          style={{ textShadow: `0 0 30px ${targetColorHex}80` }}
        >
          {getColorName(targetColorHex, language)}
        </h1>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      <div className="w-24 h-24 rounded-full bg-pink-500/10 border-2 border-pink-500/30 flex items-center justify-center mb-6 animate-pulse">
        <Target className="w-10 h-10 text-pink-600 dark:text-pink-400" />
      </div>
      <h2 className="text-2xl font-black text-foreground/80 uppercase tracking-widest text-center">
        {t("projectorWaiting")}
      </h2>
    </div>
  );
});

export { ColorMatchPresenterView as PresenterView };
