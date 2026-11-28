import { CheckCircle2, XCircle } from "lucide-react";
import { Button, Scoreboard, type ScoreboardTeam } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";

export interface TriviaTeamLockoutPanelProps {
  teams: ScoreboardTeam[];
  activeTeamId: string | number | null;
  isBuzzed: boolean;
  stagePoints: number;
  onCorrect: () => void;
  onIncorrect: () => void;
  correctLabel?: string;
  incorrectLabel?: string;
}

/**
 * Shared buzzed-team lockout banner and live scoreboard for trivia modes.
 */
export function TriviaTeamLockoutPanel({
  teams,
  activeTeamId,
  isBuzzed,
  stagePoints,
  onCorrect,
  onIncorrect,
  correctLabel,
  incorrectLabel,
}: TriviaTeamLockoutPanelProps) {
  const t = useT();
  const activeTeam =
    activeTeamId !== null && activeTeamId !== undefined
      ? teams.find((team) => String(team.id) === String(activeTeamId)) ?? null
      : null;

  return (
    <div className="flex flex-col gap-4">
      {isBuzzed && activeTeam && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/40 rounded-2xl flex flex-col items-center justify-center gap-3 text-center animate-in zoom-in-95 duration-200">
          <span className="text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider relative inline-flex items-center justify-center">
            <span className="absolute -left-5 w-2.5 h-2.5 rounded-full bg-amber-500 dark:bg-amber-400 animate-ping" />
            <span className="absolute -left-5 w-2.5 h-2.5 rounded-full bg-amber-500 dark:bg-amber-400" />
            <span>{t("buzzedIn")}</span>
          </span>
          <h3 className="text-lg font-extrabold text-foreground">{activeTeam.name}</h3>

          <div className="flex items-center gap-3 w-full max-w-sm mt-1">
            <Button
              variant="primary"
              onClick={onCorrect}
              className="flex-1 min-h-11 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 cursor-pointer"
            >
              <CheckCircle2 className="w-5 h-5" /> {correctLabel ?? t("correct")} (+{stagePoints})
            </Button>
            <Button
              variant="secondary"
              onClick={onIncorrect}
              className="flex-1 min-h-11 bg-red-600 hover:bg-red-500 text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-red-950/40 cursor-pointer"
            >
              <XCircle className="w-5 h-5" /> {incorrectLabel ?? t("incorrect")}
            </Button>
          </div>
        </div>
      )}

      <Scoreboard teams={teams} activeTeamId={activeTeamId} showReset={false} />
    </div>
  );
}
