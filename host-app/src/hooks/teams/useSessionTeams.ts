import { useCallback, useState } from "react";
import { DEFAULT_ROSTER_TEMPLATES } from "../../data/defaultRosters";
import { getDistinctPaletteColors, pickNextUnusedTeamColor } from "../../data/palettes";
import { readStorage, writeStorage } from "../../lib/storage";
import { StorageKey } from "../../types/enums";
import { Team, TeamStats } from "../../types/team";
import {
  applyTeamScoreDelta,
  createNewSessionTeam,
  createTeamFromTemplateMember,
  recordTeamStatsUpdate,
  resetTeamsScores,
  setTeamScoreValue,
} from "./teamReducers";

function loadInitialSessionTeams(): Team[] {
  const saved = readStorage(StorageKey.SessionTeams);
  if (saved) {
    try {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as Team[];
      }
    } catch (e) {
      console.error("Failed to parse saved session teams:", e);
    }
  }
  const defaultTemplate = DEFAULT_ROSTER_TEMPLATES[0];
  return defaultTemplate ? defaultTemplate.teams.map(createTeamFromTemplateMember) : [];
}

export function useSessionTeams() {
  const [sessionTeams, setSessionTeamsState] = useState<Team[]>(loadInitialSessionTeams);

  const saveSessionTeams = useCallback((teams: Team[]) => {
    setSessionTeamsState(teams);
    writeStorage(StorageKey.SessionTeams, JSON.stringify(teams));
  }, []);

  const updateSessionTeamsFunctional = useCallback(
    (updater: (prev: Team[]) => Team[]) => {
      setSessionTeamsState((prev) => {
        const next = updater(prev);
        writeStorage(StorageKey.SessionTeams, JSON.stringify(next));
        return next;
      });
    },
    []
  );

  const addSessionTeam = useCallback(
    (name: string, color?: string, icon?: string) => {
      const paletteColors = getDistinctPaletteColors(readStorage(StorageKey.SelectedPalette));
      const resolvedColor =
        color ||
        pickNextUnusedTeamColor(
          paletteColors,
          sessionTeams.map((t) => t.color),
          sessionTeams[sessionTeams.length - 1]?.color
        );
      const newTeam = createNewSessionTeam(
        name,
        sessionTeams.length,
        paletteColors,
        resolvedColor,
        icon
      );
      saveSessionTeams([...sessionTeams, newTeam]);
    },
    [sessionTeams, saveSessionTeams]
  );

  const updateSessionTeam = useCallback(
    (teamId: string, partial: Partial<Team>) => {
      saveSessionTeams(
        sessionTeams.map((t) => (t.id === teamId ? { ...t, ...partial } : t))
      );
    },
    [sessionTeams, saveSessionTeams]
  );

  const updateTeamScore = useCallback(
    (teamId: string, delta: number) => {
      saveSessionTeams(applyTeamScoreDelta(sessionTeams, teamId, delta));
    },
    [sessionTeams, saveSessionTeams]
  );

  const setTeamScore = useCallback(
    (teamId: string, score: number) => {
      saveSessionTeams(setTeamScoreValue(sessionTeams, teamId, score));
    },
    [sessionTeams, saveSessionTeams]
  );

  const resetSessionTeamScores = useCallback(() => {
    saveSessionTeams(resetTeamsScores(sessionTeams));
  }, [sessionTeams, saveSessionTeams]);

  const recordTeamStats = useCallback(
    (
      teamId: string,
      scoreDelta: number,
      statsUpdate?: Partial<TeamStats>,
      historyPayload?: unknown
    ) => {
      updateSessionTeamsFunctional((prev) =>
        recordTeamStatsUpdate(prev, teamId, scoreDelta, statsUpdate, historyPayload)
      );
    },
    [updateSessionTeamsFunctional]
  );

  return {
    sessionTeams,
    saveSessionTeams,
    updateSessionTeamsFunctional,
    addSessionTeam,
    updateSessionTeam,
    updateTeamScore,
    setTeamScore,
    resetSessionTeamScores,
    recordTeamStats,
  };
}
