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
  ExternalDisplayEvent,
  QuizInputMode,
  QuizScoringMode,
  QuizSlideType,
  QuizStatus,
  QuizMediaKind,
  QuizMediaSource,
  QuizMediaTrack,
  QuizSlideLayout,
  QuizFontFamily,
  QuizFontCategory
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
  ExternalDisplayEvent,
  QuizInputMode,
  QuizScoringMode,
  QuizSlideType,
  QuizStatus,
  QuizMediaKind,
  QuizMediaSource,
  QuizMediaTrack,
  QuizSlideLayout,
  QuizFontFamily,
  QuizFontCategory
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

export interface CommonGameStateSync {
  roundStatus?: RoundStatus;
  winnerId?: number | null;
  timers?: Record<number, number>;
  boxColors?: Record<number, string>;
  roundResult?: RoundResultType;
}

export interface PressAllSyncState {
  excludedBoxIds?: number[];
}

export interface SimonSyncState {
  sequence?: number[];
  currentStep?: number;
  phase?: SimonPhase | `${SimonPhase}`;
  round?: number;
}

export interface HotPotatoSyncState {
  hotBoxId?: number | null;
}

export interface FastestFingerSyncState {
  phase?: FastestFingerPhase | `${FastestFingerPhase}`;
  disqualified?: number[];
  reactionMs?: number | null;
  currentRound?: number;
  roundsLimit?: number;
  scores?: Record<number, number>;
  bestReactions?: Record<number, number>;
}

export interface WhackMoleSyncState {
  moleBoxId?: number | null;
  score?: number;
  misses?: number;
  scoreLimit?: number;
  timeLimit?: number;
  timeRemaining?: number;
}

export interface EliminationSyncState {
  pressTimestamps?: Record<number, number>;
  eliminatedIds?: number[];
  round?: number;
  winnerId?: number | null;
  phase?: FastestFingerPhase | `${FastestFingerPhase}`;
  excludedBoxIds?: number[];
}

export interface ColorMatchSyncState {
  targetBoxId?: number | null;
  currentRound?: number;
  roundsLimit?: number;
  score?: number;
  misses?: number;
  autoDelay?: number;
}

export interface QuizMediaAsset {
  id: string;
  kind: QuizMediaKind;
  source: QuizMediaSource;
  url: string;
  mimeType: string;
  fileName: string;
  byteSize: number;
  durationSec?: number;
}

export interface QuizOption {
  id: string;
  label?: string;
  image?: QuizMediaAsset;
  isCorrect: boolean;
}

export interface QuizInfoSlide {
  id: string;
  type: QuizSlideType.Info;
  title: string;
  body?: string;
  media?: QuizMediaAsset;
  background?: QuizMediaAsset;
  layout?: QuizSlideLayout;
  font?: QuizFontFamily;
}

export interface QuizQuestionSlide {
  id: string;
  type: QuizSlideType.Question;
  prompt: string;
  media?: QuizMediaAsset;
  background?: QuizMediaAsset;
  layout?: QuizSlideLayout;
  font?: QuizFontFamily;
  options?: QuizOption[];
  acceptedAnswer?: string;
  explanation?: string;
  revealMedia?: QuizMediaAsset;
  points?: number;
  penaltyPoints?: number;
  timerSeconds?: number;
  allowSingleCorrectWin?: boolean;
}

export type InfoSlide = QuizInfoSlide;
export type QuestionSlide = QuizQuestionSlide;
export type QuizSlide = QuizInfoSlide | QuizQuestionSlide;

export interface QuizProgram {
  id: string;
  title: string;
  description?: string;
  defaultBackground?: QuizMediaAsset;
  defaultLayout?: QuizSlideLayout;
  defaultFont?: QuizFontFamily;
  inputMode: QuizInputMode;
  scoringMode: QuizScoringMode;
  pointsEnabled: boolean;
  timerEnabled: boolean;
  defaultPoints: number;
  defaultPenalty: number;
  defaultTimerSeconds: number;
  hideOptionsUntilInputOpen: boolean;
  autoRevealOnCorrect: boolean;
  autoOpenInput: boolean;
  slides: QuizSlide[];
  createdAt: number;
  updatedAt: number;
  isBuiltIn?: boolean;
}

export interface QuizPlaybackSync {
  track: QuizMediaTrack;
  assetId: string | null;
  isPlaying: boolean;
  positionSec: number;
  anchorEpochMs: number;
  playbackRate: number;
  commandSeq: number;
}

export interface QuizLeaderboardEntry {
  id: string;
  name: string;
  color: string;
  score: number;
  rank: number;
}

export interface QuizSyncState {
  programId: string | null;
  programTitle: string;
  inputMode: QuizInputMode;
  scoringMode: QuizScoringMode;
  pointsEnabled: boolean;
  timerEnabled: boolean;
  sharedScore: number;
  status: QuizStatus;
  slideIndex: number;
  totalSlides: number;
  currentSlide: QuizSlide | null;
  backgroundAsset?: QuizMediaAsset | null;
  slideLayout?: QuizSlideLayout;
  slideFont?: QuizFontFamily;
  optionsVisible: boolean;
  mappedOptionBoxes: Record<string, number>;
  optionColors: Record<string, string>;
  selectedOptionIds: string[];
  buzzedTeamId: string | null;
  lockedOutIds: string[];
  timerDurationMs: number;
  timerRemainingMs: number;
  timerAnchorAt: number | null;
  playback: QuizPlaybackSync | null;
  showLeaderboard: boolean;
  isLastSlideCorrect: boolean | null;
  podiumEntries: QuizLeaderboardEntry[];
}

export interface GameStateSync {
  v?: 2;
  common?: CommonGameStateSync;
  pressAll?: PressAllSyncState;
  simon?: SimonSyncState;
  hotPotato?: HotPotatoSyncState;
  fastestFinger?: FastestFingerSyncState;
  whackMole?: WhackMoleSyncState;
  elimination?: EliminationSyncState;
  colorMatch?: ColorMatchSyncState;
  guessMovie?: GameState;
  guessPicture?: GuessPictureSyncState;
  quiz?: QuizSyncState;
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

export interface ProjectorSnapshot {
  mode: OperatingMode;
  boxes: ButtonBox[];
  isConnected: boolean;
  isConnecting: boolean;
  gameState: GameStateSync;
}

