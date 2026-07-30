export enum OperatingMode {
  Simple          = 0,
  FirstWin        = 1,
  PressAll        = 2,
  ColorMatch      = 3,
  Simon           = 4,
  HotPotato       = 5,
  FastestFinger   = 6,
  WhackMole       = 7,
  Elimination     = 8
}

export enum RoundStatus {
  Idle        = "IDLE",
  Active      = "ACTIVE",
  Checking    = "CHECKING",
  Finished    = "FINISHED",
  AllPressed  = "ALL_PRESSED",
  Waiting     = "WAITING"
}

export interface ButtonBox {
  id: number;
  name: string;
  color: string;
  isLocked: boolean;
  lastEvent: string;
  lastEventTime: string;
}

export type RoundResult = "SUCCESS" | "FAILED" | null;
