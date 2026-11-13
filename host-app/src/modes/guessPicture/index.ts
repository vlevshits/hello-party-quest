import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  OperatingMode,
  GuessPictureStatus,
  PictureRevealMode,
  PictureItem,
  PictureSet,
  GuessPictureGameState,
  GuessPictureSyncState,
  Team,
  ButtonBox,
  BoxEventStatus,
  MovieCategory,
} from "../types";
import { SoundEffectType, StorageKey } from "../../types/enums";
import { DEFAULT_BOX_COLOR_HEX } from "../config";
import { serialReceiver } from "../../services/serialReceiver";
import { soundEngine } from "../../services/soundEngine";
import { loadPictureSets, savePictureSets } from "../../services/pictureStorage";
import { validateImportedPictureSets } from "../../lib/jsonValidators";
import { TeamManagerHook } from "../../hooks/useTeamManager";
import {
  syncHardwareForGuessingTeams,
  syncHardwareOnTeamBuzz,
  syncHardwareResetQuiz,
} from "../../lib/quizHardwareSync";
import { buildDefaultPictureSets, DEFAULT_PICTURE_SETS } from "./defaults";
import { usePictureCatalogActions } from "./usePictureCatalogActions";

export { DEFAULT_PICTURE_SETS };

export interface GuessPictureModeOptions {
  boxes?: ButtonBox[];
  teamManager?: TeamManagerHook;
  isMasterPaused?: boolean;
}

export interface GuessPictureModeState {
  mode: OperatingMode.GuessPicture;
  gameState: GuessPictureGameState;
  syncState: GuessPictureSyncState;
  currentPicture: PictureItem | null;
  currentSet: PictureSet | null;
  stagePoints: number;
  startRound: () => void;
  nextStage: () => void;
  handleCorrect: () => void;
  handleIncorrect: () => void;
  reopenRound: () => void;
  nextPicture: () => void;
  prevPicture: () => void;
  resetPicture: () => void;
  resetGame: () => void;
  selectPicture: (index: number) => void;
  setRevealMode: (mode: PictureRevealMode) => void;
  setPrimarySetId: (setId: string) => void;
  setSecondarySetId: (setId: string) => void;
  setActiveSetId: (setId: string | MovieCategory.All | "all") => void;
  setTotalRounds: (rounds: number) => void;
  addPictureSet: (name: string) => PictureSet;
  updatePictureSet: (setId: string, name: string) => void;
  deletePictureSet: (setId: string) => void;
  addPictureToSet: (setId: string, imageUrl: string, title?: string) => void;
  addPicturesToSet: (setId: string, items: Array<{ imageUrl: string; title?: string }>) => void;
  updatePictureInSet: (
    setId: string,
    pictureId: string,
    updates: { title?: string; setId?: string; zoomPoint?: { x: number; y: number } }
  ) => void;
  removePictureFromSet: (setId: string, pictureId: string) => void;
  exportSetsToJson: () => Promise<void>;
  importSetsFromJson: (jsonString: string) => boolean;
  setRandomizeOrder: (random: boolean) => void;
  startPictureSession: () => void;
}

