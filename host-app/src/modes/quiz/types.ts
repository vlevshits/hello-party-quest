import type { QuizBundleManifestPayload } from "@/lib/jsonValidators";
import type { TeamManagerHook } from "@/hooks/useTeamManager";
import type {
  ButtonBox,
  InfoSlide,
  QuestionSlide,
  QuizInfoSlide,
  QuizInputMode,
  QuizLeaderboardEntry,
  QuizMediaAsset,
  QuizMediaKind,
  QuizMediaSource,
  QuizMediaTrack,
  QuizOption,
  QuizPlaybackSync,
  QuizProgram,
  QuizQuestionSlide,
  QuizScoringMode,
  QuizSlide,
  QuizSlideLayout,
  QuizFontFamily,
  QuizFontCategory,
  QuizSlideType,
  QuizStatus,
  QuizSyncState,
  OperatingMode,
} from "../types";

export type {
  QuizBundleManifestPayload,
  QuizInfoSlide,
  QuizInputMode,
  QuizLeaderboardEntry,
  QuizMediaAsset,
  QuizMediaKind,
  QuizMediaSource,
  QuizMediaTrack,
  QuizOption,
  QuizPlaybackSync,
  QuizProgram,
  QuizQuestionSlide,
  QuizScoringMode,
  QuizSlide,
  QuizSlideLayout,
  QuizFontFamily,
  QuizFontCategory,
  QuizSlideType,
  QuizStatus,
  QuizSyncState,
  InfoSlide,
  QuestionSlide,
};

export interface QuizProgramConfigSummary {
  inputMode: QuizInputMode;
  scoringMode: QuizScoringMode;
  pointsEnabled: boolean;
}

export interface UseQuizModeOptions {
  boxes?: ButtonBox[];
  teamManager?: Pick<
    TeamManagerHook,
    "sessionTeams" | "boxAssignments" | "gameFormat" | "activeTeamTurnId" | "updateTeamScore"
  >;
  selectedPaletteId?: string;
  isMasterPaused?: boolean;
  onActiveInputModeChange?: (inputMode: QuizInputMode) => void;
  onActiveProgramConfigChange?: (config: QuizProgramConfigSummary) => void;
  onReapplyStandbyColors?: () => Promise<void>;
}

export interface UseQuizModeState {
  mode: OperatingMode.Quiz;
  programs: QuizProgram[];
  activeProgram: QuizProgram | null;
  activeProgramId: string | null;
  isProgramsLoaded: boolean;
  status: QuizStatus;
  slideIndex: number;
  totalSlides: number;
  currentSlide: QuizSlide | null;
  optionsVisible: boolean;
  mappedOptionBoxes: Record<string, number>;
  boxIdToOptionId: Record<number, string>;
  optionColors: Record<string, string>;
  isInsufficientBoxes: boolean;
  selectedOptionIds: string[];
  buzzedTeamId: string | null;
  lockedOutIds: string[];
  timerDurationMs: number;
  timerRemainingMs: number;
  timerAnchorAt: number | null;
  displayRemainingMs: number;
  isTimerRunning: boolean;
  playback: QuizPlaybackSync | null;
  showLeaderboard: boolean;
  isLastSlideCorrect: boolean | null;
  scoringMode: QuizScoringMode;
  pointsEnabled: boolean;
  timerEnabled: boolean;
  sharedScore: number;
  podiumEntries: QuizLeaderboardEntry[];
  syncState: QuizSyncState;
  isRoundActive: boolean;

  // Deck & program management
  selectProgram: (programId: string) => void;
  createProgram: (inputMode?: QuizInputMode) => Promise<QuizProgram>;
  saveProgram: (program: QuizProgram) => Promise<void>;
  duplicateProgram: (programId: string) => Promise<QuizProgram | null>;
  deleteProgram: (programId: string) => Promise<void>;
  importProgram: (program: QuizProgram) => Promise<void>;
  resetBuiltInDemos: () => Promise<QuizProgram[]>;

  // Stage progression & adjudication
  startQuiz: () => void;
  showQuestion: () => void;
  openInput: () => void;
  reopenInput: () => void;
  revealAnswer: () => void;
  lockAndReveal: () => void;
  nextSlide: () => void;
  prevSlide: () => void;
  goToSlide: (index: number) => void;
  resetQuiz: () => void;
  handleCorrect: () => void;
  handleIncorrect: () => void;
  handleBuzz: (responderId: string, sourceBoxId?: number) => boolean;
  handleOptionPick: (optionId: string) => void;

  // Timer overrides
  pauseTimer: () => void;
  resumeTimer: () => void;
  resetTimer: () => void;
  addTimerSeconds: (seconds: number) => void;

  // Media playback sync
  playMedia: (positionSec?: number) => void;
  pauseMedia: (positionSec?: number) => void;
  seekMedia: (positionSec: number) => void;
  replayMedia: () => void;
  switchMediaTrack: (track: QuizMediaTrack) => void;

  // Leaderboard & manual score overrides
  toggleLeaderboard: () => void;
  adjustScore: (targetId: string | null, delta: number) => void;
}
