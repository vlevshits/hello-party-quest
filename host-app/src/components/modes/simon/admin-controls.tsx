import { useEffect } from "react";
import { BrainCircuit, Play, RotateCcw, ChevronRight } from "lucide-react";
import { ButtonBox, RoundStatus, GameStateSync } from "../../../modes/types";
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
    boxColors,
    startSimonRound,
    startPlayerPhase,
    simonAdvance,
    resetSimonRound
  } = useSimonMode({ boxes });

  const isActive = simonPhase !== "idle" && roundStatus === RoundStatus.Active;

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
      simonRound,
      boxColors
    });
  }, [roundStatus, roundResult, simonSequence, simonCurrentStep, simonPhase, simonRound, boxColors, onGameStateChange]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BrainCircuit className="w-5 h-5 text-violet-400" />
          <h4 className="text-sm font-bold text-zinc-200">{t("modeSimon")}</h4>
        </div>
        {(simonPhase !== "idle" || roundResult !== null) && (
          <StatusBadge
            variant={
              roundResult === "SUCCESS"
                ? "success"
                : roundResult === "FAILED"
                ? "danger"
                : simonPhase === "player"
                ? "info"
                : "warning"
            }
            label={
              roundResult === "SUCCESS"
                ? t("statusSuccess")
                : roundResult === "FAILED"
                ? t("statusFailed")
                : simonPhase === "playback"
                ? t("simonPhasePlayback")
                : t("simonPhasePlayer")
            }
          />
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 bg-zinc-950/80 p-3 rounded-xl border border-zinc-900">
        <Stepper
          value={simonStartSteps}
          onChange={(val) => setSimonStartSteps(val)}
          min={1}
          max={10}
          label={t("simonStartSteps")}
          disabled={simonPhase !== "idle"}
          variant="violet"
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
            value={`${simonCurrentStep + 1} / ${simonSequence.length}`}
            variant="violet"
            size="sm"
          />
        </div>
      )}

      {simonSequence.length > 0 && (
        <div className="flex flex-col gap-2 p-3 bg-zinc-950/80 rounded-xl border border-zinc-900">
          <span className="text-[10px] uppercase font-mono tracking-wider text-zinc-500">
            {t("simonExpectedSequence")}
          </span>
          <div className="flex items-center gap-2 overflow-x-auto py-2.5 px-1 font-mono">
            {simonSequence.map((boxId, idx) => {
              const box = boxes.find((b) => b.id === boxId);
              const color = boxColors[boxId] || box?.color || "#8b5cf6";
              const isCurrent = simonPhase !== "idle" && idx === simonCurrentStep;
              const isDone = simonPhase !== "idle" && idx < simonCurrentStep;

              return (
                <div
                  key={idx}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-mono shrink-0 transition-all ${
                    isCurrent
                      ? "ring-2 ring-white border-white scale-105 shadow-md bg-zinc-900"
                      : isDone
                      ? "opacity-50 border-zinc-800 bg-zinc-950"
                      : "border-zinc-800/80 bg-zinc-900/60"
                  }`}
                >
                  <div
                    className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0"
                    style={{ backgroundColor: color, boxShadow: isCurrent ? `0 0 10px ${color}` : "none" }}
                  />
                  <span className="font-bold text-zinc-200" style={{ color: color }}>
                    #{boxId}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex items-center gap-2">
        {simonPhase === "idle" || roundStatus === RoundStatus.Finished ? (
          <Button variant="primary" onClick={startSimonRound} disabled={boxes.length === 0} className="flex-1">
            <Play className="w-4 h-4 fill-current" />{" "}
            {roundResult === "SUCCESS" ? t("nextStageBtn") : t("startRound")}
          </Button>
        ) : (
          <>
            {simonPhase === "playback" && (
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
            {simonPhase === "player" && (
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
