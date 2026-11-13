import { Trophy, Lock } from "lucide-react";
import { TranslateFn } from "../../../hooks/useI18n";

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
  t: TranslateFn;
  onResetGame?: () => void;
  title?: string;
  showReset?: boolean;
  className?: string;
}

export function Scoreboard({
  teams,
  activeTeamId,
  t,
  onResetGame,
  title,
  showReset = true,
  className = ""
}: ScoreboardProps) {
  if (!teams || teams.length === 0) return null;

  return (
    <div
      className={`bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex flex-col gap-3 backdrop-blur-md shadow-xl transition-all ${className}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider font-sans flex items-center gap-1.5">
          <Trophy className="w-3.5 h-3.5 text-amber-400" />
          {title || t("scoreboard")}
        </span>

        {showReset && onResetGame && (
          <button
            type="button"
            onClick={onResetGame}
            className="min-h-11 px-2 text-[10px] text-zinc-500 hover:text-zinc-300 font-mono underline transition-colors cursor-pointer"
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
                  ? "bg-red-950/20 border-red-500/30 text-red-300 opacity-60"
                  : isActive
                    ? "bg-amber-500/10 border-amber-500/50 text-amber-200 shadow-sm shadow-amber-950/20"
                    : "bg-zinc-950/60 border-zinc-800/80 text-zinc-300 hover:border-zinc-700/80"
                }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {isLocked ? (
                  <Lock className="w-3.5 h-3.5 text-red-400 shrink-0" />
                ) : (
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: team.color || "#10b981" }}
                  />
                )}
                <span className="text-xs font-semibold truncate">{team.name}</span>
                {team.buttonKey && (
                  <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                    [{team.buttonKey}]
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isLocked && (
                  <span className="text-[9px] uppercase font-bold text-red-400 bg-red-500/10 px-1.5 py-0.5 rounded-full border border-red-500/20">
                    {t("lockedOut")}
                  </span>
                )}
                {team.statusLabel && !isLocked && (
                  <span className="text-[9px] uppercase font-bold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded-full border border-amber-500/20">
                    {team.statusLabel}
                  </span>
                )}
                {team.score !== undefined && (
                  <span className="text-sm font-mono font-bold text-rose-400">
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
