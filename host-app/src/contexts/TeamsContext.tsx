import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useBoxes, useDevicesActions } from "@/contexts/DevicesContext";
import { useEventCallback } from "@/hooks/infra/useEventCallback";
import { useLatest } from "@/hooks/infra/useLatest";
import { StageTurnAttempt, useTeamManager } from "@/hooks/useTeamManager";
import { ButtonBox } from "@/modes/types";
import { GameFormat, ScoringMode } from "@/types/enums";
import {
  StageLeaderboardEntry,
  Team,
  TeamRosterTemplate,
  TeamStats,
} from "@/types/team";

export interface TeamsStateValue {
  rosterTemplates: TeamRosterTemplate[];
  activeTemplateId: string | null;
  sessionTeams: Team[];
  boxAssignments: Record<number, string>;
  buzzToAssignTeamId: string | null;
  activeTeamTurnIndex: number;
  activeTeamTurnId: string | null;
  activeTeam: Team | null;
  gameFormat: GameFormat;
  scoringMode: ScoringMode;
  recordedStageTeamIds: string[];
  stagePointsFinalized: boolean;
  stageLeaderboard: StageLeaderboardEntry[];
}

export interface TeamsActionsValue {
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
  setBuzzToAssignTeamId: (teamId: string | null) => void;
  startBuzzToAssign: (teamId: string) => void;
  cancelBuzzToAssign: () => void;
  assignBoxToTeam: (boxId: number, teamId: string | null) => void;
  autoAssignBoxes: (boxes: ButtonBox[]) => Promise<void>;
  clearBoxAssignments: () => void;
  handleBoxPressedForAssignment: (boxId: number) => boolean;
  nextTeamTurn: () => void;
  prevTeamTurn: () => void;
  setTeamTurnIndex: (index: number) => void;
  setTeamTurnById: (teamId: string) => void;
  setGameFormat: (format: GameFormat) => void;
  setScoringMode: (mode: ScoringMode) => void;
  calculateGrandPrixPoints: (rank: number) => number;
  applyStageRankingPoints: (
    entries: Array<{ teamId: string; rank?: number; rawScore?: number; primaryMetric?: string }>
  ) => void;
  recordStageTurnResult: (attempt: StageTurnAttempt) => void;
  finalizeStageRankings: () => void;
  clearStageResults: () => void;
  getTeamForBox: (boxId: number) => Team | null;
  setStageLeaderboard: React.Dispatch<React.SetStateAction<StageLeaderboardEntry[]>>;
}

interface TeamsStore {
  getSnapshot: () => TeamsStateValue;
  subscribe: (listener: () => void) => () => void;
  setState: (nextState: TeamsStateValue) => void;
}

function createTeamsStore(initialState: TeamsStateValue): TeamsStore {
  let currentState = initialState;
  const listeners = new Set<() => void>();

  return {
    getSnapshot: () => currentState,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setState: (nextState: TeamsStateValue) => {
      if (Object.is(currentState, nextState)) return;
      currentState = nextState;
      listeners.forEach((listener) => listener());
    },
  };
}

const TeamsStateContext = createContext<TeamsStateValue | null>(null);
const TeamsActionsContext = createContext<TeamsActionsValue | null>(null);
const TeamsStoreContext = createContext<TeamsStore | null>(null);

export interface TeamsProviderProps {
  children: React.ReactNode;
}

