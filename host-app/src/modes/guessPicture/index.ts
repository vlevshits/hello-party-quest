import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  OperatingMode,
  GuessPictureStatus,
  PictureRevealMode,
  PictureItem,
  PictureSet,
  GuessPictureGameState,
  Team,
  ButtonBox
} from "../types";
import { SoundEffectType } from "../../types/enums";
import { serialReceiver } from "../../services/serialReceiver";
import { soundEngine } from "../../services/soundEngine";
import { loadPictureSets } from "../../services/pictureStorage";
import { TeamManagerHook } from "../../hooks/useTeamManager";

// Helper to construct SVG data URIs for high quality demo image placeholders
function createSvgDataUri(bgGradient: string, iconEmoji: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        ${bgGradient}
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.25"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0.6"/>
      </radialGradient>
    </defs>
    <rect width="1200" height="800" fill="url(#bg)"/>
    <rect width="1200" height="800" fill="url(#glow)"/>
    <circle cx="600" cy="400" r="180" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.2)" stroke-width="4"/>
    <text x="600" y="430" font-family="system-ui, sans-serif" font-size="140" text-anchor="middle" dominant-baseline="middle">${iconEmoji}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const DEFAULT_PICTURE_SETS: PictureSet[] = [
  {
    id: "set-movies",
    name: "Скриншоты из фильмов",
    items: [
      {
        id: "pic-movie-1",
        setId: "set-movies",
        title: "Космическая Одиссея",
        imageUrl: createSvgDataUri('<stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#0284c7"/>', "🎬"),
        zoomPoint: { x: 50, y: 45 }
      },
      {
        id: "pic-movie-2",
        setId: "set-movies",
        title: "Киберпанк Город",
        imageUrl: createSvgDataUri('<stop offset="0%" stop-color="#4c1d95"/><stop offset="100%" stop-color="#db2777"/>', "🌃"),
        zoomPoint: { x: 50, y: 50 }
      },
      {
        id: "pic-movie-3",
        setId: "set-movies",
        title: "Затерянный Замок",
        imageUrl: createSvgDataUri('<stop offset="0%" stop-color="#064e3b"/><stop offset="100%" stop-color="#10b981"/>', "🏰"),
        zoomPoint: { x: 50, y: 50 }
      }
    ]
  },
  {
    id: "set-bday",
    name: "Фотографии именинника",
    items: [
      {
        id: "pic-bday-1",
        setId: "set-bday",
        title: "Праздничный Торт",
        imageUrl: createSvgDataUri('<stop offset="0%" stop-color="#78350f"/><stop offset="100%" stop-color="#f59e0b"/>', "🎂"),
        zoomPoint: { x: 50, y: 50 }
      },
      {
        id: "pic-bday-2",
        setId: "set-bday",
        title: "Вечеринка с друзьями",
        imageUrl: createSvgDataUri('<stop offset="0%" stop-color="#831843"/><stop offset="100%" stop-color="#f43f5e"/>', "🎉"),
        zoomPoint: { x: 50, y: 50 }
      },
      {
        id: "pic-bday-3",
        setId: "set-bday",
        title: "Детские воспоминания",
        imageUrl: createSvgDataUri('<stop offset="0%" stop-color="#1e1b4b"/><stop offset="100%" stop-color="#6366f1"/>', "🎈"),
        zoomPoint: { x: 50, y: 50 }
      }
    ]
  }
];

export interface GuessPictureModeOptions {
  boxes?: ButtonBox[];
  teamManager?: TeamManagerHook;
}

export interface GuessPictureModeState {
  mode: OperatingMode.GuessPicture;
  gameState: GuessPictureGameState;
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
  setActiveSetId: (setId: string | 'all') => void;
  setTotalRounds: (rounds: number) => void;
  addPictureSet: (name: string) => PictureSet;
  updatePictureSet: (setId: string, name: string) => void;
  deletePictureSet: (setId: string) => void;
  addPictureToSet: (setId: string, imageUrl: string, title?: string) => void;
  addPicturesToSet: (setId: string, items: Array<{ imageUrl: string; title?: string }>) => void;
  updatePictureInSet: (setId: string, pictureId: string, updates: { title?: string; setId?: string; zoomPoint?: { x: number; y: number } }) => void;
  removePictureFromSet: (setId: string, pictureId: string) => void;
  exportSetsToJson: () => void;
  importSetsFromJson: (jsonString: string) => boolean;
  setRandomizeOrder: (random: boolean) => void;
  startPictureSession: () => void;
}

