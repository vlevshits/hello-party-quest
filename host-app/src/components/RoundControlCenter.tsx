import { ButtonBox, OperatingMode, RoundStatus } from "../hooks/useSerialHub";
import { AdminControls as SimpleControls } from "./modes/simple/admin-controls";
import { AdminControls as FirstWinControls } from "./modes/firstWin/admin-controls";
import { AdminControls as PressAllControls } from "./modes/pressAll/admin-controls";
import { AdminControls as ColorMatchControls } from "./modes/colorMatch/admin-controls";
import { AdminControls as SimonControls } from "./modes/simon/admin-controls";
import { AdminControls as HotPotatoControls } from "./modes/hotPotato/admin-controls";
import { AdminControls as FastestFingerControls } from "./modes/fastestFinger/admin-controls";
import { AdminControls as WhackMoleControls } from "./modes/whackMole/admin-controls";
import { AdminControls as EliminationControls } from "./modes/elimination/admin-controls";

interface RoundControlCenterProps {
  mode: OperatingMode;
  roundStatus: RoundStatus;
  winnerId: number | null;
  boxes: ButtonBox[];
  startRound: () => void;
  successRound: () => void;
  skipRound: () => void;
  resetRound: () => void;
  resetGame?: () => void;
  resetSimonRound?: () => void;
  t: (key: any) => string;
  targetBoxId: number | null;
  roundResult: "SUCCESS" | "FAILED" | null;
  language: "en" | "ru";

  // Simon Says
  simonSequence?: number[];
  simonCurrentStep?: number;
  simonPhase?: "idle" | "playback" | "player";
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

export function RoundControlCenter(props: RoundControlCenterProps) {
  const { mode, roundStatus, winnerId, boxes, startRound, successRound, skipRound, resetRound, t, targetBoxId, roundResult, language } = props;

  return (
    <section className="mb-6 bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md rounded-2xl p-5">
      {mode === OperatingMode.Simple && <SimpleControls boxes={boxes} t={t} />}
      {mode === OperatingMode.FirstWin && (
        <FirstWinControls
          roundStatus={roundStatus}
          winnerId={winnerId}
          startRound={startRound}
          resetRound={resetRound}
          t={t}
        />
      )}
      {mode === OperatingMode.PressAll && (
        <PressAllControls
          roundStatus={roundStatus}
          boxes={boxes}
          startRound={startRound}
          resetRound={resetRound}
          t={t}
        />
      )}
      {mode === OperatingMode.ColorMatch && (
        <ColorMatchControls
          roundStatus={roundStatus}
          winnerId={winnerId}
          targetBoxId={targetBoxId}
          roundResult={roundResult}
          boxes={boxes}
          startRound={startRound}
          successRound={successRound}
          skipRound={skipRound}
          resetRound={resetRound}
          t={t}
          language={language}
        />
      )}
      {mode === OperatingMode.Simon && (
        <SimonControls
          simonSequence={props.simonSequence}
          simonCurrentStep={props.simonCurrentStep}
          simonPhase={props.simonPhase}
          simonStartSteps={props.simonStartSteps}
          setSimonStartSteps={props.setSimonStartSteps}
          simonGrowSteps={props.simonGrowSteps}
          setSimonGrowSteps={props.setSimonGrowSteps}
          simonRound={props.simonRound}
          startSimonRound={props.startSimonRound}
          simonAdvance={props.simonAdvance}
          resetSimonRound={props.resetSimonRound || resetRound}
          t={t}
        />
      )}
      {mode === OperatingMode.HotPotato && (
        <HotPotatoControls
          hotBoxId={props.hotBoxId}
          startRound={startRound}
          resetRound={resetRound}
          t={t}
        />
      )}
      {mode === OperatingMode.FastestFinger && (
        <FastestFingerControls
          ffPhase={props.ffPhase}
          ffDisqualified={props.ffDisqualified}
          ffReactionMs={props.ffReactionMs}
          startFastestFinger={props.startFastestFinger}
          resetRound={resetRound}
          t={t}
        />
      )}
      {mode === OperatingMode.WhackMole && (
        <WhackMoleControls
          moleBoxId={props.moleBoxId}
          moleScore={props.moleScore}
          moleMisses={props.moleMisses}
          moleScoreLimit={props.moleScoreLimit}
          setMoleScoreLimit={props.setMoleScoreLimit}
          moleTimeLimit={props.moleTimeLimit}
          setMoleTimeLimit={props.setMoleTimeLimit}
          moleInterval={props.moleInterval}
          setMoleInterval={props.setMoleInterval}
          moleTimeRemaining={props.moleTimeRemaining}
          startWhackMole={props.startWhackMole}
          resetRound={resetRound}
          t={t}
        />
      )}
      {mode === OperatingMode.Elimination && (
        <EliminationControls
          elimPressTimestamps={props.elimPressTimestamps}
          elimEliminatedIds={props.elimEliminatedIds}
          elimRound={props.elimRound}
          elimWinnerId={props.elimWinnerId}
          elimEvaluate={props.elimEvaluate}
          elimStartNextRound={props.elimStartNextRound}
          resetRound={resetRound}
          t={t}
        />
      )}
    </section>
  );
}
