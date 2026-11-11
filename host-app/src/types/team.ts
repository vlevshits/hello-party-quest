import { AssignmentStrategy, ScoringMode } from "./enums";

export interface TeamTemplateMember {
  id: string;
  name: string;
  color: string; // HEX string e.g. "#38bdf8"
  icon?: string; // Optional emoji or icon name
}

export interface TeamRosterTemplate {
  id: string;
  name: string;
  createdAt: number;
  teams: TeamTemplateMember[];
}

export interface TeamStats {
  reactionTimes: number[];
  roundWins: number;
  moleScores?: number;
  colorMatchScores?: number;
  colorMatchMisses?: number;
  pressAllTimeMs?: number;
  simonMaxRounds?: number;
  totalTimeMs?: number;
}

export interface Team {
  id: string;
  name: string;
  color: string; // HEX
  score: number; // Cumulative match/quiz score
  isLockedOut?: boolean; // Temporary lockout in buzzer modes
  buttonKey?: string; // For keyboard emulation fallback
  stats?: TeamStats;
  history?: Record<string, unknown>;
  icon?: string;
}

export interface ActiveGameSession {
  sessionId: string;
  templateId?: string | null;
  teams: Team[];
  activeTeamTurnId: string | null;
  scoringMode?: ScoringMode;
  createdAt: number;
}

export interface BoxAssignmentState {
  assignments: Record<number, string>; // boxId (number) -> teamId (string)
  assignmentStrategy: AssignmentStrategy;
}

export interface StageLeaderboardEntry {
  rank: number;
  teamId: string;
  teamName: string;
  teamColor: string;
  stageScore: number;
  totalScore: number;
  grandPrixPoints?: number;
  primaryMetric?: string; // e.g. "12.4s" or "8 pts"
  isCurrent?: boolean;
}

