import { Cpu } from "lucide-react";
import { DeviceCard } from "./DeviceCard";
import { ModeSelector } from "./ModeSelector";
import { RoundControlCenter } from "./RoundControlCenter";
import { ButtonBox, OperatingMode, RoundStatus } from "../hooks/useSerialHub";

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

export function DeviceGrid({
  boxes, hotkeys, onColorChange, onToggleLock, onSaveHotkey,
  t, language, mode, roundStatus, winnerId, timers, targetBoxId, roundResult,
  handleModeChange, startRound, successRound, skipRound, resetRound, resetGame, resetSimonRound, unregisterDevice,
  // Simon
  simonSequence, simonCurrentStep, simonPhase,
  simonStartSteps, setSimonStartSteps, simonGrowSteps, setSimonGrowSteps,
  simonRound, startSimonRound, simonAdvance,
  // Hot Potato
  hotBoxId,
  // Fastest Finger
  ffPhase, ffDisqualified, ffReactionMs, startFastestFinger,
  // Whack-a-Mole
  moleBoxId, moleScore, moleMisses, moleScoreLimit, setMoleScoreLimit,
  moleTimeLimit, setMoleTimeLimit, moleInterval, setMoleInterval, moleTimeRemaining, startWhackMole,
  // Elimination
  elimPressTimestamps, elimEliminatedIds, elimRound, elimWinnerId,
  elimEvaluate, elimStartNextRound,
}: DeviceGridProps) {
  return (
    <main className="flex-1 flex flex-col min-w-0 overflow-y-auto p-8">
      {/* Header */}
      <header className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-zinc-100 tracking-tight">
            {t("interactiveDevices")}
          </h2>
          <p className="text-xs text-zinc-500 mt-1">
            {t("subHeader")}
          </p>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-zinc-900 border border-zinc-800 text-xs text-zinc-400">
          <Cpu className="w-3.5 h-3.5" />
          <span>{t("activeNodes")}{boxes.length}</span>
        </div>
      </header>

      {/* Mode Selector */}
      <ModeSelector mode={mode} handleModeChange={handleModeChange} t={t} />

      {/* Round Control Center */}
      <RoundControlCenter
        mode={mode}
        roundStatus={roundStatus}
        winnerId={winnerId}
        boxes={boxes}
        startRound={startRound}
        successRound={successRound}
        skipRound={skipRound}
        resetRound={resetRound}
        resetGame={resetGame}
        resetSimonRound={resetSimonRound}
        t={t}
        targetBoxId={targetBoxId}
        roundResult={roundResult}
        language={language}
        // Simon Says
        simonSequence={simonSequence}
        simonCurrentStep={simonCurrentStep}
        simonPhase={simonPhase}
        setSimonStartSteps={setSimonStartSteps}
        simonStartSteps={simonStartSteps}
        simonGrowSteps={simonGrowSteps}
        setSimonGrowSteps={setSimonGrowSteps}
        simonRound={simonRound}
        startSimonRound={startSimonRound}
        simonAdvance={simonAdvance}
        // Hot Potato
        hotBoxId={hotBoxId}
        // Fastest Finger
        ffPhase={ffPhase}
        ffDisqualified={ffDisqualified}
        ffReactionMs={ffReactionMs}
        startFastestFinger={startFastestFinger}
        // Whack-a-Mole
        moleBoxId={moleBoxId}
        moleScore={moleScore}
        moleMisses={moleMisses}
        moleScoreLimit={moleScoreLimit}
        setMoleScoreLimit={setMoleScoreLimit}
        moleTimeLimit={moleTimeLimit}
        setMoleTimeLimit={setMoleTimeLimit}
        moleInterval={moleInterval}
        setMoleInterval={setMoleInterval}
        moleTimeRemaining={moleTimeRemaining}
        startWhackMole={startWhackMole}
        // Elimination
        elimPressTimestamps={elimPressTimestamps}
        elimEliminatedIds={elimEliminatedIds}
        elimRound={elimRound}
        elimWinnerId={elimWinnerId}
        elimEvaluate={elimEvaluate}
        elimStartNextRound={elimStartNextRound}
      />

      {/* Device Cards Grid */}
      {boxes.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 border border-dashed border-zinc-800/80 rounded-3xl bg-zinc-900/10 min-h-[300px] my-auto">
          <div className="w-12 h-12 rounded-2xl bg-zinc-900/80 border border-zinc-800 flex items-center justify-center mb-4 text-zinc-500 shadow-inner">
            <Cpu className="w-6 h-6 animate-pulse text-zinc-400" />
          </div>
          <h3 className="text-zinc-300 font-semibold text-sm">{t("awaitingConnections")}</h3>
          <p className="text-zinc-500 text-[11px] mt-1.5 text-center max-w-xs leading-relaxed font-sans">
            {t("noBoxesRegistered")}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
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
        </div>
      )}
    </main>
  );
}