export function useGuessPictureMode({
  boxes = [],
  teamManager,
  isMasterPaused = false,
}: GuessPictureModeOptions = {}): GuessPictureModeState {
  const [sets, setSetsState] = useState<PictureSet[]>(() => {
    try {
      const saved = localStorage.getItem(StorageKey.GuessPictureSets);
      if (saved) {
        const parsed = JSON.parse(saved);
        const validated = validateImportedPictureSets(parsed);
        if (validated && validated.length > 0) return validated;
      }
    } catch (e) {
      console.error("Failed to parse saved picture sets from localStorage:", e);
    }
    return buildDefaultPictureSets();
  });

  const isHydratedRef = useRef<boolean>(false);

  // Hydrate latest picture sets from IndexedDB on mount (`FE-01`)
  useEffect(() => {
    let isMounted = true;
    loadPictureSets(buildDefaultPictureSets())
      .then((loaded) => {
        if (!isMounted) return;
        const validated = validateImportedPictureSets(loaded);
        if (validated && validated.length > 0) {
          setSetsState(validated);
        }
        isHydratedRef.current = true;
      })
      .catch((err) => {
        console.error("Failed to hydrate picture sets:", err);
        if (isMounted) {
          isHydratedRef.current = true;
        }
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // Debounced (250 ms) persistence of `sets` back to IndexedDB after hydration (`FE-01`)
  useEffect(() => {
    if (!isHydratedRef.current) return;
    const timer = setTimeout(() => {
      savePictureSets(sets).catch(console.error);
    }, 250);
    return () => clearTimeout(timer);
  }, [sets]);

  const [primarySetId, setPrimarySetIdState] = useState<string>(
    () => DEFAULT_PICTURE_SETS[1]?.id || DEFAULT_PICTURE_SETS[0]?.id || "set-bday"
  );
  const [secondarySetId, setSecondarySetIdState] = useState<string>(
    () => DEFAULT_PICTURE_SETS[0]?.id || "set-movies"
  );
  const [activeSetId, setActiveSetIdState] = useState<string | MovieCategory.All | "all">(MovieCategory.All);
  const [revealMode, setRevealModeState] = useState<PictureRevealMode>(PictureRevealMode.Zoom);
  const [randomizeOrder, setRandomizeOrderState] = useState<boolean>(true);
  const [totalRounds, setTotalRoundsState] = useState<number>(10);

  const [currentItemIndex, setCurrentItemIndex] = useState<number>(0);
  const [currentStage, setCurrentStage] = useState<1 | 2 | 3>(1);
  const [status, setStatus] = useState<GuessPictureStatus>(GuessPictureStatus.Idle);
  const [activeTeamId, setActiveTeamId] = useState<string | null>(null);
  const [lastLockedOutTeamId, setLastLockedOutTeamId] = useState<string | null>(null);
  const [elapsedTimeMs, setElapsedTimeMs] = useState<number>(0);
  const [stageStartedAt, setStageStartedAt] = useState<number | null>(null);
  const [pausedElapsedMs, setPausedElapsedMs] = useState<number>(0);
  const [teams, setTeams] = useState<Record<string, Team>>({});

  const elapsedMsRef = useRef<number>(0);
  const statusRef = useRef<GuessPictureStatus>(status);
  const teamsRef = useRef<Record<string, Team>>(teams);
  const boxesRef = useRef<ButtonBox[]>(boxes);
  const isMasterPausedRef = useRef<boolean>(isMasterPaused);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    teamsRef.current = teams;
  }, [teams]);

  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  useEffect(() => {
    isMasterPausedRef.current = isMasterPaused;
  }, [isMasterPaused]);

  const [activeItems, setActiveItems] = useState<PictureItem[]>([]);

  const rebuildActiveItems = useCallback(
    (pId: string, sId: string, isRandom: boolean, roundsLimit: number, allSets: PictureSet[]) => {
      const set1 = allSets.find((s) => s.id === pId);
      const set2 = allSets.find((s) => s.id === sId);

      let items: PictureItem[] = [];
      if (pId === sId) {
        items = set1 ? [...set1.items] : allSets.flatMap((s) => s.items);
      } else {
        const items1 = set1 ? set1.items : [];
        const items2 = set2 ? set2.items : [];
        items = [...items1, ...items2];
      }

      if (items.length === 0) {
        items = allSets.flatMap((s) => s.items);
      }

      if (isRandom) {
        items = [...items];
        for (let i = items.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [items[i], items[j]] = [items[j], items[i]];
        }
      }

      const count = Math.min(items.length, Math.max(1, roundsLimit));
      const sessionItems = items.slice(0, count);

      setActiveItems(sessionItems);
      setCurrentItemIndex(0);
    },
    []
  );

  // Keep primarySetId / secondarySetId aligned when sets change (e.g., after import or deletion)
  useEffect(() => {
    if (sets.length === 0) return;
    if (!sets.some((s) => s.id === primarySetId)) {
      setPrimarySetIdState(sets[0].id);
    }
    if (!sets.some((s) => s.id === secondarySetId)) {
      setSecondarySetIdState((sets[1] || sets[0]).id);
    }
  }, [sets, primarySetId, secondarySetId]);

  // Single authoritative session item builder while Idle (`FE-01` — duplicate overwriting effect deleted)
  useEffect(() => {
    if (statusRef.current === GuessPictureStatus.Idle) {
      rebuildActiveItems(primarySetId, secondarySetId, randomizeOrder, totalRounds, sets);
    }
  }, [primarySetId, secondarySetId, randomizeOrder, totalRounds, sets, rebuildActiveItems]);

  // Sync teams strictly with teamManager or connected button boxes
  useEffect(() => {
    if (teamManager && teamManager.sessionTeams.length > 0) {
      setTeams((prevTeams) => {
        const nextTeams: Record<string, Team> = {};
        teamManager.sessionTeams.forEach((t: Team) => {
          const existing = prevTeams[t.id];
          nextTeams[t.id] = {
            id: t.id,
            name: t.name,
            color: t.color || DEFAULT_BOX_COLOR_HEX,
            buttonKey: t.buttonKey || `Key${t.name.charAt(0)}`,
            score: t.score,
            isLockedOut: existing ? existing.isLockedOut : false,
          };
        });
        return nextTeams;
      });
    } else {
      setTeams((prevTeams) => {
        const nextTeams: Record<string, Team> = {};
        boxes.forEach((box) => {
          const teamId = `box-${box.id}`;
          const existing = prevTeams[teamId];
          nextTeams[teamId] = {
            id: teamId,
            name: box.name,
            color: box.color || DEFAULT_BOX_COLOR_HEX,
            buttonKey: `Key${box.id}`,
            score: existing ? existing.score : 0,
            isLockedOut: existing ? existing.isLockedOut : false,
          };
        });
        return nextTeams;
      });
    }
  }, [boxes, teamManager, teamManager?.sessionTeams]);

  // Stopwatch timer during active guessing — stable interval (`FE-05`) + slim sync anchors (`FE-14`)
  useEffect(() => {
    const isTicking = status === GuessPictureStatus.Guessing && !isMasterPaused;
    if (!isTicking) {
      setStageStartedAt(null);
      setPausedElapsedMs(elapsedMsRef.current);
      return;
    }

    const anchorTimestamp = Date.now() - elapsedMsRef.current;
    setStageStartedAt(anchorTimestamp);
    setPausedElapsedMs(elapsedMsRef.current);

    const interval = setInterval(() => {
      if (isMasterPausedRef.current) return;
      const nextElapsed = Date.now() - anchorTimestamp;
      elapsedMsRef.current = nextElapsed;
      setElapsedTimeMs(nextElapsed);
    }, 200);

    return () => clearInterval(interval);
  }, [status, isMasterPaused]);

  const unlockAllTeamsMap = useCallback((source: Record<string, Team>, resetScores = false) => {
    const next: Record<string, Team> = {};
    Object.keys(source).forEach((id) => {
      next[id] = {
        ...source[id],
        ...(resetScores ? { score: 0 } : {}),
        isLockedOut: false,
      };
    });
    return next;
  }, []);

  const handleTeamBuzz = useCallback(
    (teamId: string) => {
      if (isMasterPausedRef.current) return;
      const currentTeams = teamsRef.current;
      const team = currentTeams[teamId];

      if (!team || team.isLockedOut) return;
      if (statusRef.current !== GuessPictureStatus.Guessing) return;

      statusRef.current = GuessPictureStatus.Buzzed;
      soundEngine.playSfx(SoundEffectType.Buzzer);
      setActiveTeamId(teamId);
      setStatus(GuessPictureStatus.Buzzed);

      syncHardwareOnTeamBuzz(teamId, team.color, boxesRef.current, teamManager, isMasterPausedRef.current).catch(
        console.error
      );
    },
    [teamManager]
  );

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    serialReceiver
      .onButtonEvent((payload) => {
        if (payload.status === BoxEventStatus.Pressed || payload.status === BoxEventStatus.PressedDown) {
          let teamId: string | null = null;
          if (teamManager) {
            teamId = teamManager.boxAssignments[payload.box_id] || null;
            if (!teamId) {
              const matched = teamManager.sessionTeams.find((t: Team) => t.id === `box-${payload.box_id}`);
              teamId = matched ? matched.id : `box-${payload.box_id}`;
            }
          } else {
            teamId = `box-${payload.box_id}`;
          }

          if (teamId) {
            handleTeamBuzz(teamId);
          }
        }
      })
      .then((unsub) => {
        unlisten = unsub;
      });

    return () => {
      if (unlisten) unlisten();
    };
  }, [handleTeamBuzz, teamManager]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isMasterPausedRef.current) return;
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }

      const currentTeams = teamsRef.current;
      const matchingTeam = Object.values(currentTeams).find(
        (t) =>
          t.buttonKey?.toLowerCase() === e.code.toLowerCase() ||
          t.buttonKey?.toLowerCase() === e.key.toLowerCase()
      );

      if (matchingTeam) {
        handleTeamBuzz(matchingTeam.id);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleTeamBuzz]);

  const currentPicture = activeItems[currentItemIndex] || null;
  const currentSet = currentPicture ? sets.find((s) => s.id === currentPicture.setId) || null : null;
  const primarySet = sets.find((s) => s.id === primarySetId) || null;
  const secondarySet = sets.find((s) => s.id === secondarySetId) || null;
  const stagePoints = currentStage === 1 ? 3 : currentStage === 2 ? 2 : 1;

  const startPictureSession = useCallback(() => {
    rebuildActiveItems(primarySetId, secondarySetId, randomizeOrder, totalRounds, sets);
    const unlocked = unlockAllTeamsMap(teamsRef.current, false);
    teamsRef.current = unlocked;
    statusRef.current = GuessPictureStatus.Guessing;
    elapsedMsRef.current = 0;

    setTeams(unlocked);
    setStatus(GuessPictureStatus.Guessing);
    setCurrentStage(1);
    setActiveTeamId(null);
    setLastLockedOutTeamId(null);
    setElapsedTimeMs(0);
    setPausedElapsedMs(0);
    setStageStartedAt(Date.now());

    syncHardwareForGuessingTeams(unlocked, boxesRef.current, teamManager, isMasterPausedRef.current).catch(
      console.error
    );
  }, [primarySetId, secondarySetId, randomizeOrder, totalRounds, sets, rebuildActiveItems, unlockAllTeamsMap, teamManager]);

  const startRound = useCallback(() => {
    statusRef.current = GuessPictureStatus.Guessing;
    setStatus(GuessPictureStatus.Guessing);
    setActiveTeamId(null);
    syncHardwareForGuessingTeams(teamsRef.current, boxesRef.current, teamManager, isMasterPausedRef.current).catch(
      console.error
    );
  }, [teamManager]);

  const nextStage = useCallback(() => {
    if (currentStage === 1) {
      setCurrentStage(2);
    } else if (currentStage === 2) {
      setCurrentStage(3);
    } else {
      statusRef.current = GuessPictureStatus.PictureFailed;
      setStatus(GuessPictureStatus.PictureFailed);
      serialReceiver.lockAll().catch(console.error);
    }
  }, [currentStage]);

  const handleCorrect = useCallback(() => {
    if (!activeTeamId) return;

    soundEngine.playSfx(SoundEffectType.Correct);
    setTeams((prev) => {
      const current = prev[activeTeamId];
      if (!current) return prev;
      const next = {
        ...prev,
        [activeTeamId]: {
          ...current,
          score: current.score + stagePoints,
        },
      };
      teamsRef.current = next;
      return next;
    });

    if (teamManager) {
      teamManager.updateTeamScore(activeTeamId, stagePoints);
    }

    statusRef.current = GuessPictureStatus.PictureSuccess;
    setStatus(GuessPictureStatus.PictureSuccess);
    serialReceiver.lockAll().catch(console.error);
  }, [activeTeamId, stagePoints, teamManager]);

  const handleIncorrect = useCallback(() => {
    if (!activeTeamId) return;

    soundEngine.playSfx(SoundEffectType.Incorrect);
    const failedTeamId = activeTeamId;

    const nextWithFailedLocked: Record<string, Team> = {};
    Object.keys(teamsRef.current).forEach((id) => {
      nextWithFailedLocked[id] = {
        ...teamsRef.current[id],
        isLockedOut: id === failedTeamId ? true : teamsRef.current[id].isLockedOut,
      };
    });

    const remainingActiveTeams = Object.values(nextWithFailedLocked).filter((t) => !t.isLockedOut);

    setLastLockedOutTeamId(failedTeamId);
    setActiveTeamId(null);

    if (remainingActiveTeams.length === 0) {
      if (currentStage < 3) {
        // All teams missed this stage — advance stage AND reset lockouts so teams can buzz on new stage (`FE-01`)
        const unlockedForNextStage = unlockAllTeamsMap(nextWithFailedLocked, false);
        teamsRef.current = unlockedForNextStage;
        statusRef.current = GuessPictureStatus.Guessing;

        setTeams(unlockedForNextStage);
        setCurrentStage((currentStage + 1) as 2 | 3);
        setStatus(GuessPictureStatus.Guessing);

        syncHardwareForGuessingTeams(
          unlockedForNextStage,
          boxesRef.current,
          teamManager,
          isMasterPausedRef.current
        ).catch(console.error);
      } else {
        teamsRef.current = nextWithFailedLocked;
        statusRef.current = GuessPictureStatus.PictureFailed;

        setTeams(nextWithFailedLocked);
        setStatus(GuessPictureStatus.PictureFailed);

        syncHardwareResetQuiz(
          true,
          nextWithFailedLocked,
          boxesRef.current,
          teamManager,
          isMasterPausedRef.current
        ).catch(console.error);
      }
    } else {
      teamsRef.current = nextWithFailedLocked;
      statusRef.current = GuessPictureStatus.Guessing;

      setTeams(nextWithFailedLocked);
      setStatus(GuessPictureStatus.Guessing);

      syncHardwareForGuessingTeams(
        nextWithFailedLocked,
        boxesRef.current,
        teamManager,
        isMasterPausedRef.current
      ).catch(console.error);
    }
  }, [activeTeamId, currentStage, unlockAllTeamsMap, teamManager]);

  const reopenRound = useCallback(() => {
    const unlocked = unlockAllTeamsMap(teamsRef.current, false);
    teamsRef.current = unlocked;
    statusRef.current = GuessPictureStatus.Guessing;

    setTeams(unlocked);
    setActiveTeamId(null);
    setLastLockedOutTeamId(null);
    setStatus(GuessPictureStatus.Guessing);

    syncHardwareForGuessingTeams(unlocked, boxesRef.current, teamManager, isMasterPausedRef.current).catch(
      console.error
    );
  }, [unlockAllTeamsMap, teamManager]);

  const resetPicture = useCallback(() => {
    const unlocked = unlockAllTeamsMap(teamsRef.current, false);
    teamsRef.current = unlocked;
    statusRef.current = GuessPictureStatus.Guessing;
    elapsedMsRef.current = 0;

    setCurrentStage(1);
    setStatus(GuessPictureStatus.Guessing);
    setActiveTeamId(null);
    setLastLockedOutTeamId(null);
    setElapsedTimeMs(0);
    setPausedElapsedMs(0);
    setStageStartedAt(Date.now());
    setTeams(unlocked);

    syncHardwareForGuessingTeams(unlocked, boxesRef.current, teamManager, isMasterPausedRef.current).catch(
      console.error
    );
  }, [unlockAllTeamsMap, teamManager]);

  const nextPicture = useCallback(() => {
    if (currentItemIndex < activeItems.length - 1) {
      setCurrentItemIndex((prev) => prev + 1);
      resetPicture();
    } else {
      statusRef.current = GuessPictureStatus.Idle;
      setStatus(GuessPictureStatus.Idle);
      syncHardwareResetQuiz(false, teamsRef.current, boxesRef.current, teamManager, isMasterPausedRef.current).catch(
        console.error
      );
    }
  }, [currentItemIndex, activeItems.length, resetPicture, teamManager]);

  const prevPicture = useCallback(() => {
    if (currentItemIndex > 0) {
      setCurrentItemIndex((prev) => prev - 1);
      resetPicture();
    }
  }, [currentItemIndex, resetPicture]);

  const selectPicture = useCallback(
    (index: number) => {
      if (index >= 0 && index < activeItems.length) {
        setCurrentItemIndex(index);
        resetPicture();
      }
    },
    [activeItems.length, resetPicture]
  );

  const resetGame = useCallback(() => {
    const unlocked = unlockAllTeamsMap(teamsRef.current, true);
    teamsRef.current = unlocked;
    statusRef.current = GuessPictureStatus.Idle;
    elapsedMsRef.current = 0;

    setStatus(GuessPictureStatus.Idle);
    setCurrentItemIndex(0);
    setCurrentStage(1);
    setActiveTeamId(null);
    setLastLockedOutTeamId(null);
    setElapsedTimeMs(0);
    setPausedElapsedMs(0);
    setStageStartedAt(null);
    setTeams(unlocked);

    syncHardwareResetQuiz(false, unlocked, boxesRef.current, teamManager, isMasterPausedRef.current).catch(
      console.error
    );
  }, [unlockAllTeamsMap, teamManager]);

  const {
    addPictureSet,
    updatePictureSet,
    deletePictureSet,
    addPictureToSet,
    addPicturesToSet,
    updatePictureInSet,
    removePictureFromSet,
    exportSetsToJson,
    importSetsFromJson,
  } = usePictureCatalogActions({
    sets,
    setSetsState,
    activeSetId,
    setActiveSetIdState,
    isHydratedRef,
  });

  const effectiveRevealMode =
    revealMode === PictureRevealMode.Random
      ? currentItemIndex % 2 === 0
        ? PictureRevealMode.Zoom
        : PictureRevealMode.Blur
      : revealMode;

  const gameState: GuessPictureGameState = useMemo(
    () => ({
      sets,
      primarySetId,
      secondarySetId,
      activeSetId,
      activeItems,
      currentItemIndex,
      currentStage,
      revealMode,
      effectiveRevealMode,
      status,
      activeTeamId,
      teams,
      elapsedTimeMs,
      lastLockedOutTeamId,
      totalRounds,
      randomizeOrder,
    }),
    [
      sets,
      primarySetId,
      secondarySetId,
      activeSetId,
      activeItems,
      currentItemIndex,
      currentStage,
      revealMode,
      effectiveRevealMode,
      status,
      activeTeamId,
      teams,
      elapsedTimeMs,
      lastLockedOutTeamId,
      totalRounds,
      randomizeOrder,
    ]
  );

  // Slim Projector Sync State — zero `sets`/`activeItems` base64 catalogues & zero 10Hz stopwatch churn (`FE-14`)
  const syncState: GuessPictureSyncState = useMemo(
    () => ({
      status,
      currentPicture: currentPicture
        ? {
          id: currentPicture.id,
          imageUrl: currentPicture.imageUrl,
          title: currentPicture.title,
          zoomPoint: currentPicture.zoomPoint,
        }
        : null,
      currentItemIndex,
      totalCount: activeItems.length,
      currentStage,
      revealMode,
      effectiveRevealMode,
      activeCategoryTitle: currentSet?.name || null,
      primaryCategoryTitle: primarySet?.name || null,
      secondaryCategoryTitle: secondarySet?.name || null,
      isDualCategory: Boolean(primarySet && secondarySet && primarySetId !== secondarySetId),
      activeTeamId,
      teams,
      stageStartedAt,
      pausedElapsedMs,
      lastLockedOutTeamId,
    }),
    [
      status,
      currentPicture,
      currentItemIndex,
      activeItems.length,
      currentStage,
      revealMode,
      effectiveRevealMode,
      currentSet?.name,
      primarySet,
      secondarySet,
      primarySetId,
      secondarySetId,
      activeTeamId,
      teams,
      stageStartedAt,
      pausedElapsedMs,
      lastLockedOutTeamId,
    ]
  );

  return {
    mode: OperatingMode.GuessPicture,
    gameState,
    syncState,
    currentPicture,
    currentSet,
    stagePoints,
    startRound,
    nextStage,
    handleCorrect,
    handleIncorrect,
    reopenRound,
    nextPicture,
    prevPicture,
    resetPicture,
    resetGame,
    selectPicture,
    setRevealMode: setRevealModeState,
    setPrimarySetId: setPrimarySetIdState,
    setSecondarySetId: setSecondarySetIdState,
    setActiveSetId: setActiveSetIdState,
    setTotalRounds: setTotalRoundsState,
    addPictureSet,
    updatePictureSet,
    deletePictureSet,
    addPictureToSet,
    addPicturesToSet,
    updatePictureInSet,
    removePictureFromSet,
    exportSetsToJson,
    importSetsFromJson,
    setRandomizeOrder: setRandomizeOrderState,
    startPictureSession,
  };
}
