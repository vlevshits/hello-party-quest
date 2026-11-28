import { Trophy, Lock } from "lucide-react";
import { useT } from "../../../contexts/I18nContext";

export interface ScoreboardTeam {
  id: string | number;
  name: string;
  buttonKey?: string;
  score?: number;
  isLockedOut?: boolean;
  color?: string;
  statusLabel?: string;
}

export interface ScoreboardProps {
  teams: ScoreboardTeam[];
  activeTeamId?: string | number | null;
  onResetGame?: () => void;
  title?: string;
  showReset?: boolean;
  className?: string;
}

export function Scoreboard({
  teams,
  activeTeamId,
  onResetGame,
  title,
  showReset = true,
  className = ""
}: ScoreboardProps) {
  const t = useT();
  if (!teams || teams.length === 0) return null;

  return (
    <div
      className={`bg-card/80 dark:bg-zinc-900/40 border border-border/80 rounded-2xl p-4 flex flex-col gap-3 backdrop-blur-md shadow-lg shadow-zinc-900/5 dark:shadow-xl transition-all ${className}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans flex items-center gap-1.5">
          <Trophy className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          {title || t("scoreboard")}
        </span>

        {showReset && onResetGame && (
          <button
            type="button"
            onClick={onResetGame}
            className="min-h-11 px-2 text-[10px] text-muted-foreground hover:text-foreground font-mono underline transition-colors cursor-pointer"
          >
            {t("resetGame")}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {teams.map((team) => {
          const isActive =
            activeTeamId !== undefined &&
            activeTeamId !== null &&
            String(activeTeamId) === String(team.id);
          const isLocked = team.isLockedOut;

          return (
            <div
              key={team.id}
              className={`p-3 rounded-xl border flex items-center justify-between transition-all ${isLocked
                  ? "bg-red-500/10 dark:bg-red-950/20 border-red-500/30 text-red-700 dark:text-red-300 opacity-70"
                  : isActive
                    ? "bg-amber-500/10 border-amber-500/50 text-amber-800 dark:text-amber-200 shadow-sm shadow-amber-500/10 dark:shadow-amber-950/20"
                    : "bg-muted/50 dark:bg-zinc-950/60 border-border/80 text-foreground hover:border-border"
                }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {isLocked ? (
                  <Lock className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                ) : (
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: team.color || "#10b981" }}
                  />
                )}
                <span className="text-xs font-semibold truncate">{team.name}</span>
                {team.buttonKey && (
                  <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                    [{team.buttonKey}]
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isLocked && (
                  <span className="text-[9px] uppercase font-bold text-red-700 dark:text-red-400 bg-red-500/10 px-1.5 py-0.5 rounded-full border border-red-500/20">
                    {t("lockedOut")}
                  </span>
                )}
                {team.statusLabel && !isLocked && (
                  <span className="text-[9px] uppercase font-bold text-amber-700 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded-full border border-amber-500/20">
                    {team.statusLabel}
                  </span>
                )}
                {team.score !== undefined && (
                  <span className="text-sm font-mono font-bold text-rose-600 dark:text-rose-400">
                    {team.score} {team.score === 1 ? t("pointSingular") : t("points")}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