export function TeamsProvider({ children }: TeamsProviderProps) {
  const boxes = useBoxes();
  const { handleColorChange, registerPhysicalPressInterceptor } = useDevicesActions();
  const teamManager = useTeamManager();
  const teamManagerRef = useLatest(teamManager);

  const { setConnectedBoxes, setOnBoxColorChange } = teamManager;

  useEffect(() => {
    setConnectedBoxes(boxes);
  }, [boxes, setConnectedBoxes]);

  useEffect(() => {
    setOnBoxColorChange?.(handleColorChange);
  }, [handleColorChange, setOnBoxColorChange]);

  useEffect(() => {
    return registerPhysicalPressInterceptor(
      (boxId) => teamManagerRef.current.handleBoxPressedForAssignment(boxId),
      () => Boolean(teamManagerRef.current.buzzToAssignTeamId)
    );
  }, [registerPhysicalPressInterceptor, teamManagerRef]);

  const saveCurrentAsTemplate = useEventCallback((name: string) => {
    teamManager.saveCurrentAsTemplate(name);
  });

  const createRosterTemplate = useEventCallback(
    (name: string, members: Array<{ name: string; color: string; icon?: string }>) => {
      teamManager.createRosterTemplate(name, members);
    }
  );

  const updateRosterTemplate = useEventCallback((template: TeamRosterTemplate) => {
    teamManager.updateRosterTemplate(template);
  });

  const deleteRosterTemplate = useEventCallback((templateId: string) => {
    teamManager.deleteRosterTemplate(templateId);
  });

  const loadRosterTemplate = useEventCallback((templateId: string) => {
    teamManager.loadRosterTemplate(templateId);
  });

  const exportRostersToJson = useEventCallback(async () => {
    await teamManager.exportRostersToJson();
  });

  const importRostersFromJson = useEventCallback((jsonString: string) => {
    return teamManager.importRostersFromJson(jsonString);
  });

  const addSessionTeam = useEventCallback((name: string, color?: string, icon?: string) => {
    teamManager.addSessionTeam(name, color, icon);
  });

  const updateSessionTeam = useEventCallback((teamId: string, partial: Partial<Team>) => {
    teamManager.updateSessionTeam(teamId, partial);
  });

  const removeSessionTeam = useEventCallback((teamId: string) => {
    teamManager.removeSessionTeam(teamId);
  });

  const updateTeamScore = useEventCallback((teamId: string, delta: number) => {
    teamManager.updateTeamScore(teamId, delta);
  });

  const setTeamScore = useEventCallback((teamId: string, score: number) => {
    teamManager.setTeamScore(teamId, score);
  });

  const resetAllScores = useEventCallback(() => {
    teamManager.resetAllScores();
  });

  const resetMatchSession = useEventCallback((templateId?: string) => {
    teamManager.resetMatchSession(templateId);
  });

  const recordTeamStats = useEventCallback(
    (
      teamId: string,
      scoreDelta: number,
      statsUpdate?: Partial<TeamStats>,
      historyPayload?: unknown
    ) => {
      teamManager.recordTeamStats(teamId, scoreDelta, statsUpdate, historyPayload);
    }
  );

  const setBuzzToAssignTeamId = useEventCallback((teamId: string | null) => {
    teamManager.setBuzzToAssignTeamId(teamId);
  });

  const startBuzzToAssign = useEventCallback((teamId: string) => {
    teamManager.setBuzzToAssignTeamId(teamId);
  });

  const cancelBuzzToAssign = useEventCallback(() => {
    teamManager.setBuzzToAssignTeamId(null);
  });

  const assignBoxToTeam = useEventCallback((boxId: number, teamId: string | null) => {
    teamManager.assignBoxToTeam(boxId, teamId);
  });

  const autoAssignBoxes = useEventCallback(async (targetBoxes: ButtonBox[]) => {
    await teamManager.autoAssignBoxes(targetBoxes);
  });

  const clearBoxAssignments = useEventCallback(() => {
    teamManager.clearBoxAssignments();
  });

  const handleBoxPressedForAssignment = useEventCallback((boxId: number) => {
    return teamManager.handleBoxPressedForAssignment(boxId);
  });

  const nextTeamTurn = useEventCallback(() => {
    teamManager.nextTeamTurn();
  });

  const prevTeamTurn = useEventCallback(() => {
    teamManager.prevTeamTurn();
  });

  const setTeamTurnIndex = useEventCallback((index: number) => {
    teamManager.setTeamTurnIndex(index);
  });

  const setTeamTurnById = useEventCallback((teamId: string) => {
    teamManager.setTeamTurnById(teamId);
  });

  const setGameFormat = useEventCallback((format: GameFormat) => {
    teamManager.setGameFormat(format);
  });

  const setScoringMode = useEventCallback((mode: ScoringMode) => {
    teamManager.setScoringMode(mode);
  });

  const calculateGrandPrixPoints = useEventCallback((rank: number) => {
    return teamManager.calculateGrandPrixPoints(rank);
  });

  const applyStageRankingPoints = useEventCallback(
    (entries: Array<{ teamId: string; rank?: number; rawScore?: number; primaryMetric?: string }>) => {
      teamManager.applyStageRankingPoints(entries);
    }
  );

  const recordStageTurnResult = useEventCallback((attempt: StageTurnAttempt) => {
    teamManager.recordStageTurnResult(attempt);
  });

  const finalizeStageRankings = useEventCallback(() => {
    teamManager.finalizeStageRankings();
  });

  const clearStageResults = useEventCallback(() => {
    teamManager.clearStageResults();
  });

  const getTeamForBox = useEventCallback((boxId: number) => {
    return teamManager.getTeamForBox(boxId);
  });

  const setStageLeaderboard: React.Dispatch<React.SetStateAction<StageLeaderboardEntry[]>> =
    useEventCallback((value) => {
      teamManager.setStageLeaderboard(value);
    });

  const stateValue = useMemo<TeamsStateValue>(
    () => ({
      rosterTemplates: teamManager.rosterTemplates,
      activeTemplateId: teamManager.activeTemplateId,
      sessionTeams: teamManager.sessionTeams,
      boxAssignments: teamManager.boxAssignments,
      buzzToAssignTeamId: teamManager.buzzToAssignTeamId,
      activeTeamTurnIndex: teamManager.activeTeamTurnIndex,
      activeTeamTurnId: teamManager.activeTeamTurnId,
      activeTeam: teamManager.activeTeam,
      gameFormat: teamManager.gameFormat,
      scoringMode: teamManager.scoringMode,
      recordedStageTeamIds: teamManager.recordedStageTeamIds,
      stagePointsFinalized: teamManager.stagePointsFinalized,
      stageLeaderboard: teamManager.stageLeaderboard,
    }),
    [
      teamManager.rosterTemplates,
      teamManager.activeTemplateId,
      teamManager.sessionTeams,
      teamManager.boxAssignments,
      teamManager.buzzToAssignTeamId,
      teamManager.activeTeamTurnIndex,
      teamManager.activeTeamTurnId,
      teamManager.activeTeam,
      teamManager.gameFormat,
      teamManager.scoringMode,
      teamManager.recordedStageTeamIds,
      teamManager.stagePointsFinalized,
      teamManager.stageLeaderboard,
    ]
  );

  const actionsValue = useMemo<TeamsActionsValue>(
    () => ({
      saveCurrentAsTemplate,
      createRosterTemplate,
      updateRosterTemplate,
      deleteRosterTemplate,
      loadRosterTemplate,
      exportRostersToJson,
      importRostersFromJson,
      addSessionTeam,
      updateSessionTeam,
      removeSessionTeam,
      updateTeamScore,
      setTeamScore,
      resetAllScores,
      resetMatchSession,
      recordTeamStats,
      setBuzzToAssignTeamId,
      startBuzzToAssign,
      cancelBuzzToAssign,
      assignBoxToTeam,
      autoAssignBoxes,
      clearBoxAssignments,
      handleBoxPressedForAssignment,
      nextTeamTurn,
      prevTeamTurn,
      setTeamTurnIndex,
      setTeamTurnById,
      setGameFormat,
      setScoringMode,
      calculateGrandPrixPoints,
      applyStageRankingPoints,
      recordStageTurnResult,
      finalizeStageRankings,
      clearStageResults,
      getTeamForBox,
      setStageLeaderboard,
    }),
    [
      saveCurrentAsTemplate,
      createRosterTemplate,
      updateRosterTemplate,
      deleteRosterTemplate,
      loadRosterTemplate,
      exportRostersToJson,
      importRostersFromJson,
      addSessionTeam,
      updateSessionTeam,
      removeSessionTeam,
      updateTeamScore,
      setTeamScore,
      resetAllScores,
      resetMatchSession,
      recordTeamStats,
      setBuzzToAssignTeamId,
      startBuzzToAssign,
      cancelBuzzToAssign,
      assignBoxToTeam,
      autoAssignBoxes,
      clearBoxAssignments,
      handleBoxPressedForAssignment,
      nextTeamTurn,
      prevTeamTurn,
      setTeamTurnIndex,
      setTeamTurnById,
      setGameFormat,
      setScoringMode,
      calculateGrandPrixPoints,
      applyStageRankingPoints,
      recordStageTurnResult,
      finalizeStageRankings,
      clearStageResults,
      getTeamForBox,
      setStageLeaderboard,
    ]
  );

  const [store] = useState(() => createTeamsStore(stateValue));

  useLayoutEffect(() => {
    store.setState(stateValue);
  }, [store, stateValue]);

  return (
    <TeamsStoreContext.Provider value={store}>
      <TeamsStateContext.Provider value={stateValue}>
        <TeamsActionsContext.Provider value={actionsValue}>
          {children}
        </TeamsActionsContext.Provider>
      </TeamsStateContext.Provider>
    </TeamsStoreContext.Provider>
  );
}

