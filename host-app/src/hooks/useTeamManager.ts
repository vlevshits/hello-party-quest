import { useState, useCallback, useMemo, useRef } from "react";
import { Team, TeamRosterTemplate, TeamStats, StageLeaderboardEntry } from "../types/team";
import { GameFormat, ScoringMode } from "../types/enums";

import { DEFAULT_ROSTER_TEMPLATES } from "../data/defaultRosters";
import { getActivePaletteColors } from "../data/palettes";
import { ButtonBox } from "../modes/types";
import { DEFAULT_BOX_COLOR_HEX } from "../modes/config";
import { serialReceiver } from "../services/serialReceiver";
import { exportJsonFile } from "../lib/exportJson";
import { validateImportedRostersPayload } from "../lib/jsonValidators";

export interface StageTurnAttempt {
  teamId: string;
  rawScore: number;
  sortMetric?: number;
  lowerIsBetter?: boolean;
  primaryMetric?: string;
}

export interface TeamManagerHook {
  // Tier 1: Roster Templates
  rosterTemplates: TeamRosterTemplate[];
  activeTemplateId: string | null;
  saveCurrentAsTemplate: (name: string) => void;
  createRosterTemplate: (name: string, members: Array<{ name: string; color: string; icon?: string }>) => void;
  updateRosterTemplate: (template: TeamRosterTemplate) => void;
  deleteRosterTemplate: (templateId: string) => void;
  loadRosterTemplate: (templateId: string) => void;
  exportRostersToJson: () => Promise<void>;
  importRostersFromJson: (jsonString: string) => boolean;

  // Tier 2: Active Match Session
  sessionTeams: Team[];
  addSessionTeam: (name: string, color?: string, icon?: string) => void;
  updateSessionTeam: (teamId: string, partial: Partial<Team>) => void;
  removeSessionTeam: (teamId: string) => void;
  updateTeamScore: (teamId: string, delta: number) => void;
  setTeamScore: (teamId: string, score: number) => void;
  resetAllScores: () => void;
  resetMatchSession: (templateId?: string) => void;
  recordTeamStats: (
    teamId: string,
    scoreDelta: number,
    statsUpdate?: Partial<TeamStats>,
    historyPayload?: unknown
  ) => void;

  // Tier 3: Dynamic Box Assignments
  boxAssignments: Record<number, string>; // boxId -> teamId
  buzzToAssignTeamId: string | null;
  setBuzzToAssignTeamId: (teamId: string | null) => void;
  setConnectedBoxes: (boxes: ButtonBox[]) => void;
  setOnBoxColorChange?: (cb: (boxId: number, color: string) => void) => void;
  assignBoxToTeam: (boxId: number, teamId: string | null) => void;
  autoAssignBoxes: (boxes: ButtonBox[]) => Promise<void>;
  clearBoxAssignments: () => void;
  handleBoxPressedForAssignment: (boxId: number) => boolean;

  // Shared Mode Turn Queue
  activeTeamTurnIndex: number;
  activeTeamTurnId: string | null;
  activeTeam: Team | null;
  nextTeamTurn: () => void;
  prevTeamTurn: () => void;
  setTeamTurnIndex: (index: number) => void;
  setTeamTurnById: (teamId: string) => void;

  // Format
  gameFormat: GameFormat;
  setGameFormat: (format: GameFormat) => void;

  // Helpers & Scoring
  scoringMode: ScoringMode;
  setScoringMode: (mode: ScoringMode) => void;
  calculateGrandPrixPoints: (rank: number) => number;
  applyStageRankingPoints: (
    entries: Array<{ teamId: string; rank?: number; rawScore?: number; primaryMetric?: string }>
  ) => void;
  recordStageTurnResult: (attempt: StageTurnAttempt) => void;
  finalizeStageRankings: () => void;
  clearStageResults: () => void;
  recordedStageTeamIds: string[];
  stagePointsFinalized: boolean;
  getTeamForBox: (boxId: number) => Team | null;
  stageLeaderboard: StageLeaderboardEntry[];
  setStageLeaderboard: React.Dispatch<React.SetStateAction<StageLeaderboardEntry[]>>;
}


