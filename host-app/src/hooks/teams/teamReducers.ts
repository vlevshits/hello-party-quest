import { ButtonBox } from "../../modes/types";
import { Team, TeamRosterTemplate, TeamStats } from "../../types/team";

export {
  applyStageScoresToTeams,
  buildRankedEntriesFromAttempts,
  buildStageLeaderboard,
  calculateGrandPrixPoints,
  calculateTriviaStagePoints,
  type StageRankingInput,
  type StageTurnAttempt,
} from "./stageScoringReducers";

export interface BoxColorUpdate {
  boxId: number;
  color: string;
}

export interface AssignmentResolution {
  nextAssignments: Record<number, string>;
  colorUpdates: BoxColorUpdate[];
}

export function createTeamFromTemplateMember(member: {
  id: string;
  name: string;
  color: string;
  icon?: string;
}): Team {
  return {
    id: member.id,
    name: member.name,
    color: member.color,
    icon: member.icon,
    score: 0,
    isLockedOut: false,
    buttonKey: `Key${member.name.charAt(0)}`,
    stats: { reactionTimes: [], roundWins: 0 },
    history: {},
  };
}

export function createNewSessionTeam(
  name: string,
  existingCount: number,
  paletteColors: string[],
  color?: string,
  icon?: string,
  id = `team-${Date.now()}`
): Team {
  const trimmed = name.trim();
  const assignedColor = color || paletteColors[existingCount % paletteColors.length] || "#3b82f6";
  return {
    id,
    name: trimmed || `Team ${existingCount + 1}`,
    color: assignedColor,
    icon,
    score: 0,
    isLockedOut: false,
    buttonKey: `Key${(trimmed || "T").charAt(0)}`,
    stats: { reactionTimes: [], roundWins: 0 },
    history: {},
  };
}

export function applyTeamScoreDelta(teams: Team[], teamId: string, delta: number): Team[] {
  return teams.map((t) =>
    t.id === teamId ? { ...t, score: Math.max(0, t.score + delta) } : t
  );
}

export function setTeamScoreValue(teams: Team[], teamId: string, score: number): Team[] {
  return teams.map((t) =>
    t.id === teamId ? { ...t, score: Math.max(0, score) } : t
  );
}

export function resetTeamsScores(teams: Team[]): Team[] {
  return teams.map((t) => ({
    ...t,
    score: 0,
    isLockedOut: false,
    stats: { reactionTimes: [], roundWins: 0 },
    history: {},
  }));
}

export function recordTeamStatsUpdate(
  teams: Team[],
  teamId: string,
  scoreDelta: number,
  statsUpdate?: Partial<TeamStats>,
  historyPayload?: unknown,
  timestamp = Date.now()
): Team[] {
  return teams.map((t) => {
    if (t.id !== teamId) return t;

    const currentStats = t.stats || { reactionTimes: [], roundWins: 0 };
    const mergedStats: TeamStats = {
      ...currentStats,
      ...statsUpdate,
      reactionTimes: statsUpdate?.reactionTimes
        ? [...currentStats.reactionTimes, ...statsUpdate.reactionTimes]
        : currentStats.reactionTimes,
      roundWins: currentStats.roundWins + (statsUpdate?.roundWins || 0),
    };

    const currentHistory = t.history || {};
    const mergedHistory = historyPayload
      ? { ...currentHistory, [timestamp]: historyPayload }
      : currentHistory;

    return {
      ...t,
      score: Math.max(0, t.score + scoreDelta),
      stats: mergedStats,
      history: mergedHistory,
    };
  });
}

export function buildTemplateFromSession(
  name: string,
  sessionTeams: Team[],
  timestamp = Date.now()
): TeamRosterTemplate | null {
  const trimmed = name.trim();
  if (!trimmed || sessionTeams.length === 0) return null;

  return {
    id: `template-${timestamp}`,
    name: trimmed,
    createdAt: timestamp,
    teams: sessionTeams.map((t) => ({
      id: t.id,
      name: t.name,
      color: t.color,
      icon: t.icon,
    })),
  };
}

