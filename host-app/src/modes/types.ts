import {
  OperatingMode,
  RoundStatus,
  BoxEventStatus,
  RoundResult,
  SimonPhase,
  FastestFingerPhase,
  GuessMovieStatus,
  GuessMovieStage,
  GuessPictureStatus,
  GuessPictureStage,
  PictureRevealMode
} from "../types/enums";

export {
  OperatingMode,
  RoundStatus,
  BoxEventStatus,
  RoundResult,
  SimonPhase,
  FastestFingerPhase,
  GuessMovieStatus,
  GuessMovieStage,
  GuessPictureStatus,
  GuessPictureStage,
  PictureRevealMode
};

export interface PictureItem {
  id: string;
  imageUrl: string;
  setId: string;
  title?: string;
  zoomPoint?: { x: number; y: number };
}

export interface PictureSet {
  id: string;
  name: string;
  items: PictureItem[];
}

export interface GuessPictureGameState {
  sets: PictureSet[];
  primarySetId: string;
  secondarySetId: string;
  activeSetId: string | 'all';
  activeItems: PictureItem[];
  currentItemIndex: number;
  currentStage: 1 | 2 | 3;
  revealMode: PictureRevealMode;
  effectiveRevealMode?: PictureRevealMode.Zoom | PictureRevealMode.Blur;
  status: GuessPictureStatus;
  activeTeamId: string | null;
  teams: Record<string, Team>;
  elapsedTimeMs: number;
  lastLockedOutTeamId?: string | null;
  totalRounds: number;
  randomizeOrder: boolean;
}

export type RoundResultType = RoundResult | null;

export type MovieCategory = 'all' | 'movie' | 'series' | 'cartoon';

export interface MovieItem {
  id: string;
  title: string;          // fallback title
  title_en: string;       // English title
  title_ru: string;       // Russian title
  category: string;       // e.g., "Romance / Drama"
  category_ru?: string;    // Russian category
  type: MovieCategory;    // 'movie' | 'series' | 'cartoon'
  year: number;
  emojis: string[];       // Minimum 5 emojis per movie entry
  description_en?: string;// English synopsis/description
  description_ru?: string;// Russian synopsis/description
}

export interface MovieList {
  id: string;
  name: string;
  name_ru?: string;
  description?: string;
  movieIds: string[]; // List of movie IDs in this playlist
}

export interface Team {
  id: string;
  name: string;
  buttonKey: string; // e.g., 'KeyA', 'KeyL' or boxId
  score: number;
  isLockedOut: boolean;
}

export interface GameState {
  movies: MovieItem[];
  allMovies: MovieItem[];
  customLists: MovieList[];
  selectedListId: string | null;
  currentMovieIndex: number;
  currentStage: 1 | 2 | 3;
  status: GuessMovieStatus;
  activeTeamId: string | null;
  teams: Record<string, Team>;
  elapsedTimeMs: number;
  lastLockedOutTeamId?: string | null;
  totalRounds: number;
  selectedCategory: MovieCategory;
  randomizeOrder: boolean;
}

export interface ButtonBox {
  id: number;
  name: string;
  color: string;
  isLocked: boolean;
  lastEvent: BoxEventStatus | string;
  lastEventTime: string;
}

export interface GameStateSync {
  roundStatus?: RoundStatus;
  winnerId?: number | null;
  timers?: Record<number, number>;
  targetBoxId?: number | null;
  boxColors?: Record<number, string>;
  roundResult?: RoundResultType;
  simonSequence?: number[];
  simonCurrentStep?: number;
  simonPhase?: SimonPhase;
  simonRound?: number;
  hotBoxId?: number | null;
  ffPhase?: FastestFingerPhase;
  ffDisqualified?: number[];
  ffReactionMs?: number | null;
  ffCurrentRound?: number;
  ffRoundsLimit?: number;
  ffScores?: Record<number, number>;
  ffBestReactions?: Record<number, number>;
  moleBoxId?: number | null;
  moleScore?: number;
  moleMisses?: number;
  moleScoreLimit?: number;
  moleTimeLimit?: number;
  moleTimeRemaining?: number;
  elimPressTimestamps?: Record<number, number>;
  elimEliminatedIds?: number[];
  elimRound?: number;
  elimWinnerId?: number | null;
  guessMovieState?: GameState;
  guessPictureState?: GuessPictureGameState;
  colorMatchCurrentRound?: number;
  colorMatchRoundsLimit?: number;
  colorMatchScore?: number;
  colorMatchMisses?: number;
  colorMatchAutoDelay?: number;
  projectorTitle?: string;
  projectorBgImage?: string | null;
}