export function useTeamManager(): TeamManagerHook {
  // 1. Persistent Roster Templates
  const [rosterTemplates, setRosterTemplatesState] = useState<TeamRosterTemplate[]>(() => {
    const saved = localStorage.getItem("quest_hub_roster_templates_v2");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {
        console.error("Failed to parse saved roster templates:", e);
      }
    }
    return DEFAULT_ROSTER_TEMPLATES;
  });

  const saveRosterTemplates = useCallback((templates: TeamRosterTemplate[]) => {
    setRosterTemplatesState(templates);
    localStorage.setItem("quest_hub_roster_templates_v2", JSON.stringify(templates));
  }, []);

  const [activeTemplateId, setActiveTemplateIdState] = useState<string | null>(() => {
    return localStorage.getItem("quest_hub_active_template_id_v2") || "template-standard-4";
  });

  const setActiveTemplateId = useCallback((id: string | null) => {
    setActiveTemplateIdState(id);
    if (id) {
      localStorage.setItem("quest_hub_active_template_id_v2", id);
    } else {
      localStorage.removeItem("quest_hub_active_template_id_v2");
    }
  }, []);

  // 2. Active Match Session Teams
  const [sessionTeams, setSessionTeamsState] = useState<Team[]>(() => {
    const saved = localStorage.getItem("quest_hub_session_teams_v2");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {
        console.error("Failed to parse saved session teams:", e);
      }
    }
    // Default to template-standard-4 teams
    const defaultTemplate = DEFAULT_ROSTER_TEMPLATES[0];
    return defaultTemplate.teams.map((t) => ({
      id: t.id,
      name: t.name,
      color: t.color,
      icon: t.icon,
      score: 0,
      isLockedOut: false,
      buttonKey: `Key${t.name.charAt(0)}`,
      stats: { reactionTimes: [], roundWins: 0 },
      history: {},
    }));
  });

  const saveSessionTeams = useCallback((teams: Team[]) => {
    setSessionTeamsState(teams);
    localStorage.setItem("quest_hub_session_teams_v2", JSON.stringify(teams));
  }, []);

  // 3. Box Assignments: boxId -> teamId
  const [boxAssignments, setBoxAssignmentsState] = useState<Record<number, string>>(() => {
    const saved = localStorage.getItem("quest_hub_box_assignments_v2");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Failed to parse box assignments:", e);
      }
    }
    return {};
  });

  const saveBoxAssignments = useCallback((assignments: Record<number, string>) => {
    setBoxAssignmentsState(assignments);
    localStorage.setItem("quest_hub_box_assignments_v2", JSON.stringify(assignments));
  }, []);

  // Buzz-to-Assign temporary state
  const [buzzToAssignTeamId, setBuzzToAssignTeamId] = useState<string | null>(null);

  // 4. Game Format: Solo vs Team
  const [gameFormat, setGameFormatState] = useState<GameFormat>(() => {
    const saved = localStorage.getItem("quest_hub_game_format_v2");
    return saved === GameFormat.Solo ? GameFormat.Solo : GameFormat.Team;
  });

  const setGameFormat = useCallback((format: GameFormat) => {
    setGameFormatState(format);
    localStorage.setItem("quest_hub_game_format_v2", format);
  }, []);

  // 4.1 Scoring Mode: Raw vs Grand Prix Tiers
  const [scoringMode, setScoringModeState] = useState<ScoringMode>(() => {
    const saved = localStorage.getItem("quest_hub_scoring_mode_v2");
    return saved === ScoringMode.GrandPrixTiers ? ScoringMode.GrandPrixTiers : ScoringMode.Raw;
  });

  const setScoringMode = useCallback((mode: ScoringMode) => {
    setScoringModeState(mode);
    localStorage.setItem("quest_hub_scoring_mode_v2", mode);
  }, []);

  const calculateGrandPrixPoints = useCallback((rank: number): number => {
    if (rank === 1) return 100;
    if (rank === 2) return 60;
    if (rank === 3) return 30;
    return 10; // 4th place and below
  }, []);

  // 5. Shared Turn Queue
  const [activeTeamTurnIndex, setActiveTeamTurnIndex] = useState<number>(0);
  const [stageLeaderboard, setStageLeaderboard] = useState<StageLeaderboardEntry[]>([]);
  const [pendingStageMap, setPendingStageMap] = useState<Record<string, StageTurnAttempt>>({});
  const [stagePointsFinalized, setStagePointsFinalized] = useState<boolean>(false);

  const applyStageRankingPoints = useCallback(
    (entries: Array<{ teamId: string; rank?: number; rawScore?: number; primaryMetric?: string }>) => {
      const sorted = [...entries].sort((a, b) => {
        if (a.rank !== undefined && b.rank !== undefined) return a.rank - b.rank;
        return (b.rawScore || 0) - (a.rawScore || 0);
      });

      const updatedLeaderboard: StageLeaderboardEntry[] = sorted.map((entry, idx) => {
        const rank = entry.rank !== undefined ? entry.rank : idx + 1;
        const gpPoints = calculateGrandPrixPoints(rank);
        const team = sessionTeams.find((t) => t.id === entry.teamId);
        const addedScore = scoringMode === ScoringMode.GrandPrixTiers ? gpPoints : (entry.rawScore || 0);

        return {
          rank,
          teamId: entry.teamId,
          teamName: team?.name || `Team ${rank}`,
          teamColor: team?.color || DEFAULT_BOX_COLOR_HEX,
          stageScore: addedScore,
          grandPrixPoints: gpPoints,
          totalScore: (team?.score || 0) + addedScore,
          primaryMetric: entry.primaryMetric || (entry.rawScore !== undefined ? `${entry.rawScore} pts` : undefined),
        };
      });

      setStageLeaderboard(updatedLeaderboard);
      setStagePointsFinalized(true);

      setSessionTeamsState((prev) => {
        const next = prev.map((t) => {
          const lb = updatedLeaderboard.find((e) => e.teamId === t.id);
          if (!lb) return t;
          return {
            ...t,
            score: Math.max(0, t.score + lb.stageScore),
          };
        });
        localStorage.setItem("quest_hub_session_teams_v2", JSON.stringify(next));
        return next;
      });
    },
    [sessionTeams, scoringMode, calculateGrandPrixPoints]
  );

  const buildRankedEntriesFromAttempts = useCallback((attempts: StageTurnAttempt[]) => {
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
  }, []);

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
        const provisional: StageLeaderboardEntry[] = ranked.map((entry) => {
          const gpPoints = calculateGrandPrixPoints(entry.rank);
          const team = sessionTeams.find((t) => t.id === entry.teamId);
          const stageScore = scoringMode === ScoringMode.GrandPrixTiers ? gpPoints : entry.rawScore;
          return {
            rank: entry.rank,
            teamId: entry.teamId,
            teamName: team?.name || `Team ${entry.rank}`,
            teamColor: team?.color || DEFAULT_BOX_COLOR_HEX,
            stageScore,
            grandPrixPoints: gpPoints,
            totalScore: (team?.score || 0) + stageScore,
            primaryMetric: entry.primaryMetric,
          };
        });
        setStageLeaderboard(provisional);
      }
    },
    [
      stagePointsFinalized,
      pendingStageMap,
      buildRankedEntriesFromAttempts,
      sessionTeams,
      applyStageRankingPoints,
      calculateGrandPrixPoints,
      scoringMode,
    ]
  );

  const finalizeStageRankings = useCallback(() => {
    if (stagePointsFinalized) return;
    const attempts = Object.values(pendingStageMap);
    if (attempts.length === 0) return;
    applyStageRankingPoints(buildRankedEntriesFromAttempts(attempts));
  }, [stagePointsFinalized, pendingStageMap, applyStageRankingPoints, buildRankedEntriesFromAttempts]);

  const clearStageResults = useCallback(() => {
    setPendingStageMap({});
    setStageLeaderboard([]);
    setStagePointsFinalized(false);
  }, []);

  const recordedStageTeamIds = useMemo(() => Object.keys(pendingStageMap), [pendingStageMap]);


  // Active Team computed
  const activeTeam = useMemo(() => {
    if (sessionTeams.length === 0) return null;
    const boundedIndex = ((activeTeamTurnIndex % sessionTeams.length) + sessionTeams.length) % sessionTeams.length;
    return sessionTeams[boundedIndex] || null;
  }, [sessionTeams, activeTeamTurnIndex]);

  const activeTeamTurnId = activeTeam ? activeTeam.id : null;

  // Turn navigation
  const nextTeamTurn = useCallback(() => {
    if (sessionTeams.length === 0) return;
    setActiveTeamTurnIndex((prev) => (prev + 1) % sessionTeams.length);
  }, [sessionTeams.length]);

  const prevTeamTurn = useCallback(() => {
    if (sessionTeams.length === 0) return;
    setActiveTeamTurnIndex((prev) => (prev - 1 + sessionTeams.length) % sessionTeams.length);
  }, [sessionTeams.length]);

  const setTeamTurnById = useCallback(
    (teamId: string) => {
      const idx = sessionTeams.findIndex((t) => t.id === teamId);
      if (idx !== -1) {
        setActiveTeamTurnIndex(idx);
      }
    },
    [sessionTeams]
  );

  // Template Management Actions
  const saveCurrentAsTemplate = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed || sessionTeams.length === 0) return;

      const newTemplate: TeamRosterTemplate = {
        id: `template-${Date.now()}`,
        name: trimmed,
        createdAt: Date.now(),
        teams: sessionTeams.map((t) => ({
          id: t.id,
          name: t.name,
          color: t.color,
          icon: t.icon,
        })),
      };

      const updated = [...rosterTemplates, newTemplate];
      saveRosterTemplates(updated);
      setActiveTemplateId(newTemplate.id);
    },
    [sessionTeams, rosterTemplates, saveRosterTemplates, setActiveTemplateId]
  );

  const createRosterTemplate = useCallback(
    (name: string, members: Array<{ name: string; color: string; icon?: string }>) => {
      const trimmed = name.trim();
      if (!trimmed || members.length === 0) return;

      const paletteColors = getActivePaletteColors(localStorage.getItem("quest_hub_selected_palette"));
      const newTemplate: TeamRosterTemplate = {
        id: `template-${Date.now()}`,
        name: trimmed,
        createdAt: Date.now(),
        teams: members.map((m, idx) => ({
          id: `team-${Date.now()}-${idx}`,
          name: m.name.trim() || `Team ${idx + 1}`,
          color: m.color || paletteColors[idx % paletteColors.length],
          icon: m.icon,
        })),
      };

      const updated = [...rosterTemplates, newTemplate];
      saveRosterTemplates(updated);
    },
    [rosterTemplates, saveRosterTemplates]
  );

  const updateRosterTemplate = useCallback(
    (template: TeamRosterTemplate) => {
      const updated = rosterTemplates.map((t) => (t.id === template.id ? template : t));
      saveRosterTemplates(updated);
    },
    [rosterTemplates, saveRosterTemplates]
  );

  const deleteRosterTemplate = useCallback(
    (templateId: string) => {
      const updated = rosterTemplates.filter((t) => t.id !== templateId);
      saveRosterTemplates(updated);
      if (activeTemplateId === templateId) {
        setActiveTemplateId(null);
      }
    },
    [rosterTemplates, activeTemplateId, saveRosterTemplates, setActiveTemplateId]
  );

  const loadRosterTemplate = useCallback(
    (templateId: string) => {
      const template = rosterTemplates.find((t) => t.id === templateId);
      if (!template) return;

      const newSessionTeams: Team[] = template.teams.map((t) => ({
        id: t.id,
        name: t.name,
        color: t.color,
        icon: t.icon,
        score: 0,
        isLockedOut: false,
        buttonKey: `Key${t.name.charAt(0)}`,
        stats: { reactionTimes: [], roundWins: 0 },
        history: {},
      }));

      saveSessionTeams(newSessionTeams);
      setActiveTemplateId(template.id);
      setActiveTeamTurnIndex(0);
      setStageLeaderboard([]);
    },
    [rosterTemplates, saveSessionTeams, setActiveTemplateId]
  );

  // Session Team CRUD & Score Actions
  const addSessionTeam = useCallback(
    (name: string, color?: string, icon?: string) => {
      const trimmed = name.trim();
      const count = sessionTeams.length;
      const paletteColors = getActivePaletteColors(localStorage.getItem("quest_hub_selected_palette"));
      const assignedColor = color || paletteColors[count % paletteColors.length];
      const newTeam: Team = {
        id: `team-${Date.now()}`,
        name: trimmed || `Team ${count + 1}`,
        color: assignedColor,
        icon,
        score: 0,
        isLockedOut: false,
        buttonKey: `Key${(trimmed || "T").charAt(0)}`,
        stats: { reactionTimes: [], roundWins: 0 },
        history: {},
      };

      const updated = [...sessionTeams, newTeam];
      saveSessionTeams(updated);
    },
    [sessionTeams, saveSessionTeams]
  );

  const updateSessionTeam = useCallback(
    (teamId: string, partial: Partial<Team>) => {
      const updated = sessionTeams.map((t) => (t.id === teamId ? { ...t, ...partial } : t));
      saveSessionTeams(updated);
    },
    [sessionTeams, saveSessionTeams]
  );

  const removeSessionTeam = useCallback(
    (teamId: string) => {
      const updated = sessionTeams.filter((t) => t.id !== teamId);
      saveSessionTeams(updated);

      // Clean up box assignments pointing to this team
      const nextAssignments: Record<number, string> = {};
      Object.entries(boxAssignments).forEach(([boxIdStr, tId]) => {
        if (tId !== teamId) {
          nextAssignments[parseInt(boxIdStr, 10)] = tId;
        }
      });
      saveBoxAssignments(nextAssignments);

      if (activeTeamTurnIndex >= updated.length) {
        setActiveTeamTurnIndex(Math.max(0, updated.length - 1));
      }
    },
    [sessionTeams, boxAssignments, activeTeamTurnIndex, saveSessionTeams, saveBoxAssignments]
  );

  const updateTeamScore = useCallback(
    (teamId: string, delta: number) => {
      const updated = sessionTeams.map((t) =>
        t.id === teamId ? { ...t, score: Math.max(0, t.score + delta) } : t
      );
      saveSessionTeams(updated);
    },
    [sessionTeams, saveSessionTeams]
  );

  const setTeamScore = useCallback(
    (teamId: string, score: number) => {
      const updated = sessionTeams.map((t) =>
        t.id === teamId ? { ...t, score: Math.max(0, score) } : t
      );
      saveSessionTeams(updated);
    },
    [sessionTeams, saveSessionTeams]
  );

  const resetAllScores = useCallback(() => {
    const updated = sessionTeams.map((t) => ({
      ...t,
      score: 0,
      isLockedOut: false,
      stats: { reactionTimes: [], roundWins: 0 },
      history: {},
    }));
    saveSessionTeams(updated);
    clearStageResults();
  }, [sessionTeams, saveSessionTeams, clearStageResults]);

  const resetMatchSession = useCallback(
    (templateId?: string) => {
      const targetId = templateId || activeTemplateId || (rosterTemplates[0]?.id ?? null);
      if (targetId) {
        loadRosterTemplate(targetId);
      } else {
        resetAllScores();
      }
      setBoxAssignmentsState({});
      localStorage.removeItem("quest_hub_box_assignments_v2");
    },
    [activeTemplateId, rosterTemplates, loadRosterTemplate, resetAllScores]
  );

  const recordTeamStats = useCallback(
    (teamId: string, scoreDelta: number, statsUpdate?: Partial<TeamStats>, historyPayload?: unknown) => {
      setSessionTeamsState((prev) => {
        const next = prev.map((t) => {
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
            ? { ...currentHistory, [Date.now()]: historyPayload }
            : currentHistory;

          return {
            ...t,
            score: Math.max(0, t.score + scoreDelta),
            stats: mergedStats,
            history: mergedHistory,
          };
        });

        localStorage.setItem("quest_hub_session_teams_v2", JSON.stringify(next));
        return next;
      });
    },
    []
  );

  const connectedBoxesRef = useRef<ButtonBox[]>([]);
  const setConnectedBoxes = useCallback((boxes: ButtonBox[]) => {
    connectedBoxesRef.current = boxes;
  }, []);

  const onBoxColorChangeRef = useRef<((boxId: number, color: string) => void) | undefined>(undefined);
  const setOnBoxColorChange = useCallback((cb: (boxId: number, color: string) => void) => {
    onBoxColorChangeRef.current = cb;
  }, []);

  // Box Assignment Handlers
  const assignBoxToTeam = useCallback(
    (boxId: number, teamId: string | null) => {
      const next = { ...boxAssignments };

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
      }

      // If assigned to a team, update physical box LED color and idle color state
      if (teamId) {
        const team = sessionTeams.find((t) => t.id === teamId);
        if (team?.color) {
          serialReceiver.setHexColor(boxId, team.color).catch(console.error);
          onBoxColorChangeRef.current?.(boxId, team.color);
        }
      }

      // 2. SMART AUTO-ASSIGNMENT: If exactly 1 unassigned team and 1 unassigned box remain, auto-bind them
      const currentBoxes = connectedBoxesRef.current;
      if (currentBoxes.length > 1 && sessionTeams.length > 1) {
        const assignedTeamIds = new Set(Object.values(next));
        const unassignedTeams = sessionTeams.filter((t) => !assignedTeamIds.has(t.id));

        const assignedBoxIds = new Set(Object.keys(next).map(Number));
        const unassignedBoxes = currentBoxes.filter((b: ButtonBox) => !assignedBoxIds.has(b.id));

        if (unassignedTeams.length === 1 && unassignedBoxes.length === 1) {
          const lastTeam = unassignedTeams[0];
          const lastBox = unassignedBoxes[0];
          next[lastBox.id] = lastTeam.id;
          if (lastTeam.color) {
            serialReceiver.setHexColor(lastBox.id, lastTeam.color).catch(console.error);
            onBoxColorChangeRef.current?.(lastBox.id, lastTeam.color);
          }
        }
      }

      saveBoxAssignments(next);
    },
    [boxAssignments, sessionTeams, saveBoxAssignments]
  );

  const autoAssignBoxes = useCallback(
    async (boxes: ButtonBox[]) => {
      const next: Record<number, string> = {};
      const sortedBoxes = [...boxes].sort((a, b) => a.id - b.id);

      for (let i = 0; i < sortedBoxes.length; i++) {
        const box = sortedBoxes[i];
        if (i < sessionTeams.length) {
          const team = sessionTeams[i];
          next[box.id] = team.id;
          if (team.color) {
            await serialReceiver.setHexColor(box.id, team.color).catch(console.error);
            onBoxColorChangeRef.current?.(box.id, team.color);
          }
        }
      }

      saveBoxAssignments(next);
    },
    [sessionTeams, saveBoxAssignments]
  );

  const clearBoxAssignments = useCallback(() => {
    saveBoxAssignments({});
  }, [saveBoxAssignments]);

  const handleBoxPressedForAssignment = useCallback(
    (boxId: number): boolean => {
      if (!buzzToAssignTeamId) return false;
      assignBoxToTeam(boxId, buzzToAssignTeamId);
      setBuzzToAssignTeamId(null);
      return true;
    },
    [buzzToAssignTeamId, assignBoxToTeam]
  );

  const getTeamForBox = useCallback(
    (boxId: number): Team | null => {
      const teamId = boxAssignments[boxId];
      if (!teamId) return null;
      return sessionTeams.find((t) => t.id === teamId) || null;
    },
    [boxAssignments, sessionTeams]
  );

  // JSON Export / Import
  const exportRostersToJson = useCallback(async () => {
    const payload = {
      version: 1,
      exportedAt: Date.now(),
      templates: rosterTemplates,
      activeSession: {
        templateId: activeTemplateId,
        teams: sessionTeams,
      },
    };
    const jsonString = JSON.stringify(payload, null, 2);
    const fileName = `quest_hub_team_rosters_${Date.now()}.json`;
    await exportJsonFile(fileName, jsonString);
  }, [rosterTemplates, activeTemplateId, sessionTeams]);

  const importRostersFromJson = useCallback(
    (jsonString: string): boolean => {
      try {
        const validated = validateImportedRostersPayload(JSON.parse(jsonString));
        if (!validated) return false;
        saveRosterTemplates(validated.templates);
        if (validated.activeSession) {
          saveSessionTeams(validated.activeSession.teams);
          if (validated.activeSession.templateId) {
            setActiveTemplateId(validated.activeSession.templateId);
          }
        }
        return true;
      } catch (e) {
        console.error("Failed to import rosters JSON:", e);
        return false;
      }
    },
    [saveRosterTemplates, saveSessionTeams, setActiveTemplateId]
  );

  return useMemo(
    () => ({
      rosterTemplates,
      activeTemplateId,
      saveCurrentAsTemplate,
      createRosterTemplate,
      updateRosterTemplate,
      deleteRosterTemplate,
      loadRosterTemplate,
      exportRostersToJson,
      importRostersFromJson,
      sessionTeams,
      addSessionTeam,
      updateSessionTeam,
      removeSessionTeam,
      updateTeamScore,
      setTeamScore,
      resetAllScores,
      resetMatchSession,
      recordTeamStats,
      boxAssignments,
      buzzToAssignTeamId,
      setBuzzToAssignTeamId,
      setConnectedBoxes,
      setOnBoxColorChange,
      assignBoxToTeam,
      autoAssignBoxes,
      clearBoxAssignments,
      handleBoxPressedForAssignment,
      activeTeamTurnIndex,
      activeTeamTurnId,
      activeTeam,
      nextTeamTurn,
      prevTeamTurn,
      setTeamTurnIndex: setActiveTeamTurnIndex,
      setTeamTurnById,
      gameFormat,
      setGameFormat,
      scoringMode,
      setScoringMode,
      calculateGrandPrixPoints,
      applyStageRankingPoints,
      recordStageTurnResult,
      finalizeStageRankings,
      clearStageResults,
      recordedStageTeamIds,
      stagePointsFinalized,
      getTeamForBox,
      stageLeaderboard,
      setStageLeaderboard,
    }),
    [rosterTemplates, activeTemplateId, saveCurrentAsTemplate, createRosterTemplate, updateRosterTemplate, deleteRosterTemplate, loadRosterTemplate, exportRostersToJson, importRostersFromJson, sessionTeams, addSessionTeam, updateSessionTeam, removeSessionTeam, updateTeamScore, setTeamScore, resetAllScores, resetMatchSession, recordTeamStats, boxAssignments, buzzToAssignTeamId, setConnectedBoxes, setOnBoxColorChange, assignBoxToTeam, autoAssignBoxes, clearBoxAssignments, handleBoxPressedForAssignment, activeTeamTurnIndex, activeTeamTurnId, activeTeam, nextTeamTurn, prevTeamTurn, setTeamTurnById, gameFormat, setGameFormat, scoringMode, setScoringMode, calculateGrandPrixPoints, applyStageRankingPoints, recordStageTurnResult, finalizeStageRankings, clearStageResults, recordedStageTeamIds, stagePointsFinalized, getTeamForBox, stageLeaderboard]
  );
}

