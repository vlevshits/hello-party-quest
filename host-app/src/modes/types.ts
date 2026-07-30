import { OperatingMode, RoundStatus, BoxEventStatus, RoundResult, SimonPhase, FastestFingerPhase } from "../types/enums";

export { OperatingMode, RoundStatus, BoxEventStatus, RoundResult, SimonPhase, FastestFingerPhase };

export interface ButtonBox {
  id: number;
  name: string;
  color: string;
  isLocked: boolean;
  lastEvent: BoxEventStatus | string;
  lastEventTime: string;
}

export type RoundResultType = RoundResult | null;
