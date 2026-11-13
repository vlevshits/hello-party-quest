import type { ScoreboardTeam } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { TriviaTeamLockoutPanel } from "../shared";

export interface GuessPictureTeamPanelProps {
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
}: GuessPictureTeamPanelProps) {
  const t = useT();

  return (
    <TriviaTeamLockoutPanel
      teams={Object.values(teams)}
      activeTeamId={activeTeamId}
      isBuzzed={isBuzzed}
      stagePoints={stagePoints}
      onCorrect={onCorrect}
      onIncorrect={onIncorrect}
      correctLabel={t("pictureCorrectBtn")}
      incorrectLabel={t("pictureIncorrectBtn")}
    />
  );
}
