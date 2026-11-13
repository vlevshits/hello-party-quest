import { DEFAULT_BOX_COLOR_HEX } from "../../modes/config";
import { ScoringMode } from "../../types/enums";
import { StageLeaderboardEntry, Team } from "../../types/team";

export interface StageTurnAttempt {
  teamId: string;
  rawScore: number;
  sortMetric?: number;
  lowerIsBetter?: boolean;
  primaryMetric?: string;
}

export interface StageRankingInput {
  teamId: string;
  rank?: number;
  rawScore?: number;
  primaryMetric?: string;
}

export function calculateGrandPrixPoints(rank: number): number {
  if (rank === 1) return 100;
  if (rank === 2) return 60;
  if (rank === 3) return 30;
  return 10; // 4th place and below
}

export function calculateTriviaStagePoints(rank: number): number {
  if (rank === 1) return 3;
  if (rank === 2) return 2;
  if (rank === 3) return 1;
  return 0;
}

export function buildRankedEntriesFromAttempts(
  attempts: StageTurnAttempt[]
): Array<{ teamId: string; rank: number; rawScore: number; primaryMetric: string }> {
  const sorted = [...attempts].sort((a, b) => {
    const metricA = a.sortMetric ?? a.rawScore;
    const metricB = b.sortMetric ?? b.rawScore;
    return a.lowerIsBetter ? metricA - metricB : metricB - metricA;
  });

  return sorted.map((item, idx) => ({
    teamId: item.teamId,
    rank: idx + 1,
    rawScore: item.rawScore,
    primaryMetric: item.primaryMetric || `${item.rawScore} pts`,
  }));
}

export function buildStageLeaderboard(
  entries: StageRankingInput[],
  sessionTeams: Team[],
  scoringMode: ScoringMode
): StageLeaderboardEntry[] {
  const sorted = [...entries].sort((a, b) => {
    if (a.rank !== undefined && b.rank !== undefined) return a.rank - b.rank;
    return (b.rawScore || 0) - (a.rawScore || 0);
  });

  return sorted.map((entry, idx) => {
    const rank = entry.rank !== undefined ? entry.rank : idx + 1;
    const gpPoints = calculateGrandPrixPoints(rank);
    const team = sessionTeams.find((t) => t.id === entry.teamId);
    const addedScore =
      scoringMode === ScoringMode.GrandPrixTiers ? gpPoints : entry.rawScore || 0;

    return {
      rank,
      teamId: entry.teamId,
      teamName: team?.name || `Team ${rank}`,
      teamColor: team?.color || DEFAULT_BOX_COLOR_HEX,
      stageScore: addedScore,
      grandPrixPoints: gpPoints,
      totalScore: (team?.score || 0) + addedScore,
      primaryMetric:
        entry.primaryMetric ||
        (entry.rawScore !== undefined ? `${entry.rawScore} pts` : undefined),
    };
  });
}

export function applyStageScoresToTeams(
  teams: Team[],
  leaderboard: StageLeaderboardEntry[]
): Team[] {
  return teams.map((t) => {
    const lb = leaderboard.find((e) => e.teamId === t.id);
    if (!lb) return t;
    return {
      ...t,
      score: Math.max(0, t.score + lb.stageScore),
    };
  });
}
