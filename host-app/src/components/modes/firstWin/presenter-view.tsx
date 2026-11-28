import { memo } from "react";
import { Trophy, Timer, Target } from "lucide-react";
import { ButtonBox, RoundStatus, ButtonAssignmentMode, Team, GameFormat, OperatingMode } from "../../../modes/types";
import { getButtonDisplayLabel } from "../../../modes/config";
import { useT } from "../../../contexts/I18nContext";

interface FirstWinPresenterViewProps {
  roundStatus: RoundStatus;
  winnerId: number | null;
  boxes: ButtonBox[];
  timers: Record<number, number>;
  assignmentMode?: ButtonAssignmentMode;
  boxAssignments?: Record<number, string>;
  sessionTeams?: Team[];
  gameFormat?: GameFormat;
}

export const FirstWinPresenterView = memo(function FirstWinPresenterView({
  roundStatus,
  winnerId,
  boxes,
  timers,
  gameFormat = GameFormat.Team,
  boxAssignments = {},
  sessionTeams = [],
}: FirstWinPresenterViewProps) {
  const t = useT();
  const winnerIndex = winnerId !== null ? boxes.findIndex((b) => b.id === winnerId) : -1;
  const winnerBox = winnerIndex !== -1 ? boxes[winnerIndex] : undefined;
  const assignedTeamId = winnerId !== null ? boxAssignments[winnerId] : undefined;
  const assignedTeam = assignedTeamId ? sessionTeams.find((t) => t.id === assignedTeamId) : null;

  const winnerName = winnerBox
    ? getButtonDisplayLabel({
      box: winnerBox,
      ordinal: winnerIndex + 1,
      mode: OperatingMode.FirstWin,
      gameFormat,
      assignedTeam,
      t,
    })
    : winnerId !== null
      ? `${t("buttonBoxPrefix")}${winnerId}`
      : "";
  const winnerColor = assignedTeam?.color || winnerBox?.color || "#10b981";
  const formatMs = (ms: number) => (ms / 1000).toFixed(2) + "s";

  if ((roundStatus === RoundStatus.Checking || roundStatus === RoundStatus.Finished) && winnerId !== null) {
    return (
      <div className="flex flex-col items-center animate-in zoom-in duration-300">
        <div className="relative mb-6">
          <div
            style={{ backgroundColor: winnerColor }}
            className="absolute inset-0 rounded-full opacity-10 animate-ping duration-1000"
          />
          <div
            style={{ backgroundColor: winnerColor }}
            className="absolute inset-0 rounded-full opacity-20 scale-110 blur-sm"
          />
          <div
            style={{ backgroundColor: winnerColor }}
            className="w-40 h-40 rounded-full flex items-center justify-center border-4 border-white/20 shadow-2xl relative z-10"
          >
            <Trophy className="w-16 h-16 text-zinc-950 fill-zinc-950 opacity-90" />
          </div>
        </div>
        <h2 className="text-muted-foreground font-black tracking-widest text-lg uppercase">
          {t("winnerLabel")}
        </h2>
        <h1
          className="text-5xl md:text-7xl font-black mt-2 tracking-wide text-foreground uppercase"
          style={{ textShadow: `0 0 40px ${winnerColor}60` }}
        >
          {winnerName}
        </h1>
        {winnerBox && timers[winnerBox.id] ? (
          <div className="mt-8 px-6 py-2.5 rounded-full border border-border bg-card/80 dark:bg-zinc-900/60 font-mono text-muted-foreground flex items-center gap-2">
            <Timer className="w-4 h-4 text-rose-600 dark:text-rose-500" />
            <span>{t("reactionTime")}: {formatMs(timers[winnerBox.id] ?? 0)}</span>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      <div className="w-24 h-24 rounded-full bg-red-500/10 border-2 border-red-500/30 flex items-center justify-center mb-6 animate-pulse">
        <Target className="w-10 h-10 text-red-600 dark:text-red-500" />
      </div>
      <h2 className="text-2xl font-black text-foreground/80 uppercase tracking-widest text-center">
        {roundStatus === RoundStatus.Active ? t("statusActive") : t("projectorWaiting")}
      </h2>
      <div className="flex flex-wrap justify-center gap-4 mt-8">
        {boxes.map((box, idx) => {
          const assignedTeamId = boxAssignments[box.id];
          const assignedTeam = assignedTeamId ? sessionTeams.find((t) => t.id === assignedTeamId) : null;
          const label = getButtonDisplayLabel({
            box,
            ordinal: idx + 1,
            mode: OperatingMode.FirstWin,
            gameFormat,
            assignedTeam,
            t,
          });
          return (
            <div
              key={box.id}
              className="px-4 py-2 rounded-xl bg-card/80 dark:bg-zinc-900/80 border border-border text-xs font-bold text-foreground"
            >
              {label}
            </div>
          );
        })}
      </div>
    </div>
  );
});

export { FirstWinPresenterView as PresenterView };
