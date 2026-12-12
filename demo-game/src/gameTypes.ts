export type RoundTwist = "dont_blink" | "golden_snack" | "balloon";
export type GameModeChoice = RoundTwist;

export const ROUNDS_PER_GAME = 5;
export const DONUTS_PER_TURN = 5;
export const DONUT_TARGET_WINDOW_MS = 3000;
export const DONUT_COUNTDOWN_TICKS = [255, 204, 153, 102, 51, 0] as const;
export const DONUT_COUNTDOWN_STEP_MS = 200;
export const BALLOON_TIMEOUT_MS = 10000;

export interface TeamPersona {
  id: number;
  name: string;
  emoji: string;
  hex: string;
  softBg: string;
}

export const TEAM_PRESETS: TeamPersona[] = [
  { id: 1, name: "Красные", emoji: "🔴", hex: "#F43F5E", softBg: "#FFE4E6" },
  { id: 2, name: "Синие", emoji: "🔵", hex: "#38BDF8", softBg: "#E0F2FE" },
  { id: 3, name: "Зелёные", emoji: "🟢", hex: "#22C55E", softBg: "#DCFCE7" },
  { id: 4, name: "Фиолетовые", emoji: "🟣", hex: "#A855F7", softBg: "#F3E8FF" },
];

export interface TeamScoreEntry {
  teamId: number;
  caught: number;
  reactionSamplesMs: number[];
}

export type GamePhase =
  | "lobby"
  | "team_ready"
  | "ready_wait"
  | "countdown"
  | "go_active"
  | "round_result"
  | "match_over";

export interface PlayerRoundBanner {
  text: string;
  tone: "win" | "bonk" | "info" | "warn";
  expiresAt: number;
  shake?: boolean;
}

export interface GameViewState {
  modeChoice: GameModeChoice;
  phase: GamePhase;
  twist: RoundTwist;
  roundIndex: number;
  totalRounds: number;
  donutTeamCount: number;
  activeTeamIndex: number;
  donutStep: number;
  teamScores: TeamScoreEntry[];
  paused: boolean;
  controlRevoked: boolean;
  scores: Record<number, number>;
  falseStarted: number[];
  inflatingSinceMs: Record<number, number>;
  targetBoxId: number | null;
  winnerBoxId: number | null;
  winnerReactionMs: number | null;
  calloutText: string;
  calloutSub: string;
  countdownRatio: number;
  playerBanners: Record<number, PlayerRoundBanner>;
  statusError: string | null;
}

export function createInitialGameState(
  modeChoice: GameModeChoice = "dont_blink",
  donutTeamCount = 2,
): GameViewState {
  const isDonut = modeChoice === "golden_snack";
  return {
    modeChoice,
    phase: "lobby",
    twist: modeChoice,
    roundIndex: 0,
    totalRounds: isDonut ? donutTeamCount : ROUNDS_PER_GAME,
    donutTeamCount,
    activeTeamIndex: 0,
    donutStep: 0,
    teamScores: [],
    paused: false,
    controlRevoked: false,
    scores: {},
    falseStarted: [],
    inflatingSinceMs: {},
    targetBoxId: null,
    winnerBoxId: null,
    winnerReactionMs: null,
    calloutText: "НАЖМИ «СТАРТ», ЧТОБЫ НАЧАТЬ!",
    calloutSub: isDonut
      ? `Команды по очереди ловят ${DONUTS_PER_TURN} золотых пончиков на скорость!`
      : "Выбери режим и жми кнопки на скорость!",
    countdownRatio: 1,
    playerBanners: {},
    statusError: null,
  };
}
