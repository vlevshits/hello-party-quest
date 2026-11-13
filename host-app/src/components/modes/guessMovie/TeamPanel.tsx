import type { ScoreboardTeam } from "@/components/ui";
import { TriviaTeamLockoutPanel } from "../shared";

export interface GuessMovieTeamPanelProps {
  teams: Record<string, ScoreboardTeam>;
  activeTeamId: string | null;
  isBuzzed: boolean;
  stagePoints: number;
  onCorrect: () => void;
  onIncorrect: () => void;
}

export function TeamPanel({
  teams,
  activeTeamId,
  isBuzzed,
  stagePoints,
  onCorrect,
  onIncorrect,
}: GuessMovieTeamPanelProps) {
  return (
    <TriviaTeamLockoutPanel
      teams={Object.values(teams)}
      activeTeamId={activeTeamId}
      isBuzzed={isBuzzed}
      stagePoints={stagePoints}
      onCorrect={onCorrect}
      onIncorrect={onIncorrect}
    />
  );
}
