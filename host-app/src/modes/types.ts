import {
  OperatingMode,
  RoundStatus,
  BoxEventStatus,
  ButtonHardwareAction,
  RoundResult,
  SimonPhase,
  FastestFingerPhase,
  GuessMovieStatus,
  GuessMovieStage,
  GuessPictureStatus,
  GuessPictureStage,
  PictureRevealMode,
  ButtonAssignmentMode,
  GameFormat,
  AssignmentStrategy,
  ScoringMode,
  MovieCategory,
  ConnectionMode,
  LanguageCode,
  ExternalDisplayEvent
} from "../types/enums";
import {
  Team,
  TeamStats,
  TeamRosterTemplate,
  ActiveGameSession,
  BoxAssignmentState,
  StageLeaderboardEntry
} from "../types/team";

export {
  OperatingMode,
  RoundStatus,
  BoxEventStatus,
  ButtonHardwareAction,
  RoundResult,
  SimonPhase,
  FastestFingerPhase,
  GuessMovieStatus,
  GuessMovieStage,
  GuessPictureStatus,
  GuessPictureStage,
  PictureRevealMode,
  ButtonAssignmentMode,
  GameFormat,
  AssignmentStrategy,
  ScoringMode,
  MovieCategory,
  ConnectionMode,
  LanguageCode,
  ExternalDisplayEvent
};
export type {
  Team,
  TeamStats,
  TeamRosterTemplate,
  ActiveGameSession,
  BoxAssignmentState,
  StageLeaderboardEntry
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
  activeSetId: string | MovieCategory.All | "all";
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

export interface GuessPictureSyncItem {
  id: string;
  imageUrl: string;
  title?: string;
  zoomPoint?: { x: number; y: number };
}

export interface GuessPictureSyncState {
  status: GuessPictureStatus;
  currentPicture: GuessPictureSyncItem | null;
  currentItemIndex: number;
  totalCount: number;
  currentStage: 1 | 2 | 3;
  revealMode: PictureRevealMode;
  effectiveRevealMode?: PictureRevealMode.Zoom | PictureRevealMode.Blur;
  activeCategoryTitle?: string | null;
  primaryCategoryTitle?: string | null;
  secondaryCategoryTitle?: string | null;
  isDualCategory?: boolean;
  activeTeamId: string | null;
  teams: Record<string, Team>;
  stageStartedAt: number | null;
  pausedElapsedMs: number;
  lastLockedOutTeamId?: string | null;
}

export type RoundResultType = RoundResult | null;

export type MovieCategoryValue = MovieCategory | `${MovieCategory}`;

export interface MovieItem {
  id: string;
  title: string;          // fallback title
  title_en: string;       // English title
  title_ru: string;       // Russian title
  category: string;       // e.g., "Romance / Drama"
  category_ru?: string;    // Russian category
  type: MovieCategoryValue; // 'movie' | 'series' | 'cartoon'
  year: number;
  emojis: string[];       // Minimum 5 emojis per movie entry
  description_en?: string;// English synopsis/description
  description_ru?: string;// Russian synopsis/description
}

export function getBilingualText(
  enText: string | undefined,
  ruText: string | undefined,
  lang: `${LanguageCode}` = LanguageCode.Ru
): string {
  if (lang === LanguageCode.Ru) {
    return ruText || enText || "";
  }
  return enText || ruText || "";
}

export interface MovieList {
  id: string;
  name: string;
  name_ru?: string;
  description?: string;
  movieIds: string[]; // List of movie IDs in this playlist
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
  hasCustomName?: boolean;
  color: string;
  isLocked: boolean;
  lastEvent: BoxEventStatus | string;
  lastEventTime: string;
  isOffline?: boolean;
  isExcluded?: boolean;
  lastSeen?: number;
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
  excludedBoxIds?: number[];
  guessMovieState?: GameState;
  guessPictureState?: GuessPictureSyncState;
  colorMatchCurrentRound?: number;
  colorMatchRoundsLimit?: number;
  colorMatchScore?: number;
  colorMatchMisses?: number;
  colorMatchAutoDelay?: number;
  projectorTitle?: string;
  projectorBgImage?: string | null;
  // Team Rosters & Session State Sync
  sessionTeams?: Team[];
  activeTeamTurnId?: string | null;
  boxAssignments?: Record<number, string>;
  gameFormat?: GameFormat;
  assignmentMode?: ButtonAssignmentMode;
  stageLeaderboard?: StageLeaderboardEntry[];
  // UX & Automation Controls Sync
  isMasterPaused?: boolean;
  scoringMode?: ScoringMode;
  autoAdvanceTurns?: boolean;
}

