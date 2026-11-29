import { useCallback, useState } from "react";
import { useLatest } from "@/hooks/infra/useLatest";
import type { Team } from "@/modes/types";
import { QuizScoringMode } from "@/types/enums";

export interface UseQuizScoringOptions {
  scoringMode: QuizScoringMode;
  pointsEnabled: boolean;
  sessionTeams?: readonly Team[];
  updateTeamScore?: (teamId: string, delta: number) => void;
}

export function useQuizScoring({
  scoringMode,
  pointsEnabled,
  sessionTeams = [],
  updateTeamScore,
}: UseQuizScoringOptions) {
  const [sharedScore, setSharedScore] = useState(0);

  const scoringModeRef = useLatest(scoringMode);
  const pointsEnabledRef = useLatest(pointsEnabled);
  const sessionTeamsRef = useLatest(sessionTeams);
  const updateTeamScoreRef = useLatest(updateTeamScore);

  const resetSharedScore = useCallback(() => {
    setSharedScore(0);
  }, []);

  const awardScore = useCallback(
    (targetId: string | null, delta: number) => {
      if (!pointsEnabledRef.current || delta === 0) return;

      if (scoringModeRef.current === QuizScoringMode.SharedScore) {
        setSharedScore((prev) => Math.max(0, prev + delta));
        return;
      }

      if (!targetId) return;
      const team = sessionTeamsRef.current.find((item) => item.id === targetId);
      const updateFn = updateTeamScoreRef.current;
      if (!team || !updateFn) return;
      const clampedDelta = team.score + delta < 0 ? -team.score : delta;
      if (clampedDelta !== 0) {
        updateFn(targetId, clampedDelta);
      }
    },
    [pointsEnabledRef, scoringModeRef, sessionTeamsRef, updateTeamScoreRef]
  );

  return {
    sharedScore,
    awardScore,
    resetSharedScore,
  };
}