export function buildRosterTemplate(
  name: string,
  members: Array<{ name: string; color: string; icon?: string }>,
  paletteColors: string[],
  timestamp = Date.now()
): TeamRosterTemplate | null {
  const trimmed = name.trim();
  if (!trimmed || members.length === 0) return null;

  return {
    id: `template-${timestamp}`,
    name: trimmed,
    createdAt: timestamp,
    teams: members.map((m, idx) => ({
      id: `team-${timestamp}-${idx}`,
      name: m.name.trim() || `Team ${idx + 1}`,
      color: m.color || paletteColors[idx % paletteColors.length] || "#3b82f6",
      icon: m.icon,
    })),
  };
}

export function resolveBoxAssignment(
  currentAssignments: Record<number, string>,
  boxId: number,
  teamId: string | null,
  connectedBoxes: ButtonBox[],
  sessionTeams: Team[]
): AssignmentResolution {
  const next = { ...currentAssignments };
  const colorUpdates: BoxColorUpdate[] = [];

  if (!teamId) {
    delete next[boxId];
  } else {
    // 1. UNIQUE TEAM CONSTRAINT: Remove this team from any previous box assignment
    Object.entries(next).forEach(([bIdStr, tId]) => {
      if (tId === teamId && Number(bIdStr) !== boxId) {
        delete next[Number(bIdStr)];
      }
    });
    next[boxId] = teamId;

    const team = sessionTeams.find((t) => t.id === teamId);
    if (team?.color) {
      colorUpdates.push({ boxId, color: team.color });
    }
  }

  // 2. SMART AUTO-ASSIGNMENT: If exactly 1 unassigned team and 1 unassigned box remain, auto-bind them
  if (connectedBoxes.length > 1 && sessionTeams.length > 1) {
    const assignedTeamIds = new Set(Object.values(next));
    const unassignedTeams = sessionTeams.filter((t) => !assignedTeamIds.has(t.id));

    const assignedBoxIds = new Set(Object.keys(next).map(Number));
    const unassignedBoxes = connectedBoxes.filter((b) => !assignedBoxIds.has(b.id));

    if (unassignedTeams.length === 1 && unassignedBoxes.length === 1) {
      const lastTeam = unassignedTeams[0];
      const lastBox = unassignedBoxes[0];
      if (lastTeam && lastBox) {
        next[lastBox.id] = lastTeam.id;
        if (lastTeam.color) {
          colorUpdates.push({ boxId: lastBox.id, color: lastTeam.color });
        }
      }
    }
  }

  return { nextAssignments: next, colorUpdates };
}

export function resolveAutoAssignBoxes(
  boxes: ButtonBox[],
  sessionTeams: Team[]
): AssignmentResolution {
  const next: Record<number, string> = {};
  const colorUpdates: BoxColorUpdate[] = [];
  const sortedBoxes = [...boxes].sort((a, b) => a.id - b.id);

  for (let i = 0; i < sortedBoxes.length; i++) {
    const box = sortedBoxes[i];
    const team = sessionTeams[i];
    if (box && team) {
      next[box.id] = team.id;
      if (team.color) {
        colorUpdates.push({ boxId: box.id, color: team.color });
      }
    }
  }

  return { nextAssignments: next, colorUpdates };
}

export function pruneTeamFromAssignments(
  assignments: Record<number, string>,
  teamId: string
): Record<number, string> {
  const next: Record<number, string> = {};
  Object.entries(assignments).forEach(([boxIdStr, tId]) => {
    if (tId !== teamId) {
      next[parseInt(boxIdStr, 10)] = tId;
    }
  });
  return next;
}

export function getTeamForBoxFromList(
  assignments: Record<number, string>,
  sessionTeams: Team[],
  boxId: number
): Team | null {
  const teamId = assignments[boxId];
  if (!teamId) return null;
  return sessionTeams.find((t) => t.id === teamId) || null;
}

export function getBoundedTurnIndex(index: number, teamCount: number): number {
  if (teamCount <= 0) return 0;
  return ((index % teamCount) + teamCount) % teamCount;
}

export function rotateTurnNext(currentIndex: number, teamCount: number): number {
  if (teamCount <= 0) return 0;
  return (currentIndex + 1) % teamCount;
}

export function rotateTurnPrev(currentIndex: number, teamCount: number): number {
  if (teamCount <= 0) return 0;
  return (currentIndex - 1 + teamCount) % teamCount;
}

export function findTeamTurnIndex(sessionTeams: Team[], teamId: string): number {
  return sessionTeams.findIndex((t) => t.id === teamId);
}
