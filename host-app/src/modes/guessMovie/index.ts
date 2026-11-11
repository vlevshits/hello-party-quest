import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  OperatingMode,
  GuessMovieStatus,
  GuessMovieStage,
  MovieItem,
  MovieCategory,
  MovieCategoryValue,
  MovieList,
  Team,
  GameState,
  ButtonBox,
  BoxEventStatus,
} from "../types";
import { SoundEffectType } from "../../types/enums";
import { DEFAULT_BOX_COLOR_HEX } from "../config";
import { DEFAULT_MOVIES, DEFAULT_MOVIE_LISTS } from "../../data/defaultMovies";
import { serialReceiver } from "../../services/serialReceiver";
import { soundEngine } from "../../services/soundEngine";
import { TeamManagerHook } from "../../hooks/useTeamManager";
import { exportJsonFile } from "../../lib/exportJson";
import { validateImportedMoviesPayload } from "../../lib/jsonValidators";
import {
  syncHardwareForGuessingTeams,
  syncHardwareOnTeamBuzz,
  syncHardwareResetQuiz,
} from "../../lib/quizHardwareSync";

export interface GuessMovieModeOptions {
  boxes?: ButtonBox[];
  teamManager?: TeamManagerHook;
  isMasterPaused?: boolean;
}

export interface GuessMovieModeState {
  mode: OperatingMode.GuessMovie;
  gameState: GameState;
  currentMovie: MovieItem;
  stagePoints: number;
  startMovie: () => void;
  nextStage: () => void;
  handleCorrect: () => void;
  handleIncorrect: () => void;
  nextMovie: () => void;
  prevMovie: () => void;
  resetMovie: () => void;
  resetGame: () => void;
  pickRandomMovie: () => void;
  selectMovie: (index: number) => void;
  setMovies: (movies: MovieItem[]) => void;
  addMovie: (movie: Omit<MovieItem, "id">) => void;
  updateMovie: (movie: MovieItem) => void;
  removeMovie: (id: string) => void;
  createCustomList: (name: string, movieIds: string[], name_ru?: string) => void;
  updateCustomList: (list: MovieList) => void;
  deleteCustomList: (id: string) => void;
  setSelectedListId: (id: string | null) => void;
  setTotalRounds: (rounds: number) => void;
  setSelectedCategory: (cat: MovieCategoryValue) => void;
  setRandomizeOrder: (random: boolean) => void;
  startMovieSession: () => void;
  exportMoviesToJson: () => Promise<void>;
  importMoviesFromJson: (jsonString: string) => boolean;
}

