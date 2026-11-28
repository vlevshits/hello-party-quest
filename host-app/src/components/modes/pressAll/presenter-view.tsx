import { memo } from "react";
import { CheckCircle2, UserCheck } from "lucide-react";
import { ButtonBox, RoundStatus, BoxEventStatus } from "../../../modes/types";
import { useT } from "../../../contexts/I18nContext";
import { ProjectorCardGrid } from "../../ProjectorView/projector-card-grid";

interface PressAllPresenterViewProps {
  roundStatus: RoundStatus;
  boxes: ButtonBox[];
  timers: Record<number, number>;
}

export const PressAllPresenterView = memo(function PressAllPresenterView({
  roundStatus,
  boxes,
  timers,
}: PressAllPresenterViewProps) {
  const t = useT();
  const totalPlayers = boxes.length;
  const isBoxPressed = (b: ButtonBox) =>
    b.isLocked ||
    b.lastEvent === BoxEventStatus.Success ||
    b.lastEvent === BoxEventStatus.Pressed ||
    (timers[b.id] ?? 0) > 0;
  const pressedPlayers = boxes.filter(isBoxPressed).length;
  const formatMs = (ms: number) => (ms / 1000).toFixed(2) + "s";

  if (roundStatus === RoundStatus.AllPressed) {
    return (
      <div className="flex flex-col items-center animate-in zoom-in duration-300">
        <div className="w-32 h-32 rounded-full bg-emerald-500 flex items-center justify-center border-4 border-white/20 shadow-2xl mb-6 shadow-emerald-500/20 animate-pulse">
          <CheckCircle2 className="w-16 h-16 text-zinc-950" />
        </div>
        <h1 className="text-4xl md:text-6xl font-black tracking-wide text-emerald-700 dark:text-emerald-400 uppercase">
          {t("statusAllPressed")}
        </h1>
        <p className="text-muted-foreground text-sm mt-3 uppercase tracking-wider">{t("statusSuccess")}</p>

        <ProjectorCardGrid defaultAutoMax={3} gap="md" className="mt-8 max-w-2xl w-full">
          {boxes.map((box) => (
            <div
              key={box.id}
              className="w-full h-full p-4 rounded-2xl bg-card/80 dark:bg-zinc-900/60 border border-border flex justify-between items-center text-xs font-mono text-muted-foreground"
            >
              <span>{box.name}</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-bold">{formatMs(timers[box.id] || 0)}</span>
            </div>
          ))}
        </ProjectorCardGrid>
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl flex flex-col items-center">
      <div className="flex items-center gap-3 mb-8 bg-card/80 dark:bg-zinc-900/80 border border-border rounded-2xl px-6 py-3">
        <span className="text-xs text-muted-foreground uppercase tracking-widest font-bold">{t("progress")}:</span>
        <span className="text-lg font-black text-emerald-700 dark:text-emerald-400">
          {pressedPlayers} / {totalPlayers}
        </span>
      </div>

      <ProjectorCardGrid defaultAutoMax={3} gap="lg" className="w-full">
        {boxes.map((box) => {
          const pressed = isBoxPressed(box);
          return (
            <div
              key={box.id}
              className={`w-full h-full p-6 rounded-2xl border-2 transition-all flex items-center justify-between ${pressed
                  ? "border-emerald-500/40 bg-emerald-500/10 dark:bg-emerald-500/5 opacity-100"
                  : "border-border bg-card/80 dark:bg-zinc-950/60 opacity-75"
                }`}
            >
              <div className="flex items-center gap-3">
                <div
                  style={pressed ? { backgroundColor: box.color } : undefined}
                  className={`w-10 h-10 rounded-full border flex items-center justify-center ${pressed
                      ? "border-white/10"
                      : "bg-secondary dark:bg-zinc-800 border-border"
                    }`}
                >
                  {pressed ? (
                    <UserCheck className="w-5 h-5 text-white" />
                  ) : (
                    <div className="w-2 h-2 rounded-full bg-muted-foreground animate-pulse" />
                  )}
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-foreground">{box.name}</span>
                  <span
                    className={`text-[10px] mt-0.5 ${pressed ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"
                      }`}
                  >
                    {pressed ? t("statusPressed") : t("projectorWaitingLabel")}
                  </span>
                </div>
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                {formatMs(timers[box.id] || 0)}
              </span>
            </div>
          );
        })}
      </ProjectorCardGrid>
    </div>
  );
});

export { PressAllPresenterView as PresenterView };
