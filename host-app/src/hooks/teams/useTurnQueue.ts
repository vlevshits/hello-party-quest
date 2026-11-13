import { useCallback, useMemo, useState } from "react";
import { Team } from "../../types/team";
import {
  findTeamTurnIndex,
  getBoundedTurnIndex,
  rotateTurnNext,
  rotateTurnPrev,
} from "./teamReducers";

export function useTurnQueue(sessionTeams: Team[]) {
  const [activeTeamTurnIndex, setActiveTeamTurnIndex] = useState<number>(0);

  const activeTeam = useMemo(() => {
    if (sessionTeams.length === 0) return null;
    const boundedIndex = getBoundedTurnIndex(activeTeamTurnIndex, sessionTeams.length);
    return sessionTeams[boundedIndex] || null;
  }, [sessionTeams, activeTeamTurnIndex]);

  const activeTeamTurnId = activeTeam ? activeTeam.id : null;

  const nextTeamTurn = useCallback(() => {
    if (sessionTeams.length === 0) return;
    setActiveTeamTurnIndex((prev) => rotateTurnNext(prev, sessionTeams.length));
  }, [sessionTeams.length]);

  const prevTeamTurn = useCallback(() => {
    if (sessionTeams.length === 0) return;
    setActiveTeamTurnIndex((prev) => rotateTurnPrev(prev, sessionTeams.length));
  }, [sessionTeams.length]);

  const setTeamTurnById = useCallback(
    (teamId: string) => {
      const idx = findTeamTurnIndex(sessionTeams, teamId);
      if (idx !== -1) {
        setActiveTeamTurnIndex(idx);
      }
    },
    [sessionTeams]
  );

  const clampTurnIndexForLength = useCallback(
    (nextLength: number) => {
      if (activeTeamTurnIndex >= nextLength) {
        setActiveTeamTurnIndex(Math.max(0, nextLength - 1));
      }
    },
    [activeTeamTurnIndex]
  );

  return {
    activeTeamTurnIndex,
    activeTeamTurnId,
    activeTeam,
    nextTeamTurn,
    prevTeamTurn,
    setTeamTurnIndex: setActiveTeamTurnIndex,
    setTeamTurnById,
    clampTurnIndexForLength,
  };
}