export function useGuessPictureMode({ boxes = [], teamManager }: GuessPictureModeOptions = {}): GuessPictureModeState {
  // Picture Sets State with IndexedDB & LocalStorage fallback
  const [sets, setSetsState] = useState<PictureSet[]>(() => {
    try {
      const saved = localStorage.getItem("quest_hub_guess_picture_sets_v1");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.error("Failed to parse saved picture sets from localStorage:", e);
    }
    return DEFAULT_PICTURE_SETS;
  });

  // Load latest picture sets from IndexedDB on mount
  useEffect(() => {
    let isMounted = true;
    loadPictureSets(DEFAULT_PICTURE_SETS).then((loaded) => {
      if (isMounted && loaded && loaded.length > 0) {
        setSetsState(loaded);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const [primarySetId, setPrimarySetIdState] = useState<string>(() => DEFAULT_PICTURE_SETS[1]?.id || DEFAULT_PICTURE_SETS[0]?.id || "set-bday");
  const [secondarySetId, setSecondarySetIdState] = useState<string>(() => DEFAULT_PICTURE_SETS[0]?.id || "set-movies");
  const [activeSetId, setActiveSetIdState] = useState<string | 'all'>('all');
  const [revealMode, setRevealModeState] = useState<PictureRevealMode>(PictureRevealMode.Zoom);
  const [randomizeOrder, setRandomizeOrderState] = useState<boolean>(true);
  const [totalRounds, setTotalRoundsState] = useState<number>(10);

  const [currentItemIndex, setCurrentItemIndex] = useState<number>(0);
  const [currentStage, setCurrentStage] = useState<1 | 2 | 3>(1);
  const [status, setStatus] = useState<GuessPictureStatus>(GuessPictureStatus.Idle);
  const [activeTeamId, setActiveTeamId] = useState<string | null>(null);
  const [lastLockedOutTeamId, setLastLockedOutTeamId] = useState<string | null>(null);
  const [elapsedTimeMs, setElapsedTimeMs] = useState<number>(0);
  const [teams, setTeams] = useState<Record<string, Team>>({});

  const startTimeRef = useRef<number | null>(null);
  const statusRef = useRef(status);
  const teamsRef = useRef(teams);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    teamsRef.current = teams;
  }, [teams]);

  // Active items derived from selected primary and secondary sets
  const [activeItems, setActiveItems] = useState<PictureItem[]>([]);

  const rebuildActiveItems = useCallback((pId: string, sId: string, isRandom: boolean, roundsLimit: number, allSets: PictureSet[]) => {
    const set1 = allSets.find(s => s.id === pId);
    const set2 = allSets.find(s => s.id === sId);

    let items: PictureItem[] = [];
    if (pId === sId) {
      items = set1 ? [...set1.items] : allSets.flatMap(s => s.items);
    } else {
      const items1 = set1 ? set1.items : [];
      const items2 = set2 ? set2.items : [];
      items = [...items1, ...items2];
    }

    if (isRandom) {
      // Fisher-Yates shuffle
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
  }, []);

  useEffect(() => {
    rebuildActiveItems(primarySetId, secondarySetId, randomizeOrder, totalRounds, sets);
  }, [primarySetId, secondarySetId, randomizeOrder, totalRounds, sets, rebuildActiveItems]);

  // Update active items when sets or activeSetId changes
  useEffect(() => {
    let items: PictureItem[] = [];
    if (activeSetId === 'all') {
      items = sets.flatMap(s => s.items);
    } else {
      const targetSet = sets.find(s => s.id === activeSetId);
      items = targetSet ? targetSet.items : [];
    }
    setActiveItems(items);
    setCurrentItemIndex(0);
  }, [sets, activeSetId]);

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
            color: t.color || "#38bdf8",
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
        if (boxes.length > 0) {
          boxes.forEach((box) => {
            const teamId = `box-${box.id}`;
            const existing = prevTeams[teamId];
            nextTeams[teamId] = {
              id: teamId,
              name: box.name || `Team ${box.id}`,
              color: box.color || "#38bdf8",
              buttonKey: `Key${box.id}`,
              score: existing ? existing.score : 0,
              isLockedOut: existing ? existing.isLockedOut : false
            };
          });
        }
        return nextTeams;
      });
    }
  }, [boxes, teamManager, teamManager?.sessionTeams]);

  // Stopwatch timer during active guessing
  useEffect(() => {
    let interval: any = null;

    if (status === GuessPictureStatus.Guessing || status === GuessPictureStatus.Buzzed) {
      if (!startTimeRef.current) {
        startTimeRef.current = Date.now() - elapsedTimeMs;
      }
      interval = setInterval(() => {
        setElapsedTimeMs(Date.now() - (startTimeRef.current || Date.now()));
      }, 100);
    } else {
      startTimeRef.current = null;
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [status, elapsedTimeMs]);

  // Trigger team buzz
  const handleTeamBuzz = useCallback((teamId: string) => {
    const currentTeams = teamsRef.current;
    const team = currentTeams[teamId];

    if (!team || team.isLockedOut) return;
    if (statusRef.current !== GuessPictureStatus.Guessing) return;

    soundEngine.playSfx(SoundEffectType.Buzzer);
    setActiveTeamId(teamId);
    setStatus(GuessPictureStatus.Buzzed);
  }, []);

  // Listen to physical button events
  useEffect(() => {
    let unlisten: (() => void) | undefined;

    serialReceiver
      .onButtonEvent((payload) => {
        if (payload.status === "PRESSED" || payload.status === "PRESSED_DOWN") {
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

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }

      const currentTeams = teamsRef.current;
      const matchingTeam = Object.values(currentTeams).find(
        (t) => t.buttonKey?.toLowerCase() === e.code.toLowerCase() || t.buttonKey?.toLowerCase() === e.key.toLowerCase()
      );

      if (matchingTeam) {
        handleTeamBuzz(matchingTeam.id);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleTeamBuzz]);

  const currentPicture = activeItems[currentItemIndex] || null;
  const currentSet = currentPicture ? sets.find(s => s.id === currentPicture.setId) || null : null;
  const stagePoints = currentStage === 1 ? 3 : currentStage === 2 ? 2 : 1;

  // Session Control Actions
  const startPictureSession = useCallback(() => {
    rebuildActiveItems(primarySetId, secondarySetId, true, totalRounds, sets);
    setStatus(GuessPictureStatus.Guessing);
    setCurrentStage(1);
    setActiveTeamId(null);
    setLastLockedOutTeamId(null);
    setElapsedTimeMs(0);
    startTimeRef.current = Date.now();
  }, [primarySetId, secondarySetId, totalRounds, sets, rebuildActiveItems]);

  const startRound = useCallback(() => {
    setStatus(GuessPictureStatus.Guessing);
    setActiveTeamId(null);
  }, []);

  const nextStage = useCallback(() => {
    if (currentStage === 1) setCurrentStage(2);
    else if (currentStage === 2) setCurrentStage(3);
    else setStatus(GuessPictureStatus.PictureFailed);
  }, [currentStage]);

  const handleCorrect = useCallback(() => {
    if (!activeTeamId) return;

    soundEngine.playSfx(SoundEffectType.Correct);
    setTeams(prev => {
      const current = prev[activeTeamId];
      if (!current) return prev;
      return {
        ...prev,
        [activeTeamId]: {
          ...current,
          score: current.score + stagePoints
        }
      };
    });

    if (teamManager) {
      teamManager.updateTeamScore(activeTeamId, stagePoints);
    }

    setStatus(GuessPictureStatus.PictureSuccess);
  }, [activeTeamId, stagePoints, teamManager]);

  const handleIncorrect = useCallback(() => {
    if (!activeTeamId) return;

    soundEngine.playSfx(SoundEffectType.Incorrect);
    // Lockout the active team for this item
    setTeams(prev => {
      const current = prev[activeTeamId];
      if (!current) return prev;
      return {
        ...prev,
        [activeTeamId]: {
          ...current,
          isLockedOut: true
        }
      };
    });

    setLastLockedOutTeamId(activeTeamId);
    setActiveTeamId(null);

    // Check if all active teams are locked out
    const remainingActiveTeams = Object.values(teams).filter(
      t => t.id !== activeTeamId && !t.isLockedOut
    );

    if (remainingActiveTeams.length === 0) {
      // All teams failed -> advance stage or end round
      if (currentStage < 3) {
        nextStage();
        setStatus(GuessPictureStatus.Guessing);
      } else {
        setStatus(GuessPictureStatus.PictureFailed);
      }
    } else {
      // Keep guessing for other teams
      setStatus(GuessPictureStatus.Guessing);
    }
  }, [activeTeamId, teams, currentStage, nextStage]);

  // Re-open round: Unlock team lockouts so players can buzz again without changing stage
  const reopenRound = useCallback(() => {
    setTeams(prev => {
      const reset = { ...prev };
      Object.keys(reset).forEach(k => {
        reset[k] = { ...reset[k], isLockedOut: false };
      });
      return reset;
    });

    setActiveTeamId(null);
    setLastLockedOutTeamId(null);
    setStatus(GuessPictureStatus.Guessing);
  }, []);

  const resetPicture = useCallback(() => {
    setCurrentStage(1);
    setStatus(GuessPictureStatus.Guessing);
    setActiveTeamId(null);
    setLastLockedOutTeamId(null);
    setTeams(prev => {
      const reset = { ...prev };
      Object.keys(reset).forEach(k => {
        reset[k] = { ...reset[k], isLockedOut: false };
      });
      return reset;
    });
  }, []);

  const nextPicture = useCallback(() => {
    if (currentItemIndex < activeItems.length - 1) {
      setCurrentItemIndex(prev => prev + 1);
      resetPicture();
    } else {
      setStatus(GuessPictureStatus.Idle);
    }
  }, [currentItemIndex, activeItems.length, resetPicture]);

  const prevPicture = useCallback(() => {
    if (currentItemIndex > 0) {
      setCurrentItemIndex(prev => prev - 1);
      resetPicture();
    }
  }, [currentItemIndex, resetPicture]);

  const selectPicture = useCallback((index: number) => {
    if (index >= 0 && index < activeItems.length) {
      setCurrentItemIndex(index);
      resetPicture();
    }
  }, [activeItems.length, resetPicture]);

  const resetGame = useCallback(() => {
    setStatus(GuessPictureStatus.Idle);
    setCurrentItemIndex(0);
    setCurrentStage(1);
    setActiveTeamId(null);
    setLastLockedOutTeamId(null);
    setElapsedTimeMs(0);
    setTeams(prev => {
      const reset = { ...prev };
      Object.keys(reset).forEach(k => {
        reset[k] = { ...reset[k], score: 0, isLockedOut: false };
      });
      return reset;
    });
  }, []);

  // Category & Set Management
  const addPictureSet = useCallback((name: string): PictureSet => {
    const newSet: PictureSet = {
      id: `set-${Date.now()}`,
      name: name.trim() || "Новая категория",
      items: []
    };
    setSetsState(prev => [...prev, newSet]);
    return newSet;
  }, []);

  const updatePictureSet = useCallback((setId: string, name: string) => {
    setSetsState(prev => prev.map(s => {
      if (s.id === setId) {
        return { ...s, name: name.trim() || s.name };
      }
      return s;
    }));
  }, []);

  const deletePictureSet = useCallback((setId: string) => {
    setSetsState(prev => prev.filter(s => s.id !== setId));
    if (activeSetId === setId) {
      setActiveSetIdState('all');
    }
  }, [activeSetId]);

  const addPictureToSet = useCallback((setId: string, imageUrl: string, title?: string) => {
    const newPicture: PictureItem = {
      id: `pic-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      setId,
      imageUrl,
      title: title?.trim() || undefined,
      zoomPoint: { x: 50, y: 50 }
    };

    setSetsState(prev => prev.map(s => {
      if (s.id === setId) {
        return { ...s, items: [...s.items, newPicture] };
      }
      return s;
    }));
  }, []);

  const addPicturesToSet = useCallback((setId: string, items: Array<{ imageUrl: string; title?: string }>) => {
    if (items.length === 0) return;
    const newPictures: PictureItem[] = items.map((item, idx) => ({
      id: `pic-${Date.now()}-${idx}-${Math.random().toString(36).substr(2, 4)}`,
      setId,
      imageUrl: item.imageUrl,
      title: item.title?.trim() || undefined,
      zoomPoint: { x: 50, y: 50 }
    }));

    setSetsState(prev => prev.map(s => {
      if (s.id === setId) {
        return { ...s, items: [...s.items, ...newPictures] };
      }
      return s;
    }));
  }, []);

  const updatePictureInSet = useCallback((
    setId: string,
    pictureId: string,
    updates: { title?: string; setId?: string; zoomPoint?: { x: number; y: number } }
  ) => {
    setSetsState(prev => {
      const sourceSet = prev.find(s => s.id === setId);
      const pic = sourceSet?.items.find(p => p.id === pictureId);
      if (!pic) return prev;

      const newTargetSetId = updates.setId || setId;
      const updatedPic: PictureItem = {
        ...pic,
        title: updates.title !== undefined ? (updates.title.trim() || undefined) : pic.title,
        setId: newTargetSetId,
        zoomPoint: updates.zoomPoint || pic.zoomPoint
      };

      if (newTargetSetId === setId) {
        return prev.map(s => s.id === setId ? {
          ...s,
          items: s.items.map(p => p.id === pictureId ? updatedPic : p)
        } : s);
      } else {
        return prev.map(s => {
          if (s.id === setId) {
            return { ...s, items: s.items.filter(p => p.id !== pictureId) };
          }
          if (s.id === newTargetSetId) {
            return { ...s, items: [...s.items, updatedPic] };
          }
          return s;
        });
      }
    });
  }, []);

  const removePictureFromSet = useCallback((setId: string, pictureId: string) => {
    setSetsState(prev => prev.map(s => {
      if (s.id === setId) {
        return { ...s, items: s.items.filter(item => item.id !== pictureId) };
      }
      return s;
    }));
  }, []);

  // JSON Import & Export
  const exportSetsToJson = useCallback(() => {
    const jsonString = JSON.stringify(sets, null, 2);
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `quest_hub_picture_sets_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [sets]);

  const importSetsFromJson = useCallback((jsonString: string): boolean => {
    try {
      const parsed = JSON.parse(jsonString);
      if (Array.isArray(parsed) && parsed.length > 0) {
        setSetsState(parsed);
        return true;
      }
    } catch (e) {
      console.error("Failed to import picture sets JSON:", e);
    }
    return false;
  }, []);

  const effectiveRevealMode = revealMode === PictureRevealMode.Random
    ? (currentItemIndex % 2 === 0 ? PictureRevealMode.Zoom : PictureRevealMode.Blur)
    : revealMode;

  const gameState: GuessPictureGameState = useMemo(() => ({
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
    totalRounds: activeItems.length,
    randomizeOrder
  }), [
    sets, primarySetId, secondarySetId, activeSetId, activeItems,
    currentItemIndex, currentStage, revealMode, effectiveRevealMode,
    status, activeTeamId, teams, elapsedTimeMs, lastLockedOutTeamId,
    randomizeOrder
  ]);

  return {
    mode: OperatingMode.GuessPicture,
    gameState,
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
    startPictureSession
  };
}
