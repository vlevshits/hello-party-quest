import { useCallback, useMemo, useState } from "react";
import { enumCodec } from "../../lib/storage";
import { ScoringMode, StorageKey } from "../../types/enums";
import { StageLeaderboardEntry, Team } from "../../types/team";
import { usePersistentState } from "../infra/usePersistentState";
import {
  applyStageScoresToTeams,
  buildRankedEntriesFromAttempts,
  buildStageLeaderboard,
  calculateGrandPrixPoints as calculateGrandPrixPointsPure,
  StageRankingInput,
  StageTurnAttempt,
} from "./teamReducers";

const SCORING_MODE_CODEC = enumCodec(Object.values(ScoringMode), ScoringMode.Raw);

export function useStageScoring(
  sessionTeams: Team[],
  updateSessionTeamsFunctional: (updater: (prev: Team[]) => Team[]) => void
) {
  const [scoringMode, setScoringMode] = usePersistentState(
    StorageKey.ScoringMode,
    SCORING_MODE_CODEC
  );

  const [stageLeaderboard, setStageLeaderboard] = useState<StageLeaderboardEntry[]>([]);
  const [pendingStageMap, setPendingStageMap] = useState<Record<string, StageTurnAttempt>>({});
  const [stagePointsFinalized, setStagePointsFinalized] = useState<boolean>(false);

  const calculateGrandPrixPoints = useCallback((rank: number): number => {
    return calculateGrandPrixPointsPure(rank);
  }, []);

  const applyStageRankingPoints = useCallback(
    (entries: StageRankingInput[]) => {
      const updatedLeaderboard = buildStageLeaderboard(entries, sessionTeams, scoringMode);
      setStageLeaderboard(updatedLeaderboard);
      setStagePointsFinalized(true);

      updateSessionTeamsFunctional((prev) =>
        applyStageScoresToTeams(prev, updatedLeaderboard)
      );
    },
    [sessionTeams, scoringMode, updateSessionTeamsFunctional]
  );

  const recordStageTurnResult = useCallback(
    (attempt: StageTurnAttempt) => {
      const baseMap = stagePointsFinalized ? {} : pendingStageMap;
      const nextMap = { ...baseMap, [attempt.teamId]: attempt };
      setPendingStageMap(nextMap);

      const ranked = buildRankedEntriesFromAttempts(Object.values(nextMap));
      if (sessionTeams.length > 0 && Object.keys(nextMap).length >= sessionTeams.length) {
        applyStageRankingPoints(ranked);
      } else {
        setStagePointsFinalized(false);
        setStageLeaderboard(buildStageLeaderboard(ranked, sessionTeams, scoringMode));
      }
    },
    [
      stagePointsFinalized,
      pendingStageMap,
      sessionTeams,
      applyStageRankingPoints,
      scoringMode,
    ]
  );

  const finalizeStageRankings = useCallback(() => {
    if (stagePointsFinalized) return;
    const attempts = Object.values(pendingStageMap);
    if (attempts.length === 0) return;
    applyStageRankingPoints(buildRankedEntriesFromAttempts(attempts));
  }, [stagePointsFinalized, pendingStageMap, applyStageRankingPoints]);

  const clearStageResults = useCallback(() => {
    setPendingStageMap({});
    setStageLeaderboard([]);
    setStagePointsFinalized(false);
  }, []);

  const recordedStageTeamIds = useMemo(
    () => Object.keys(pendingStageMap),
    [pendingStageMap]
  );

  return {
    scoringMode,
    setScoringMode,
    calculateGrandPrixPoints,
    applyStageRankingPoints,
    recordStageTurnResult,
    finalizeStageRankings,
    clearStageResults,
    recordedStageTeamIds,
    stagePointsFinalized,
    stageLeaderboard,
    setStageLeaderboard,
  };
}