export function useGuessMovieMode({
  boxes = [],
  teamManager,
  isMasterPaused = false,
}: GuessMovieModeOptions = {}): GuessMovieModeState {
  const [allMovies, setAllMoviesState] = useState<MovieItem[]>(() => {
    const saved = localStorage.getItem("quest_hub_guess_movies_v2");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const validated = validateImportedMoviesPayload(parsed);
        if (validated && validated.movies.length > 0) return validated.movies;
      } catch (e) {
        console.error("Failed to parse saved guess movies:", e);
      }
    }
    return DEFAULT_MOVIES;
  });

  const [customLists, setCustomListsState] = useState<MovieList[]>(() => {
    const saved = localStorage.getItem("quest_hub_movie_lists_v1");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {
        console.error("Failed to parse saved movie lists:", e);
      }
    }
    return DEFAULT_MOVIE_LISTS;
  });

  const [selectedListId, setSelectedListIdState] = useState<string | null>(null);
  const [totalRounds, setTotalRoundsState] = useState<number>(10);
  const [selectedCategory, setSelectedCategoryState] = useState<MovieCategoryValue>(MovieCategory.All);
  const [randomizeOrder, setRandomizeOrderState] = useState<boolean>(true);

  const [sessionMovies, setSessionMovies] = useState<MovieItem[]>(() => DEFAULT_MOVIES.slice(0, 10));
  const [currentMovieIndex, setCurrentMovieIndex] = useState<number>(0);
  const [currentStage, setCurrentStage] = useState<1 | 2 | 3>(GuessMovieStage.Stage1 as 1);
  const [status, setStatus] = useState<GuessMovieStatus>(GuessMovieStatus.Idle);
  const [activeTeamId, setActiveTeamId] = useState<string | null>(null);
  const [lastLockedOutTeamId, setLastLockedOutTeamId] = useState<string | null>(null);
  const [elapsedTimeMs, setElapsedTimeMs] = useState<number>(0);
  const [teams, setTeams] = useState<Record<string, Team>>({});

  const elapsedMsRef = useRef<number>(0);
  const statusRef = useRef<GuessMovieStatus>(status);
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

  const saveAllMovies = useCallback((newMovies: MovieItem[]) => {
    setAllMoviesState(newMovies);
    localStorage.setItem("quest_hub_guess_movies_v2", JSON.stringify(newMovies));
  }, []);

  const saveCustomLists = useCallback((newLists: MovieList[]) => {
    setCustomListsState(newLists);
    localStorage.setItem("quest_hub_movie_lists_v1", JSON.stringify(newLists));
  }, []);

  const createCustomList = useCallback(
    (name: string, movieIds: string[], name_ru?: string) => {
      const newList: MovieList = {
        id: `list-${Date.now()}`,
        name: name.trim(),
        name_ru: name_ru?.trim() || name.trim(),
        movieIds,
      };
      saveCustomLists([...customLists, newList]);
    },
    [customLists, saveCustomLists]
  );

  const updateCustomList = useCallback(
    (updatedList: MovieList) => {
      saveCustomLists(customLists.map((l) => (l.id === updatedList.id ? updatedList : l)));
    },
    [customLists, saveCustomLists]
  );

  const deleteCustomList = useCallback(
    (id: string) => {
      saveCustomLists(customLists.filter((l) => l.id !== id));
      if (selectedListId === id) {
        setSelectedListIdState(null);
      }
    },
    [customLists, selectedListId, saveCustomLists]
  );

  const addMovie = useCallback((movieData: Omit<MovieItem, "id">) => {
    const newId = `movie-${Date.now()}`;
    const newMovie: MovieItem = { id: newId, ...movieData };
    setAllMoviesState((prev) => {
      const updated = [...prev, newMovie];
      localStorage.setItem("quest_hub_guess_movies_v2", JSON.stringify(updated));
      return updated;
    });
  }, []);

  const updateMovie = useCallback((updatedMovie: MovieItem) => {
    setAllMoviesState((prev) => {
      const updated = prev.map((m) => (m.id === updatedMovie.id ? updatedMovie : m));
      localStorage.setItem("quest_hub_guess_movies_v2", JSON.stringify(updated));
      return updated;
    });
    setSessionMovies((prev) => prev.map((m) => (m.id === updatedMovie.id ? updatedMovie : m)));
  }, []);

  const removeMovie = useCallback((id: string) => {
    setAllMoviesState((prev) => {
      const updated = prev.filter((m) => m.id !== id);
      localStorage.setItem("quest_hub_guess_movies_v2", JSON.stringify(updated));
      return updated;
    });
    setSessionMovies((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const buildSessionMovies = useCallback(
    (
      pool: MovieItem[],
      listId: string | null,
      cat: MovieCategoryValue,
      rounds: number,
      randomize: boolean
    ) => {
      let filtered = [...pool];

      if (listId) {
        const activeList = customLists.find((l) => l.id === listId);
        if (activeList && activeList.movieIds.length > 0) {
          filtered = pool.filter((m) => activeList.movieIds.includes(m.id));
        }
      }

      if (cat !== MovieCategory.All) {
        filtered = filtered.filter((m) => m.type === cat);
      }

      if (filtered.length === 0) filtered = [...pool];

      if (randomize) {
        for (let i = filtered.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [filtered[i], filtered[j]] = [filtered[j], filtered[i]];
        }
      }

      return filtered.slice(0, Math.min(rounds, filtered.length));
    },
    [customLists]
  );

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

  const startMovieSession = useCallback(() => {
    const newSession = buildSessionMovies(allMovies, selectedListId, selectedCategory, totalRounds, randomizeOrder);
    const unlocked = unlockAllTeamsMap(teamsRef.current, true);
    teamsRef.current = unlocked;
    statusRef.current = GuessMovieStatus.Guessing;
    elapsedMsRef.current = 0;

    setSessionMovies(newSession);
    setCurrentMovieIndex(0);
    setCurrentStage(1);
    setStatus(GuessMovieStatus.Guessing);
    setActiveTeamId(null);
    setLastLockedOutTeamId(null);
    setElapsedTimeMs(0);
    setTeams(unlocked);

    syncHardwareForGuessingTeams(unlocked, boxesRef.current, teamManager, isMasterPausedRef.current).catch(
      console.error
    );
  }, [allMovies, selectedListId, selectedCategory, totalRounds, randomizeOrder, buildSessionMovies, unlockAllTeamsMap, teamManager]);

  const pickRandomMovie = useCallback(() => {
    if (sessionMovies.length <= 1) return;
    let nextIdx = Math.floor(Math.random() * sessionMovies.length);
    if (nextIdx === currentMovieIndex) {
      nextIdx = (currentMovieIndex + 1) % sessionMovies.length;
    }
    const unlocked = unlockAllTeamsMap(teamsRef.current, false);
    teamsRef.current = unlocked;
    statusRef.current = GuessMovieStatus.Guessing;
    elapsedMsRef.current = 0;

    setCurrentMovieIndex(nextIdx);
    setCurrentStage(1);
    setStatus(GuessMovieStatus.Guessing);
    setActiveTeamId(null);
    setLastLockedOutTeamId(null);
    setElapsedTimeMs(0);
    setTeams(unlocked);

    syncHardwareForGuessingTeams(unlocked, boxesRef.current, teamManager, isMasterPausedRef.current).catch(
      console.error
    );
  }, [sessionMovies.length, currentMovieIndex, unlockAllTeamsMap, teamManager]);

  const exportMoviesToJson = useCallback(async () => {
    const payload = {
      movies: allMovies,
      customLists,
    };
    const jsonString = JSON.stringify(payload, null, 2);
    const fileName = `quest_hub_movies_pack_${Date.now()}.json`;
    await exportJsonFile(fileName, jsonString);
  }, [allMovies, customLists]);

  const importMoviesFromJson = useCallback(
    (jsonString: string): boolean => {
      try {
        const parsed: unknown = JSON.parse(jsonString);
        const validated = validateImportedMoviesPayload(parsed);
        if (!validated) return false;

        saveAllMovies(validated.movies);
        if (validated.customLists) {
          saveCustomLists(validated.customLists);
        }
        setSessionMovies(validated.movies.slice(0, totalRounds));
        return true;
      } catch (e) {
        console.error("Failed to import movies JSON:", e);
        return false;
      }
    },
    [saveAllMovies, saveCustomLists, totalRounds]
  );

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

  // Stopwatch effect for active GUESSING state — stable interval (`FE-05`)
  useEffect(() => {
    if (status !== GuessMovieStatus.Guessing || isMasterPaused) return;

    const anchorTimestamp = Date.now() - elapsedMsRef.current;
    const interval = setInterval(() => {
      if (isMasterPausedRef.current) return;
      const nextElapsed = Date.now() - anchorTimestamp;
      elapsedMsRef.current = nextElapsed;
      setElapsedTimeMs(nextElapsed);
    }, 200);

    return () => clearInterval(interval);
  }, [status, isMasterPaused]);

  const getStagePoints = (stage: 1 | 2 | 3): number => {
    if (stage === 1) return 3;
    if (stage === 2) return 2;
    return 1;
  };

  const stagePoints = getStagePoints(currentStage);

  const handleTeamBuzz = useCallback(
    (teamId: string) => {
      if (isMasterPausedRef.current) return;
      const currentTeams = teamsRef.current;
      const team = currentTeams[teamId];

      if (!team || team.isLockedOut) return;
      if (statusRef.current !== GuessMovieStatus.Guessing) return;

      statusRef.current = GuessMovieStatus.Buzzed;
      soundEngine.playSfx(SoundEffectType.Buzzer);
      setActiveTeamId(teamId);
      setStatus(GuessMovieStatus.Buzzed);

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

  const startMovie = useCallback(() => {
    const unlocked = unlockAllTeamsMap(teamsRef.current, false);
    teamsRef.current = unlocked;
    statusRef.current = GuessMovieStatus.Guessing;
    elapsedMsRef.current = 0;

    setCurrentStage(1);
    setStatus(GuessMovieStatus.Guessing);
    setActiveTeamId(null);
    setLastLockedOutTeamId(null);
    setElapsedTimeMs(0);
    setTeams(unlocked);

    syncHardwareForGuessingTeams(unlocked, boxesRef.current, teamManager, isMasterPausedRef.current).catch(
      console.error
    );
  }, [unlockAllTeamsMap, teamManager]);

  const handleCorrect = useCallback(() => {
    if (status !== GuessMovieStatus.Buzzed || !activeTeamId) return;

    soundEngine.playSfx(SoundEffectType.Correct);
    const points = getStagePoints(currentStage);
    setTeams((prev) => {
      const target = prev[activeTeamId];
      if (!target) return prev;
      const next = {
        ...prev,
        [activeTeamId]: {
          ...target,
          score: target.score + points,
        },
      };
      teamsRef.current = next;
      return next;
    });

    if (teamManager) {
      teamManager.updateTeamScore(activeTeamId, points);
    }

    statusRef.current = GuessMovieStatus.MovieSuccess;
    setStatus(GuessMovieStatus.MovieSuccess);
    serialReceiver.lockAll().catch(console.error);
  }, [status, activeTeamId, currentStage, teamManager]);

  // Admin clicks Incorrect -> Preserve prior lockouts until all teams have missed (`FE-05`)
  const handleIncorrect = useCallback(() => {
    if (status !== GuessMovieStatus.Buzzed || !activeTeamId) return;

    soundEngine.playSfx(SoundEffectType.Incorrect);
    const failedTeamId = activeTeamId;

    const nextWithFailedLocked: Record<string, Team> = {};
    Object.keys(teamsRef.current).forEach((id) => {
      nextWithFailedLocked[id] = {
        ...teamsRef.current[id],
        isLockedOut: id === failedTeamId ? true : teamsRef.current[id].isLockedOut,
      };
    });

    const stillAvailableTeams = Object.values(nextWithFailedLocked).filter((t) => !t.isLockedOut);

    if (currentStage < 3) {
      const nextStageVal = (currentStage + 1) as 2 | 3;
      const nextTeamsState =
        stillAvailableTeams.length > 0
          ? nextWithFailedLocked
          : unlockAllTeamsMap(nextWithFailedLocked, false);

      teamsRef.current = nextTeamsState;
      statusRef.current = GuessMovieStatus.Guessing;

      setCurrentStage(nextStageVal);
      setLastLockedOutTeamId(failedTeamId);
      setActiveTeamId(null);
      setTeams(nextTeamsState);
      setStatus(GuessMovieStatus.Guessing);

      syncHardwareForGuessingTeams(nextTeamsState, boxesRef.current, teamManager, isMasterPausedRef.current).catch(
        console.error
      );
    } else if (stillAvailableTeams.length > 0) {
      // Stage 3 still has unlocked teams remaining — let remaining teams attempt Stage 3
      teamsRef.current = nextWithFailedLocked;
      statusRef.current = GuessMovieStatus.Guessing;

      setLastLockedOutTeamId(failedTeamId);
      setActiveTeamId(null);
      setTeams(nextWithFailedLocked);
      setStatus(GuessMovieStatus.Guessing);

      syncHardwareForGuessingTeams(nextWithFailedLocked, boxesRef.current, teamManager, isMasterPausedRef.current).catch(
        console.error
      );
    } else {
      teamsRef.current = nextWithFailedLocked;
      statusRef.current = GuessMovieStatus.MovieFailed;

      setLastLockedOutTeamId(failedTeamId);
      setActiveTeamId(null);
      setTeams(nextWithFailedLocked);
      setStatus(GuessMovieStatus.MovieFailed);

      syncHardwareResetQuiz(true, nextWithFailedLocked, boxesRef.current, teamManager, isMasterPausedRef.current).catch(
        console.error
      );
    }
  }, [status, activeTeamId, currentStage, unlockAllTeamsMap, teamManager]);

  const selectMovie = useCallback(
    (index: number) => {
      if (index >= 0 && index < sessionMovies.length) {
        setCurrentMovieIndex(index);
        startMovie();
      }
    },
    [sessionMovies.length, startMovie]
  );

  const nextMovie = useCallback(() => {
    if (currentMovieIndex < sessionMovies.length - 1) {
      setCurrentMovieIndex((prev) => prev + 1);
      startMovie();
    }
  }, [currentMovieIndex, sessionMovies.length, startMovie]);

  const prevMovie = useCallback(() => {
    if (currentMovieIndex > 0) {
      setCurrentMovieIndex((prev) => prev - 1);
      startMovie();
    }
  }, [currentMovieIndex, startMovie]);

  const nextStage = useCallback(() => {
    if (currentStage === 1) {
      setCurrentStage(2);
    } else if (currentStage === 2) {
      setCurrentStage(3);
    } else {
      statusRef.current = GuessMovieStatus.MovieFailed;
      setStatus(GuessMovieStatus.MovieFailed);
      serialReceiver.lockAll().catch(console.error);
    }
  }, [currentStage]);

  const resetMovie = useCallback(() => {
    startMovie();
  }, [startMovie]);

  const resetGame = useCallback(() => {
    const unlocked = unlockAllTeamsMap(teamsRef.current, true);
    teamsRef.current = unlocked;
    statusRef.current = GuessMovieStatus.Idle;
    elapsedMsRef.current = 0;

    setCurrentMovieIndex(0);
    setCurrentStage(1);
    setStatus(GuessMovieStatus.Idle);
    setActiveTeamId(null);
    setLastLockedOutTeamId(null);
    setElapsedTimeMs(0);
    setTeams(unlocked);

    syncHardwareResetQuiz(false, unlocked, boxesRef.current, teamManager, isMasterPausedRef.current).catch(
      console.error
    );
  }, [unlockAllTeamsMap, teamManager]);

  const safeMovieIndex = Math.min(currentMovieIndex, Math.max(0, sessionMovies.length - 1));
  const currentMovie = sessionMovies[safeMovieIndex] || DEFAULT_MOVIES[0];

  const gameState: GameState = useMemo(
    () => ({
      movies: sessionMovies,
      allMovies,
      customLists,
      selectedListId,
      currentMovieIndex: safeMovieIndex,
      currentStage,
      status,
      activeTeamId,
      teams,
      elapsedTimeMs,
      lastLockedOutTeamId,
      totalRounds,
      selectedCategory: selectedCategory as MovieCategory,
      randomizeOrder,
    }),
    [
      sessionMovies,
      allMovies,
      customLists,
      selectedListId,
      safeMovieIndex,
      currentStage,
      status,
      activeTeamId,
      teams,
      elapsedTimeMs,
      lastLockedOutTeamId,
      totalRounds,
      selectedCategory,
      randomizeOrder,
    ]
  );

  return {
    mode: OperatingMode.GuessMovie,
    gameState,
    currentMovie,
    stagePoints,
    startMovie,
    nextStage,
    handleCorrect,
    handleIncorrect,
    nextMovie,
    prevMovie,
    resetMovie,
    resetGame,
    pickRandomMovie,
    selectMovie,
    setMovies: saveAllMovies,
    addMovie,
    updateMovie,
    removeMovie,
    createCustomList,
    updateCustomList,
    deleteCustomList,
    setSelectedListId: setSelectedListIdState,
    setTotalRounds: setTotalRoundsState,
    setSelectedCategory: setSelectedCategoryState,
    setRandomizeOrder: setRandomizeOrderState,
    startMovieSession,
    exportMoviesToJson,
    importMoviesFromJson,
  };
}
