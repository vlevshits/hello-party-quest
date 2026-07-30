import { useEffect } from "react";
import { BrainCircuit, Play, RotateCcw, ChevronRight } from "lucide-react";
import { ButtonBox, GameStateSync } from "../../../modes/types";
import { useSimonMode } from "../../../modes/simon";
import { Button } from "../../ui/button/button";
import { Stepper } from "../../ui/button/stepper";
import { Switch } from "../../ui/input/switch";
import { StatusBadge } from "../../ui/display/status-badge";
import { MonospaceReadout } from "../../ui/display/monospace-readout";

interface SimonAdminControlsProps {
  boxes: ButtonBox[];
  t: (key: any) => string;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function SimonAdminControls({ boxes, t, onRoundActiveChange, onGameStateChange }: SimonAdminControlsProps) {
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
    startSimonRound,
    simonAdvance,
    resetSimonRound
  } = useSimonMode({ boxes });

  const isActive = simonPhase !== "idle";

  useEffect(() => {
    onRoundActiveChange?.(isActive);
  }, [isActive, onRoundActiveChange]);

  useEffect(() => {
    onGameStateChange?.({
      roundStatus,
      roundResult,
      simonSequence,
      simonCurrentStep,
      simonPhase,
      simonRound
    });
  }, [roundStatus, roundResult, simonSequence, simonCurrentStep, simonPhase, simonRound, onGameStateChange]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BrainCircuit className="w-5 h-5 text-violet-400" />
          <h4 className="text-sm font-bold text-zinc-200">{t("modeSimon")}</h4>
        </div>
        <StatusBadge
          variant={simonPhase === "player" ? "info" : simonPhase === "playback" ? "warning" : "neutral"}
          label={
            simonPhase === "playback"
              ? t("simonPhasePlayback")
              : simonPhase === "player"
              ? t("simonPhasePlayer")
              : t("statusIdle")
          }
        />
      </div>

      <div className="grid grid-cols-2 gap-3 bg-zinc-950/80 p-3 rounded-xl border border-zinc-900">
        <Stepper
          value={simonStartSteps}
          onChange={(val) => setSimonStartSteps(val)}
          min={1}
          max={10}
          label={t("simonStartSteps")}
          disabled={simonPhase !== "idle"}
        />

        <div className="flex flex-col gap-1 justify-center">
          <Switch
            checked={simonGrowSteps}
            onChange={(checked) => setSimonGrowSteps(checked)}
            label={t("simonGrowSteps")}
            disabled={simonPhase !== "idle"}
          />
        </div>
      </div>

      {simonPhase !== "idle" && (
        <div className="flex items-center justify-between p-3 bg-zinc-950/80 rounded-xl border border-zinc-900">
          <MonospaceReadout label={t("simonRound")} value={`#${simonRound}`} variant="violet" size="sm" />
          <MonospaceReadout
            label={t("simonSequence")}
            value={`${simonCurrentStep} / ${simonSequence.length}`}
            variant="sky"
            size="sm"
          />
        </div>
      )}

      <div className="flex items-center gap-2">
        {simonPhase === "idle" ? (
          <Button variant="primary" onClick={startSimonRound} className="flex-1">
            <Play className="w-4 h-4 fill-current" /> {t("startRound")}
          </Button>
        ) : (
          <>
            {simonPhase === "player" && (
              <Button variant="primary" onClick={simonAdvance} className="flex-1">
                <ChevronRight className="w-4 h-4" /> {t("simonAdvance")}
              </Button>
            )}
            <Button variant="secondary" onClick={resetSimonRound}>
              <RotateCcw className="w-4 h-4" />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export { SimonAdminControls as AdminControls };
