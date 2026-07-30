import { OperatingMode, RoundStatus, BoxEventStatus, RoundResult, SimonPhase, FastestFingerPhase } from "../types/enums";

export { OperatingMode, RoundStatus, BoxEventStatus, RoundResult, SimonPhase, FastestFingerPhase };

export type RoundResultType = RoundResult | null;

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
}
