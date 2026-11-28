import { memo } from "react";
import { Trophy, Flame, CheckCircle2 } from "lucide-react";
import { ButtonBox, RoundStatus, RoundResult, RoundResultType, BoxEventStatus } from "../../../modes/types";
import { useT } from "../../../contexts/I18nContext";

interface HotPotatoPresenterViewProps {
  roundStatus: RoundStatus;
  winnerId: number | null;
  hotBoxId: number | null;
  roundResult?: RoundResultType;
  boxes: ButtonBox[];
}

export const HotPotatoPresenterView = memo(function HotPotatoPresenterView({
  roundStatus,
  hotBoxId,
  roundResult,
  boxes,
}: HotPotatoPresenterViewProps) {
  const t = useT();
  if (roundStatus === RoundStatus.Finished) {
    const isExploded = roundResult === RoundResult.Failed;
    const explodedBox = isExploded ? boxes.find((b) => b.id === hotBoxId) : null;

    return (
      <div className="flex flex-col items-center animate-in zoom-in duration-300">
        <div
          className={`w-32 h-32 rounded-full flex items-center justify-center border-4 border-white/20 shadow-2xl mb-6 ${!isExploded ? "bg-emerald-500 shadow-emerald-500/20" : "bg-orange-600 shadow-orange-600/30 animate-bounce"
            }`}
        >
          {!isExploded ? <Trophy className="w-16 h-16 text-zinc-950" /> : <Flame className="w-16 h-16 text-zinc-950" />}
        </div>
        <h1
          className={`text-4xl md:text-6xl font-black tracking-wide uppercase ${!isExploded ? "text-emerald-700 dark:text-emerald-400" : "text-orange-600 dark:text-orange-500"
            }`}
        >
          {!isExploded ? t("hotPotatoWin") : t("hotPotatoLose")}
        </h1>

        {explodedBox && isExploded && (
          <div className="mt-8 text-center bg-orange-500/10 dark:bg-orange-950/15 border border-orange-500/30 dark:border-orange-900/30 px-8 py-5 rounded-3xl max-w-md">
            <span className="text-[10px] font-black text-orange-600 dark:text-orange-400 uppercase tracking-widest">{t("boom")}</span>
            <h3
              className="text-2xl font-black text-foreground mt-1 uppercase"
              style={{ textShadow: `0 0 20px ${explodedBox.color || "#f97316"}50` }}
            >
              {explodedBox.name || `Box #${explodedBox.id}`} {t("explodedSuffix")}
            </h3>
          </div>
        )}
      </div>
    );
  }

  if (roundStatus === RoundStatus.Active) {
    return (
      <div className="flex flex-col items-center">
        <div className="w-28 h-28 rounded-full bg-orange-500/10 border-2 border-orange-500/30 flex items-center justify-center mb-6 animate-pulse">
          <Flame className="w-12 h-12 text-orange-600 dark:text-orange-500 animate-pulse" />
        </div>
        <h2 className="text-3xl font-black text-orange-600 dark:text-orange-400 uppercase tracking-widest text-center animate-pulse">
          {t("modeHotPotato").toUpperCase()}
        </h2>
        <p className="text-muted-foreground text-sm mt-3 text-center max-w-sm leading-relaxed">
          {t("hotPotatoInfo")}
        </p>

        <div className="flex flex-wrap justify-center gap-4 mt-8">
          {boxes.map((box) => {
            const pressed = box.lastEvent === BoxEventStatus.Pressed || box.isLocked;
            return (
              <div
                key={box.id}
                className={`px-6 py-3 rounded-2xl border-2 font-bold text-xs uppercase flex items-center gap-2 ${pressed
                    ? "border-emerald-500/40 bg-emerald-500/10 dark:bg-emerald-500/5"
                    : "border-border bg-card/70 dark:bg-transparent"
                  }`}
              >
                {pressed && <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />}
                <span className={pressed ? "text-emerald-700 dark:text-emerald-300" : "text-muted-foreground"}>
                  {box.name}: {pressed ? t("projectorSafe") : t("projectorWaitingLabel")}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      <div className="w-24 h-24 rounded-full bg-orange-500/10 border-2 border-orange-500/30 flex items-center justify-center mb-6 animate-pulse">
        <Flame className="w-10 h-10 text-orange-600 dark:text-orange-500" />
      </div>
      <h2 className="text-2xl font-black text-foreground/80 uppercase tracking-widest text-center">
        {t("projectorWaiting")}
      </h2>
    </div>
  );
});

export { HotPotatoPresenterView as PresenterView };
