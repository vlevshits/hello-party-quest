import { BrainCircuit, Play, RotateCcw, ChevronRight } from "lucide-react";
import { ButtonBox, RoundStatus, GameStateSync, SimonPhase, RoundResult } from "../../../modes/types";
import { useSimonMode } from "../../../modes/simon";
import { Button, Stepper, Switch, MonospaceReadout } from "@/components/ui";
import { useT } from "../../../contexts/I18nContext";
import { ModeHeader, useModeBridge } from "../shared";

interface SimonAdminControlsProps {
  boxes: ButtonBox[];
  isMasterPaused?: boolean;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function SimonAdminControls({
  boxes,
  isMasterPaused = false,
  onRoundActiveChange,
  onGameStateChange,
}: SimonAdminControlsProps) {
  const t = useT();
  const {
    roundStatus,
    roundResult,
    simonSequence,
    simonCurrentStep,
    simonPhase,
    simonStartSteps,
    setSimonStartSteps,
    simonGrowSteps,
    setSimonGrowSteps,
    simonRound,
    boxColors,
    startSimonRound,
    startPlayerPhase,
    simonAdvance,
    resetSimonRound
  } = useSimonMode({ boxes, isMasterPaused });

  const isActive = simonPhase !== SimonPhase.Idle && roundStatus === RoundStatus.Active;

  useModeBridge({
    isRoundActive: isActive,
    sync: {
      common: {
        roundStatus,
        roundResult,
        boxColors,
      },
      simon: {
        sequence: simonSequence,
        currentStep: simonCurrentStep,
        phase: simonPhase,
        round: simonRound,
      },
    },
    onRoundActiveChange,
    onGameStateChange,
  });

  return (
    <div className="flex flex-col gap-4">
      <ModeHeader icon={<BrainCircuit />} title={t("modeSimon")} tone="violet" />

      <div className="grid grid-cols-2 items-end gap-3 bg-muted/50 dark:bg-zinc-950/80 p-3 rounded-xl border border-border/60 dark:border-zinc-900">
        <Stepper
          value={simonStartSteps}
          onChange={(val) => setSimonStartSteps(val)}
          min={1}
          max={10}
          label={t("simonStartSteps")}
          disabled={simonPhase !== SimonPhase.Idle}
          variant="violet"
        />

        <div className="flex items-center min-h-[54px] px-1">
          <Switch
            checked={simonGrowSteps}
            onCheckedChange={(checked) => setSimonGrowSteps(checked)}
            label={t("simonGrowSteps")}
            variant="violet"
            disabled={simonPhase !== SimonPhase.Idle}
          />
        </div>
      </div>

      {simonPhase !== SimonPhase.Idle && (
        <div className="flex items-center justify-between p-3 bg-muted/50 dark:bg-zinc-950/80 rounded-xl border border-border/60 dark:border-zinc-900">
          <MonospaceReadout label={t("simonRound")} value={`#${simonRound}`} variant="violet" size="sm" />
          <MonospaceReadout
            label={t("simonSequence")}
            value={`${simonCurrentStep + 1} / ${simonSequence.length}`}
            variant="violet"
            size="sm"
          />
        </div>
      )}

      {simonSequence.length > 0 && (
        <div className="flex flex-col gap-2 p-3 bg-muted/50 dark:bg-zinc-950/80 rounded-xl border border-border/60 dark:border-zinc-900">
          <span className="text-[10px] uppercase font-mono tracking-wider text-muted-foreground">
            {t("simonExpectedSequence")}
          </span>
          <div className="flex items-center gap-2 overflow-x-auto py-2.5 px-1 font-mono">
            {simonSequence.map((boxId, idx) => {
              const box = boxes.find((b) => b.id === boxId);
              const color = boxColors[boxId] || box?.color || "#8b5cf6";
              const isCurrent = simonPhase !== SimonPhase.Idle && idx === simonCurrentStep;
              const isDone = simonPhase !== SimonPhase.Idle && idx < simonCurrentStep;

              return (
                <div
                  key={idx}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-mono shrink-0 transition-all ${isCurrent
                    ? "ring-2 ring-foreground dark:ring-white border-foreground dark:border-white scale-105 shadow-md bg-card dark:bg-zinc-900"
                    : isDone
                      ? "opacity-50 border-border bg-muted/50 dark:bg-zinc-950"
                      : "border-border/80 bg-card/80 dark:bg-zinc-900/60"
                    }`}
                >
                  <div
                    className="w-3.5 h-3.5 rounded-full border border-black/15 dark:border-white/30 shrink-0"
                    style={{ backgroundColor: color, boxShadow: isCurrent ? `0 0 10px ${color}` : "none" }}
                  />
                  <span className="font-bold" style={{ color: color }}>
                    #{boxId}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex items-center gap-2">
        {simonPhase === SimonPhase.Idle || roundStatus === RoundStatus.Finished ? (
          <Button variant="primary" onClick={startSimonRound} disabled={boxes.length === 0} className="flex-1">
            <Play className="w-4 h-4 fill-current" />{" "}
            {roundResult === RoundResult.Success ? t("nextStageBtn") : t("startRound")}
          </Button>
        ) : (
          <>
            {simonPhase === SimonPhase.Playback && (
              <div className="flex items-center gap-2 flex-1">
                <Button variant="primary" onClick={simonAdvance} className="flex-1">
                  <ChevronRight className="w-4 h-4" /> {t("simonAdvance")}
                </Button>
                <Button variant="secondary" onClick={startPlayerPhase} className="flex-1">
                  {t("startPlayerTurn")}
                </Button>
                <Button variant="secondary" onClick={resetSimonRound}>
                  <RotateCcw className="w-4 h-4" />
                </Button>
              </div>
            )}
            {simonPhase === SimonPhase.Player && (
              <Button variant="secondary" onClick={resetSimonRound} className="flex-1">
                <RotateCcw className="w-4 h-4" /> {t("restartRound")}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export { SimonAdminControls as AdminControls };
