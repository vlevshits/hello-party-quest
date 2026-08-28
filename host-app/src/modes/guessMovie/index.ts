import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  OperatingMode,
  GuessMovieStatus,
  GuessMovieStage,
  MovieItem,
  MovieCategory,
  MovieList,
  Team,
  GameState,
  ButtonBox
} from "../types";
import { SoundEffectType } from "../../types/enums";
import { DEFAULT_MOVIES, DEFAULT_MOVIE_LISTS } from "../../data/defaultMovies";
import { serialReceiver } from "../../services/serialReceiver";
import { soundEngine } from "../../services/soundEngine";
import { TeamManagerHook } from "../../hooks/useTeamManager";

export interface GuessMovieModeOptions {
  boxes?: ButtonBox[];
  teamManager?: TeamManagerHook;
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
  setSelectedCategory: (cat: MovieCategory) => void;
  setRandomizeOrder: (random: boolean) => void;
  startMovieSession: () => void;
  exportMoviesToJson: () => void;
  importMoviesFromJson: (jsonString: string) => boolean;
}

export function useGuessMovieMode({ boxes = [], teamManager }: GuessMovieModeOptions = {}): GuessMovieModeState {
  // Full raw movie collection
  const [allMovies, setAllMoviesState] = useState<MovieItem[]>(() => {
    const saved = localStorage.getItem("quest_hub_guess_movies_v2");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {
        console.error("Failed to parse saved guess movies:", e);
      }
    }
    return DEFAULT_MOVIES;
  });

  // Custom playlists / lists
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

  // Game session configuration state
  const [totalRounds, setTotalRoundsState] = useState<number>(10);
  const [selectedCategory, setSelectedCategoryState] = useState<MovieCategory>('all');
  const [randomizeOrder, setRandomizeOrderState] = useState<boolean>(true);

  // Filtered session movies
  const [sessionMovies, setSessionMovies] = useState<MovieItem[]>(() => DEFAULT_MOVIES.slice(0, 10));

  const [currentMovieIndex, setCurrentMovieIndex] = useState<number>(0);
  const [currentStage, setCurrentStage] = useState<1 | 2 | 3>(GuessMovieStage.Stage1 as 1);
  const [status, setStatus] = useState<GuessMovieStatus>(GuessMovieStatus.Idle);
  const [activeTeamId, setActiveTeamId] = useState<string | null>(null);
  const [lastLockedOutTeamId, setLastLockedOutTeamId] = useState<string | null>(null);
  const [elapsedTimeMs, setElapsedTimeMs] = useState<number>(0);

  // Teams mapping state based on boxes & default keyboard keys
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

  // Persist full movie library
  const saveAllMovies = useCallback((newMovies: MovieItem[]) => {
    setAllMoviesState(newMovies);
    localStorage.setItem("quest_hub_guess_movies_v2", JSON.stringify(newMovies));
  }, []);

  const saveCustomLists = useCallback((newLists: MovieList[]) => {
    setCustomListsState(newLists);
    localStorage.setItem("quest_hub_movie_lists_v1", JSON.stringify(newLists));
  }, []);

  const createCustomList = useCallback((name: string, movieIds: string[], name_ru?: string) => {
    const newList: MovieList = {
      id: `list-${Date.now()}`,
      name: name.trim(),
      name_ru: name_ru?.trim() || name.trim(),
      movieIds
    };
    saveCustomLists([...customLists, newList]);
  }, [customLists, saveCustomLists]);

  const updateCustomList = useCallback((updatedList: MovieList) => {
    saveCustomLists(customLists.map((l) => (l.id === updatedList.id ? updatedList : l)));
  }, [customLists, saveCustomLists]);

  const deleteCustomList = useCallback((id: string) => {
    saveCustomLists(customLists.filter((l) => l.id !== id));
    if (selectedListId === id) {
      setSelectedListIdState(null);
    }
  }, [customLists, selectedListId, saveCustomLists]);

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
    setSessionMovies((prev) =>
      prev.map((m) => (m.id === updatedMovie.id ? updatedMovie : m))
    );
  }, []);

  const removeMovie = useCallback((id: string) => {
    setAllMoviesState((prev) => {
      const updated = prev.filter((m) => m.id !== id);
      localStorage.setItem("quest_hub_guess_movies_v2", JSON.stringify(updated));
      return updated;
    });
    setSessionMovies((prev) => prev.filter((m) => m.id !== id));
  }, []);

  // Helper to build a session movie list from full pool according to config
  const buildSessionMovies = useCallback((
    pool: MovieItem[],
    listId: string | null,
    cat: MovieCategory,
    rounds: number,
    randomize: boolean
  ) => {
    let filtered = [...pool];

    // If a custom list is selected, filter by the list's movie IDs
    if (listId) {
      const activeList = customLists.find((l) => l.id === listId);
      if (activeList && activeList.movieIds.length > 0) {
        filtered = pool.filter((m) => activeList.movieIds.includes(m.id));
      }
    }

    // Apply category filter if not 'all'
    if (cat !== 'all') {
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
  }, [customLists]);

  // Start new game session with selected options
  const startMovieSession = useCallback(() => {
    const newSession = buildSessionMovies(allMovies, selectedListId, selectedCategory, totalRounds, true);
    setSessionMovies(newSession);
    setCurrentMovieIndex(0);
    setCurrentStage(1);
    setStatus(GuessMovieStatus.Guessing);
    setActiveTeamId(null);
    setLastLockedOutTeamId(null);
    setElapsedTimeMs(0);

    setTeams((prev) => {
      const next: Record<string, Team> = {};
      Object.keys(prev).forEach((id) => {
        next[id] = { ...prev[id], score: 0, isLockedOut: false };
      });
      return next;
    });
  }, [allMovies, selectedListId, selectedCategory, totalRounds, buildSessionMovies]);

  // Pick random movie during gameplay
  const pickRandomMovie = useCallback(() => {
    if (sessionMovies.length <= 1) return;
    let nextIdx = Math.floor(Math.random() * sessionMovies.length);
    if (nextIdx === currentMovieIndex) {
      nextIdx = (currentMovieIndex + 1) % sessionMovies.length;
    }
    setCurrentMovieIndex(nextIdx);
    setCurrentStage(1);
    setStatus(GuessMovieStatus.Guessing);
    setActiveTeamId(null);
    setLastLockedOutTeamId(null);
    setElapsedTimeMs(0);
    setTeams((prev) => {
      const next: Record<string, Team> = {};
      Object.keys(prev).forEach((id) => {
        next[id] = { ...prev[id], isLockedOut: false };
      });
      return next;
    });
  }, [sessionMovies.length, currentMovieIndex]);

  // JSON Export & Import (Includes movies + custom lists)
  const exportMoviesToJson = useCallback(async () => {
    const payload = {
      movies: allMovies,
      customLists: customLists
    };
    const jsonString = JSON.stringify(payload, null, 2);
    const fileName = `quest_hub_movies_pack_${Date.now()}.json`;

    // 1. Try Tauri native save file dialog (macOS Cocoa NSSavePanel / Windows SaveAs)
    if (typeof window !== "undefined" && (window as any).__TAURI_INTERNALS__) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("save_json_file", { defaultName: fileName, content: jsonString });
        return;
      } catch (e) {
        console.warn("Tauri save_json_file failed, trying web fallback:", e);
      }
    }

    // 2. Try modern File System Access API (Chromium prompt)
    if (typeof window !== "undefined" && "showSaveFilePicker" in window) {
      try {
        const handle = await (window as any).showSaveFilePicker({
          suggestedName: fileName,
          types: [
            {
              description: "JSON File",
              accept: { "application/json": [".json"] }
            }
          ]
        });
        const writable = await handle.createWritable();
        await writable.write(jsonString);
        await writable.close();
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") return; // User cancelled prompt
        console.warn("SaveFilePicker failed or cancelled, falling back to Blob download:", err);
      }
    }

    // 3. Fallback: Blob URL download
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const downloadAnchor = document.createElement("a");
    downloadAnchor.href = url;
    downloadAnchor.download = fileName;
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    document.body.removeChild(downloadAnchor);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [allMovies, customLists]);

  const importMoviesFromJson = useCallback((jsonString: string): boolean => {
    try {
      const parsed = JSON.parse(jsonString);
      if (Array.isArray(parsed) && parsed.length > 0) {
        saveAllMovies(parsed);
        setSessionMovies(parsed.slice(0, totalRounds));
        return true;
      } else if (parsed && typeof parsed === "object") {
        if (Array.isArray(parsed.movies)) {
          saveAllMovies(parsed.movies);
          if (Array.isArray(parsed.customLists)) {
            saveCustomLists(parsed.customLists);
          }
          setSessionMovies(parsed.movies.slice(0, totalRounds));
          return true;
        }
      }
    } catch (e) {
      console.error("Failed to import movies JSON:", e);
    }
    return false;
  }, [saveAllMovies, saveCustomLists, totalRounds]);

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

  // Stopwatch effect for active GUESSING state
  useEffect(() => {
    if (status === GuessMovieStatus.Guessing) {
      const startTime = Date.now() - elapsedTimeMs;
      startTimeRef.current = startTime;
      const interval = setInterval(() => {
        setElapsedTimeMs(Date.now() - startTime);
      }, 50);
      return () => clearInterval(interval);
    }
  }, [status, elapsedTimeMs]);

  // Calculate points per stage (Stage 1 = 3, Stage 2 = 2, Stage 3 = 1)
  const getStagePoints = (stage: 1 | 2 | 3): number => {
    if (stage === 1) return 3;
    if (stage === 2) return 2;
    return 1;
  };

  const stagePoints = getStagePoints(currentStage);

  // Trigger team buzz
  const handleTeamBuzz = useCallback((teamId: string) => {
    const currentTeams = teamsRef.current;
    const team = currentTeams[teamId];

    if (!team || team.isLockedOut) return;
    if (statusRef.current !== GuessMovieStatus.Guessing) return;

    soundEngine.playSfx(SoundEffectType.Buzzer);
    setActiveTeamId(teamId);
    setStatus(GuessMovieStatus.Buzzed);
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
              // fallback if not explicitly assigned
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

  // Listen to keyboard shortcuts (keyboard emulation)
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

  // Start / restart current movie guessing stage
  const startMovie = useCallback(() => {
    setCurrentStage(1);
    setStatus(GuessMovieStatus.Guessing);
    setActiveTeamId(null);
    setLastLockedOutTeamId(null);
    setElapsedTimeMs(0);

    setTeams((prev) => {
      const next: Record<string, Team> = {};
      Object.keys(prev).forEach((id) => {
        next[id] = { ...prev[id], isLockedOut: false };
      });
      return next;
    });
  }, []);

  // Admin clicks Correct
  const handleCorrect = useCallback(() => {
    if (status !== GuessMovieStatus.Buzzed || !activeTeamId) return;

    soundEngine.playSfx(SoundEffectType.Correct);
    const points = getStagePoints(currentStage);
    setTeams((prev) => ({
      ...prev,
      [activeTeamId]: {
        ...prev[activeTeamId],
        score: prev[activeTeamId].score + points
      }
    }));

    if (teamManager) {
      teamManager.updateTeamScore(activeTeamId, points);
    }

    setStatus(GuessMovieStatus.MovieSuccess);
  }, [status, activeTeamId, currentStage, teamManager]);

  // Admin clicks Incorrect -> Auto advance stage & toggle lockout
  const handleIncorrect = useCallback(() => {
    if (status !== GuessMovieStatus.Buzzed || !activeTeamId) return;

    soundEngine.playSfx(SoundEffectType.Incorrect);
    const failedTeamId = activeTeamId;

    if (currentStage < 3) {
      const nextStage = (currentStage + 1) as 2 | 3;
      setCurrentStage(nextStage);
      setLastLockedOutTeamId(failedTeamId);
      setActiveTeamId(null);

      setTeams((prev) => {
        const next: Record<string, Team> = {};
        Object.keys(prev).forEach((id) => {
          if (id === failedTeamId) {
            next[id] = { ...prev[id], isLockedOut: true };
          } else {
            next[id] = { ...prev[id], isLockedOut: false };
          }
        });
        return next;
      });

      setStatus(GuessMovieStatus.Guessing);
    } else {
      setActiveTeamId(null);
      setStatus(GuessMovieStatus.MovieFailed);
    }
  }, [status, activeTeamId, currentStage]);

  // Movie navigation
  const selectMovie = useCallback((index: number) => {
    if (index >= 0 && index < sessionMovies.length) {
      setCurrentMovieIndex(index);
      startMovie();
    }
  }, [sessionMovies.length, startMovie]);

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
      setStatus(GuessMovieStatus.MovieFailed);
    }
  }, [currentStage]);

  const resetMovie = useCallback(() => {
    startMovie();
  }, [startMovie]);

  const resetGame = useCallback(() => {
    setCurrentMovieIndex(0);
    setCurrentStage(1);
    setStatus(GuessMovieStatus.Idle);
    setActiveTeamId(null);
    setLastLockedOutTeamId(null);
    setElapsedTimeMs(0);

    setTeams((prev) => {
      const next: Record<string, Team> = {};
      Object.keys(prev).forEach((id) => {
        next[id] = { ...prev[id], score: 0, isLockedOut: false };
      });
      return next;
    });
  }, []);

  const safeMovieIndex = Math.min(currentMovieIndex, Math.max(0, sessionMovies.length - 1));
  const currentMovie = sessionMovies[safeMovieIndex] || DEFAULT_MOVIES[0];

  const gameState: GameState = useMemo(() => ({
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
    selectedCategory,
    randomizeOrder
  }), [
    sessionMovies, allMovies, customLists, selectedListId, safeMovieIndex, currentStage,
    status, activeTeamId, teams, elapsedTimeMs, lastLockedOutTeamId,
    totalRounds, selectedCategory, randomizeOrder
  ]);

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
    importMoviesFromJson
  };
}
