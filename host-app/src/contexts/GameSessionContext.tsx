import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useConnectionState } from "@/contexts/ConnectionContext";
import { useDevicesActions, useDevicesState } from "@/contexts/DevicesContext";
import { useSettingsState } from "@/contexts/SettingsContext";
import { useTeamsActions, useTeamsState } from "@/contexts/TeamsContext";
import { useEventCallback } from "@/hooks/infra/useEventCallback";
import { useLatest } from "@/hooks/infra/useLatest";
import { usePersistentState } from "@/hooks/infra/usePersistentState";
import { useMacroGate } from "@/hooks/session/useMacroGate";
import { useMasterPause } from "@/hooks/session/useMasterPause";
import { useModeSwitch } from "@/hooks/session/useModeSwitch";
import { enumCodec } from "@/lib/storage";
import { GameStateSync, OperatingMode } from "@/modes/types";
import { QuizInputMode, QuizScoringMode, StorageKey } from "@/types/enums";

export interface GameStateStore {
  getSnapshot: () => GameStateSync;
  subscribe: (listener: () => void) => () => void;
  setState: (partial: Partial<GameStateSync>) => void;
  reset: () => void;
}

function createGameStateStore(): GameStateStore {
  let state: GameStateSync = { v: 2 };
  const listeners = new Set<() => void>();

  return {
    getSnapshot: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setState: (partial) => {
      const keys = Object.keys(partial) as (keyof GameStateSync)[];
      if (keys.length === 0) return;
      const hasChange = keys.some((k) => !Object.is(state[k], partial[k]));
      if (!hasChange) return;
      const nextCommon = partial.common
        ? { ...state.common, ...partial.common }
        : state.common;
      state = { ...state, ...partial, common: nextCommon, v: 2 };
      listeners.forEach((listener) => listener());
    },
    reset: () => {
      if (Object.keys(state).length === 1 && state.v === 2) return;
      state = { v: 2 };
      listeners.forEach((listener) => listener());
    },
  };
}

const QUIZ_INPUT_MODE_CODEC = enumCodec(
  Object.values(QuizInputMode),
  QuizInputMode.BuzzerRun
);

export interface GameSessionStateValue {
  mode: OperatingMode;
  quizInputMode: QuizInputMode;
  quizScoringMode: QuizScoringMode;
  quizPointsEnabled: boolean;
  isMasterPaused: boolean;
  isRoundActive: boolean;
  hasAccessibility: boolean | null;
}

export interface GameSessionActionsValue {
  switchMode: (mode: OperatingMode) => Promise<void>;
  setQuizInputMode: (inputMode: QuizInputMode) => void;
  setQuizProgramConfig: (config: {
    inputMode: QuizInputMode;
    scoringMode: QuizScoringMode;
    pointsEnabled: boolean;
  }) => void;
  toggleMasterPause: () => Promise<void>;
  setRoundActive: (isActive: boolean) => void;
  publishGameState: (partial: Partial<GameStateSync>) => void;
  resetGameState: () => void;
  grantAccessibility: () => Promise<void>;
  recheckAccessibility: () => Promise<void>;
}

const GameStateStoreContext = createContext<GameStateStore | null>(null);
const GameSessionStateContext = createContext<GameSessionStateValue | null>(null);
const GameSessionActionsContext = createContext<GameSessionActionsValue | null>(null);