export function useTeamsState(): TeamsStateValue {
  const ctx = useContext(TeamsStateContext);
  if (!ctx) {
    throw new Error("useTeamsState must be used within a TeamsProvider");
  }
  return ctx;
}

export function useTeamsActions(): TeamsActionsValue {
  const ctx = useContext(TeamsActionsContext);
  if (!ctx) {
    throw new Error("useTeamsActions must be used within a TeamsProvider");
  }
  return ctx;
}

export function useTeamsSelector<T>(
  selector: (state: TeamsStateValue) => T,
  isEqual: (a: T, b: T) => boolean = Object.is
): T {
  const store = useContext(TeamsStoreContext);
  if (!store) {
    throw new Error("useTeamsSelector must be used within a TeamsProvider");
  }

  const selectorRef = useLatest(selector);
  const isEqualRef = useLatest(isEqual);
  const lastRef = useRef<{ state: TeamsStateValue; slice: T } | null>(null);

  const getSlice = useCallback(() => {
    const state = store.getSnapshot();
    if (lastRef.current && Object.is(lastRef.current.state, state)) {
      return lastRef.current.slice;
    }
    const nextSlice = selectorRef.current(state);
    if (lastRef.current && isEqualRef.current(lastRef.current.slice, nextSlice)) {
      lastRef.current = { state, slice: lastRef.current.slice };
      return lastRef.current.slice;
    }
    lastRef.current = { state, slice: nextSlice };
    return nextSlice;
  }, [store, selectorRef, isEqualRef]);

  return useSyncExternalStore(store.subscribe, getSlice, getSlice);
}

export function useTeam(teamId: string | null | undefined): Team | null {
  return useTeamsSelector((state) => {
    if (!teamId) return null;
    return state.sessionTeams.find((team) => team.id === teamId) ?? null;
  });
}

export function useActiveTeam(): Team | null {
  return useTeamsSelector((state) => state.activeTeam);
}

export function useBoxTeam(boxId: number): Team | null {
  return useTeamsSelector((state) => {
    const teamId = state.boxAssignments[boxId];
    if (!teamId) return null;
    return state.sessionTeams.find((team) => team.id === teamId) ?? null;
  });
}

function areTeamIdentityOptionsEqual(a: Team[], b: Team[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const teamA = a[i];
    const teamB = b[i];
    if (!teamA || !teamB || teamA.id !== teamB.id || teamA.name !== teamB.name || teamA.color !== teamB.color) {
      return false;
    }
  }
  return true;
}

export function useTeamSelectOptions(): Team[] {
  return useTeamsSelector((state) => state.sessionTeams, areTeamIdentityOptionsEqual);
}
