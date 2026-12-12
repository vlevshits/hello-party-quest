export type GameModeChoice = "party" | "dont_blink" | "golden_snack" | "balloon";
export type RoundTwist = "dont_blink" | "golden_snack" | "balloon";

export type GamePhase =
  | "lobby"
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

export const PARTY_SEQUENCE: RoundTwist[] = [
  "dont_blink",
  "golden_snack",
  "balloon",
  "dont_blink",
  "golden_snack",
];

export function createInitialGameState(
  modeChoice: GameModeChoice,
): GameViewState {
  return {
    modeChoice,
    phase: "lobby",
    twist: modeChoice === "party" ? PARTY_SEQUENCE[0] : modeChoice,
    roundIndex: 0,
    totalRounds: modeChoice === "party" ? PARTY_SEQUENCE.length : 1,
    paused: false,
    controlRevoked: false,
    scores: {},
    falseStarted: [],
    inflatingSinceMs: {},
    targetBoxId: null,
    winnerBoxId: null,
    winnerReactionMs: null,
    calloutText: "PRESS START TO BOOP!",
    calloutSub: "Connect physical boxes or use Virtual Test Mode.",
    countdownRatio: 1,
    playerBanners: {},
    statusError: null,
  };
}