export function GameSessionProvider({ children }: { children: React.ReactNode }) {
  const { isConnected } = useConnectionState();
  const { isTestMode } = useSettingsState();
  const { boxes, mode } = useDevicesState();
  const { setMode, reapplyStandbyColors, clearAllPressedStates } = useDevicesActions();
  const { sessionTeams, boxAssignments, gameFormat, buzzToAssignTeamId } = useTeamsState();
  const { clearStageResults } = useTeamsActions();

  const storeRef = useRef<GameStateStore | null>(null);
  if (!storeRef.current) {
    storeRef.current = createGameStateStore();
  }
  const store = storeRef.current;

  const [isRoundActive, setIsRoundActive] = useState<boolean>(false);
  const [quizInputMode, setQuizInputModeState] = usePersistentState(
    StorageKey.QuizActiveInputMode,
    QUIZ_INPUT_MODE_CODEC
  );
  const [quizScoringMode, setQuizScoringMode] = useState<QuizScoringMode>(
    QuizScoringMode.Teams
  );
  const [quizPointsEnabled, setQuizPointsEnabled] = useState<boolean>(true);

  const setQuizInputMode = useEventCallback((inputMode: QuizInputMode) => {
    setQuizInputModeState(inputMode);
  });

  const setQuizProgramConfig = useEventCallback(
    (config: {
      inputMode: QuizInputMode;
      scoringMode: QuizScoringMode;
      pointsEnabled: boolean;
    }) => {
      setQuizInputModeState(config.inputMode);
      setQuizScoringMode(config.scoringMode);
      setQuizPointsEnabled(config.pointsEnabled);
    }
  );

  const { isMasterPaused, toggleMasterPause } = useMasterPause({
    isConnected,
    isTestMode,
  });

  const { hasAccessibility, grantAccessibility, recheckAccessibility } = useMacroGate({
    mode,
    isMasterPaused,
    buzzToAssignTeamId,
  });

  const setRoundActive = useEventCallback((active: boolean) => {
    setIsRoundActive(active);
  });

  const publishGameState = useEventCallback((partial: Partial<GameStateSync>) => {
    store.setState(partial);
  });

  const resetGameState = useEventCallback(() => {
    store.reset();
  });

  const switchMode = useModeSwitch({
    boxes,
    boxAssignments,
    sessionTeams,
    gameFormat,
    quizInputMode,
    quizScoringMode,
    quizPointsEnabled,
    setMode,
    setRoundActive,
    resetGameState,
    clearStageResults,
    reapplyStandbyColors,
    clearAllPressedStates,
  });

  const stateValue = useMemo<GameSessionStateValue>(
    () => ({
      mode,
      quizInputMode,
      quizScoringMode,
      quizPointsEnabled,
      isMasterPaused,
      isRoundActive,
      hasAccessibility,
    }),
    [
      mode,
      quizInputMode,
      quizScoringMode,
      quizPointsEnabled,
      isMasterPaused,
      isRoundActive,
      hasAccessibility,
    ]
  );

  const actionsValue = useMemo<GameSessionActionsValue>(
    () => ({
      switchMode,
      setQuizInputMode,
      setQuizProgramConfig,
      toggleMasterPause,
      setRoundActive,
      publishGameState,
      resetGameState,
      grantAccessibility,
      recheckAccessibility,
    }),
    [
      switchMode,
      setQuizInputMode,
      setQuizProgramConfig,
      toggleMasterPause,
      setRoundActive,
      publishGameState,
      resetGameState,
      grantAccessibility,
      recheckAccessibility,
    ]
  );

  return (
    <GameStateStoreContext.Provider value={store}>
      <GameSessionStateContext.Provider value={stateValue}>
        <GameSessionActionsContext.Provider value={actionsValue}>
          {children}
        </GameSessionActionsContext.Provider>
      </GameSessionStateContext.Provider>
    </GameStateStoreContext.Provider>
  );
}

function useGameStateStore(): GameStateStore {
  const store = useContext(GameStateStoreContext);
  if (!store) {
    throw new Error("useGameState must be used within a GameSessionProvider");
  }
  return store;
}

export function useGameState<T>(
  selector: (s: GameStateSync) => T,
  eq: (a: T, b: T) => boolean = Object.is
): T {
  const store = useGameStateStore();
  const selectorRef = useLatest(selector);
  const eqRef = useLatest(eq);
  const hasPrevRef = useRef(false);
  const prevSliceRef = useRef<T>(undefined as T);

  const getSelection = useCallback(() => {
    const next = selectorRef.current(store.getSnapshot());
    if (hasPrevRef.current && eqRef.current(prevSliceRef.current, next)) {
      return prevSliceRef.current;
    }
    hasPrevRef.current = true;
    prevSliceRef.current = next;
    return next;
  }, [store, selectorRef, eqRef]);

  return useSyncExternalStore(store.subscribe, getSelection, getSelection);
}

export function useGameSessionState(): GameSessionStateValue {
  const ctx = useContext(GameSessionStateContext);
  if (!ctx) {
    throw new Error("useGameSessionState must be used within a GameSessionProvider");
  }
  return ctx;
}

export function useGameSessionActions(): GameSessionActionsValue {
  const ctx = useContext(GameSessionActionsContext);
  if (!ctx) {
    throw new Error("useGameSessionActions must be used within a GameSessionProvider");
  }
  return ctx;
}
