import { useCallback, useMemo } from "react";
import { enumCodec } from "../lib/storage";
import { ButtonBox } from "../modes/types";
import { GameFormat, ScoringMode, StorageKey } from "../types/enums";
import { StageLeaderboardEntry, Team, TeamRosterTemplate, TeamStats } from "../types/team";
import { usePersistentState } from "./infra/usePersistentState";
import { createTeamFromTemplateMember, StageTurnAttempt } from "./teams/teamReducers";
import { useBoxAssignments } from "./teams/useBoxAssignments";
import { useRosterTemplates } from "./teams/useRosterTemplates";
import { useSessionTeams } from "./teams/useSessionTeams";
import { useStageScoring } from "./teams/useStageScoring";
import { useTurnQueue } from "./teams/useTurnQueue";

export type { StageTurnAttempt };

export interface TeamManagerHook {
  // Tier 1: Roster Templates
  rosterTemplates: TeamRosterTemplate[];
  activeTemplateId: string | null;
  saveCurrentAsTemplate: (name: string) => void;
  createRosterTemplate: (
    name: string,
    members: Array<{ name: string; color: string; icon?: string }>
  ) => void;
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

const GAME_FORMAT_CODEC = enumCodec(Object.values(GameFormat), GameFormat.Team);

export function useTeamManager(): TeamManagerHook {
  const [gameFormat, setGameFormat] = usePersistentState(
    StorageKey.GameFormat,
    GAME_FORMAT_CODEC
  );

  const templates = useRosterTemplates();
  const session = useSessionTeams();
  const assignments = useBoxAssignments(session.sessionTeams);
  const turnQueue = useTurnQueue(session.sessionTeams);
  const scoring = useStageScoring(session.sessionTeams, session.updateSessionTeamsFunctional);

  const {
    rosterTemplates,
    activeTemplateId,
    setActiveTemplateId,
    saveCurrentAsTemplate: saveTemplateFromSession,
    createRosterTemplate,
    updateRosterTemplate,
    deleteRosterTemplate,
    exportRostersToJson: exportRosters,
    importRostersFromJson: importRosters,
  } = templates;

  const {
    sessionTeams,
    saveSessionTeams,
    addSessionTeam,
    updateSessionTeam,
    updateTeamScore,
    setTeamScore,
    resetSessionTeamScores,
    recordTeamStats,
  } = session;

  const {
    setTeamTurnIndex,
    clampTurnIndexForLength,
  } = turnQueue;

  const { setStageLeaderboard, clearStageResults } = scoring;
  const { removeTeamAssignments, resetBoxAssignmentsStorage } = assignments;

  const loadRosterTemplate = useCallback(
    (templateId: string) => {
      const template = rosterTemplates.find((t) => t.id === templateId);
      if (!template) return;

      saveSessionTeams(template.teams.map(createTeamFromTemplateMember));
      setActiveTemplateId(template.id);
      setTeamTurnIndex(0);
      setStageLeaderboard([]);
    },
    [rosterTemplates, saveSessionTeams, setActiveTemplateId, setTeamTurnIndex, setStageLeaderboard]
  );

  const removeSessionTeam = useCallback(
    (teamId: string) => {
      const updated = sessionTeams.filter((t) => t.id !== teamId);
      saveSessionTeams(updated);
      removeTeamAssignments(teamId);
      clampTurnIndexForLength(updated.length);
    },
    [sessionTeams, saveSessionTeams, removeTeamAssignments, clampTurnIndexForLength]
  );

  const resetAllScores = useCallback(() => {
    resetSessionTeamScores();
    clearStageResults();
  }, [resetSessionTeamScores, clearStageResults]);

  const resetMatchSession = useCallback(
    (templateId?: string) => {
      const targetId = templateId || activeTemplateId || (rosterTemplates[0]?.id ?? null);
      if (targetId) {
        loadRosterTemplate(targetId);
      } else {
        resetAllScores();
      }
      resetBoxAssignmentsStorage();
    },
    [
      activeTemplateId,
      rosterTemplates,
      loadRosterTemplate,
      resetAllScores,
      resetBoxAssignmentsStorage,
    ]
  );

  const saveCurrentAsTemplate = useCallback(
    (name: string) => saveTemplateFromSession(name, sessionTeams),
    [saveTemplateFromSession, sessionTeams]
  );

  const exportRostersToJson = useCallback(
    () => exportRosters(sessionTeams),
    [exportRosters, sessionTeams]
  );

  const importRostersFromJson = useCallback(
    (jsonString: string) => importRosters(jsonString, saveSessionTeams),
    [importRosters, saveSessionTeams]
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
      boxAssignments: assignments.boxAssignments,
      buzzToAssignTeamId: assignments.buzzToAssignTeamId,
      setBuzzToAssignTeamId: assignments.setBuzzToAssignTeamId,
      setConnectedBoxes: assignments.setConnectedBoxes,
      setOnBoxColorChange: assignments.setOnBoxColorChange,
      assignBoxToTeam: assignments.assignBoxToTeam,
      autoAssignBoxes: assignments.autoAssignBoxes,
      clearBoxAssignments: assignments.clearBoxAssignments,
      handleBoxPressedForAssignment: assignments.handleBoxPressedForAssignment,
      activeTeamTurnIndex: turnQueue.activeTeamTurnIndex,
      activeTeamTurnId: turnQueue.activeTeamTurnId,
      activeTeam: turnQueue.activeTeam,
      nextTeamTurn: turnQueue.nextTeamTurn,
      prevTeamTurn: turnQueue.prevTeamTurn,
      setTeamTurnIndex,
      setTeamTurnById: turnQueue.setTeamTurnById,
      gameFormat,
      setGameFormat,
      scoringMode: scoring.scoringMode,
      setScoringMode: scoring.setScoringMode,
      calculateGrandPrixPoints: scoring.calculateGrandPrixPoints,
      applyStageRankingPoints: scoring.applyStageRankingPoints,
      recordStageTurnResult: scoring.recordStageTurnResult,
      finalizeStageRankings: scoring.finalizeStageRankings,
      clearStageResults,
      recordedStageTeamIds: scoring.recordedStageTeamIds,
      stagePointsFinalized: scoring.stagePointsFinalized,
      getTeamForBox: assignments.getTeamForBox,
      stageLeaderboard: scoring.stageLeaderboard,
      setStageLeaderboard,
    }),
    [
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
      assignments.boxAssignments,
      assignments.buzzToAssignTeamId,
      assignments.setBuzzToAssignTeamId,
      assignments.setConnectedBoxes,
      assignments.setOnBoxColorChange,
      assignments.assignBoxToTeam,
      assignments.autoAssignBoxes,
      assignments.clearBoxAssignments,
      assignments.handleBoxPressedForAssignment,
      assignments.getTeamForBox,
      turnQueue.activeTeamTurnIndex,
      turnQueue.activeTeamTurnId,
      turnQueue.activeTeam,
      turnQueue.nextTeamTurn,
      turnQueue.prevTeamTurn,
      setTeamTurnIndex,
      turnQueue.setTeamTurnById,
      gameFormat,
      setGameFormat,
      scoring.scoringMode,
      scoring.setScoringMode,
      scoring.calculateGrandPrixPoints,
      scoring.applyStageRankingPoints,
      scoring.recordStageTurnResult,
      scoring.finalizeStageRankings,
      clearStageResults,
      scoring.recordedStageTeamIds,
      scoring.stagePointsFinalized,
      scoring.stageLeaderboard,
      setStageLeaderboard,
    ]
  );
}
