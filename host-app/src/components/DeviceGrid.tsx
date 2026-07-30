import { Cpu } from "lucide-react";
import { DeviceCard } from "./DeviceCard";
import { ModeSelector } from "./ModeSelector";
import { RoundControlCenter } from "./RoundControlCenter";
import { ButtonBox, OperatingMode, RoundStatus } from "../hooks/useSerialHub";
import { Grid } from "./ui/layout/grid";
import { EmptyState } from "./ui/layout/empty-state";
import { StatusBadge } from "./ui/display/status-badge";

interface DeviceGridProps {
  boxes: ButtonBox[];
  hotkeys: Record<number, string>;
  onColorChange: (boxId: number, hexColor: string) => void;
  onToggleLock: (boxId: number) => void;
  onSaveHotkey: (boxId: number, hotkey: string) => void;
  t: (key: any) => string;
  language: "en" | "ru";
  
  // Operating modes props
  mode: OperatingMode;
  roundStatus: RoundStatus;
  winnerId: number | null;
  timers: Record<number, number>;
  targetBoxId: number | null;
  roundResult: "SUCCESS" | "FAILED" | null;
  handleModeChange: (mode: OperatingMode) => void;
  startRound: () => void;
  successRound: () => void;
  skipRound: () => void;
  resetRound: () => void;
  resetGame?: () => void;
  resetSimonRound?: () => void;
  unregisterDevice: (boxId: number) => void;

  // Simon Says
  simonSequence?: number[];
  simonCurrentStep?: number;
  simonPhase?: "idle" | "playback" | "player";
  setSimonPhase?: (p: "idle" | "playback" | "player") => void;
  simonStartSteps?: number;
  setSimonStartSteps?: (n: number) => void;
  simonGrowSteps?: boolean;
  setSimonGrowSteps?: (v: boolean) => void;
  simonRound?: number;
  startSimonRound?: () => void;
  simonAdvance?: () => void;

  // Hot Potato
  hotBoxId?: number | null;

  // Fastest Finger
  ffPhase?: "idle" | "waiting" | "active" | "finished";
  ffDisqualified?: number[];
  ffReactionMs?: number | null;
  startFastestFinger?: () => void;

  // Whack-a-Mole
  moleBoxId?: number | null;
  moleScore?: number;
  moleMisses?: number;
  moleScoreLimit?: number;
  setMoleScoreLimit?: (n: number) => void;
  moleTimeLimit?: number;
  setMoleTimeLimit?: (n: number) => void;
  moleInterval?: number;
  setMoleInterval?: (n: number) => void;
  moleTimeRemaining?: number;
  startWhackMole?: () => void;

  // Elimination
  elimPressTimestamps?: Record<number, number>;
  elimEliminatedIds?: number[];
  elimRound?: number;
  elimWinnerId?: number | null;
  elimEvaluate?: () => void;
  elimStartNextRound?: () => void;
}

export function DeviceGrid(props: DeviceGridProps) {
  const {
    boxes, hotkeys, onColorChange, onToggleLock, onSaveHotkey,
    t, mode, roundStatus, winnerId, timers, handleModeChange, unregisterDevice
  } = props;

  return (
    <main className="flex-1 flex flex-col min-w-0 overflow-y-auto p-8">
      {/* Header */}
      <header className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-zinc-100 tracking-tight">
            {t("interactiveDevices")}
          </h2>
          <p className="text-xs text-zinc-500 mt-1 font-sans">
            {t("subHeader")}
          </p>
        </div>

        <StatusBadge
          variant="neutral"
          icon={<Cpu className="w-3.5 h-3.5" />}
          label={`${t("activeNodes")}${boxes.length}`}
        />
      </header>

      {/* Mode Selector */}
      <ModeSelector mode={mode} handleModeChange={handleModeChange} t={t} />

      {/* Round Control Center */}
      <RoundControlCenter {...props} />

      {/* Device Cards Grid */}
      {boxes.length === 0 ? (
        <EmptyState
          icon={<Cpu className="w-6 h-6 animate-pulse text-zinc-400" />}
          title={t("awaitingConnections")}
          description={t("noBoxesRegistered")}
        />
      ) : (
        <Grid cols={3}>
          {boxes.map((box) => (
            <DeviceCard
              key={box.id}
              box={box}
              hotkey={hotkeys[box.id] || ""}
              onColorChange={onColorChange}
              onToggleLock={onToggleLock}
              onSaveHotkey={onSaveHotkey}
              t={t}
              mode={mode}
              roundStatus={roundStatus}
              winnerId={winnerId}
              timerValue={timers[box.id] || 0}
              onUnregister={unregisterDevice}
            />
          ))}
        </Grid>
      )}
    </main>
  );
}
