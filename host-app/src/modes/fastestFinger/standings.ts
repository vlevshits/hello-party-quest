import { ButtonBox, GameFormat, OperatingMode, Team } from "../types";
import { getButtonDisplayLabel } from "../config";
import type { TranslateFn } from "../../i18n";

export interface FastestFingerStandingEntry {
  key: string;
  label: string;
  color: string;
  score: number;
  bestReaction?: number;
}

export interface ResolveFastestFingerBoxDisplayParams {
  box: ButtonBox;
  ordinal: number;
  gameFormat: GameFormat;
  sessionTeams: Team[];
  boxAssignments: Record<number, string>;
  t: TranslateFn;
}

export function resolveFastestFingerBoxDisplay({
  box,
  ordinal,
  gameFormat,
  sessionTeams,
  boxAssignments,
  t,
}: ResolveFastestFingerBoxDisplayParams): {
  label: string;
  color: string;
  assignedTeam: Team | null;
} {
  const assignedTeamId = boxAssignments[box.id];
  const assignedTeam = assignedTeamId
    ? sessionTeams.find((team) => team.id === assignedTeamId) ?? null
    : null;

  const label = getButtonDisplayLabel({
    box,
    ordinal,
    mode: OperatingMode.FastestFinger,
    gameFormat,
    assignedTeam,
    t,
  });

  const color =
    (gameFormat === GameFormat.Team ? assignedTeam?.color : undefined) ||
    box.color ||
    "#eab308";

  return { label, color, assignedTeam };
}

export interface BuildFastestFingerStandingsParams {
  boxes: ButtonBox[];
  scores: Record<number, number>;
  bestReactions: Record<number, number>;
  gameFormat: GameFormat;
  sessionTeams: Team[];
  boxAssignments: Record<number, string>;
  t: TranslateFn;
}

export function buildFastestFingerStandings({
  boxes,
  scores,
  bestReactions,
  gameFormat,
  sessionTeams,
  boxAssignments,
  t,
}: BuildFastestFingerStandingsParams): FastestFingerStandingEntry[] {
  const entries: FastestFingerStandingEntry[] = [];

  if (gameFormat === GameFormat.Team && sessionTeams.length > 0) {
    const teamBoxMap = new Map<string, number[]>();
    for (const team of sessionTeams) {
      teamBoxMap.set(team.id, []);
    }

    const unassignedActiveBoxes: Array<{ box: ButtonBox; ordinal: number }> = [];

    boxes.forEach((box, index) => {
      const assignedTeamId = boxAssignments[box.id];
      if (assignedTeamId && teamBoxMap.has(assignedTeamId)) {
        teamBoxMap.get(assignedTeamId)!.push(box.id);
      } else if ((scores[box.id] || 0) > 0 || bestReactions[box.id] !== undefined) {
        unassignedActiveBoxes.push({ box, ordinal: index + 1 });
      }
    });

    for (const team of sessionTeams) {
      const assignedIds = teamBoxMap.get(team.id) ?? [];
      let score = 0;
      let bestReaction: number | undefined;
      for (const boxId of assignedIds) {
        score += scores[boxId] || 0;
        const reaction = bestReactions[boxId];
        if (reaction !== undefined) {
          bestReaction =
            bestReaction === undefined ? reaction : Math.min(bestReaction, reaction);
        }
      }
      entries.push({
        key: `team-${team.id}`,
        label: team.name,
        color: team.color || "#eab308",
        score,
        bestReaction,
      });
    }

    for (const { box, ordinal } of unassignedActiveBoxes) {
      const { label, color } = resolveFastestFingerBoxDisplay({
        box,
        ordinal,
        gameFormat,
        sessionTeams,
        boxAssignments,
        t,
      });
      entries.push({
        key: `box-${box.id}`,
        label,
        color,
        score: scores[box.id] || 0,
        bestReaction: bestReactions[box.id],
      });
    }
  } else {
    boxes.forEach((box, index) => {
      const { label, color } = resolveFastestFingerBoxDisplay({
        box,
        ordinal: index + 1,
        gameFormat,
        sessionTeams,
        boxAssignments,
        t,
      });
      entries.push({
        key: `box-${box.id}`,
        label,
        color,
        score: scores[box.id] || 0,
        bestReaction: bestReactions[box.id],
      });
    });
  }

  return entries.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const reactionA = a.bestReaction ?? Number.POSITIVE_INFINITY;
    const reactionB = b.bestReaction ?? Number.POSITIVE_INFINITY;
    return reactionA - reactionB;
  });
}
