import { useEffect } from "react";
import { Target, Play, RotateCcw } from "lucide-react";
import { ButtonBox, GameStateSync } from "../../../modes/types";
import { useWhackMoleMode } from "../../../modes/whackMole";
import { Button } from "../../ui/button/button";
import { Stepper } from "../../ui/button/stepper";
import { Progress } from "../../ui/display/progress";
import { StatusBadge } from "../../ui/display/status-badge";
import { MonospaceReadout } from "../../ui/display/monospace-readout";

interface WhackMoleAdminControlsProps {
  boxes: ButtonBox[];
  t: (key: any) => string;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function WhackMoleAdminControls({ boxes, t, onRoundActiveChange, onGameStateChange }: WhackMoleAdminControlsProps) {
  const {
    roundStatus,
    moleBoxId,
    moleScore,
    moleMisses,
    moleScoreLimit,
    setMoleScoreLimit,
    moleTimeLimit,
    setMoleTimeLimit,
    moleInterval,
    setMoleInterval,
    moleTimeRemaining,
    startWhackMole,
    resetRound
  } = useWhackMoleMode({ boxes });

  const isRunning = moleBoxId !== null && moleBoxId !== undefined;

  useEffect(() => {
    onRoundActiveChange?.(isRunning);
  }, [isRunning, onRoundActiveChange]);

  useEffect(() => {
    onGameStateChange?.({
      roundStatus,
      moleBoxId,
      moleScore,
      moleMisses,
      moleScoreLimit,
      moleTimeLimit,
      moleTimeRemaining
    });
  }, [roundStatus, moleBoxId, moleScore, moleMisses, moleScoreLimit, moleTimeLimit, moleTimeRemaining, onGameStateChange]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Target className="w-5 h-5 text-emerald-400" />
          <h4 className="text-sm font-bold text-zinc-200">{t("modeWhackMole")}</h4>
        </div>
        <StatusBadge
          variant={isRunning ? "success" : "neutral"}
          pulse={isRunning}
          label={isRunning ? t("statusActive") : t("statusIdle")}
        />
      </div>

      <div className="grid grid-cols-3 gap-2 bg-zinc-950/80 p-3 rounded-xl border border-zinc-900">
        <Stepper
          value={moleScoreLimit}
          onChange={(v) => setMoleScoreLimit(v)}
          min={1}
          max={50}
          label={t("targetScore")}
          disabled={isRunning}
          variant="emerald"
        />
        <Stepper
          value={moleTimeLimit}
          onChange={(v) => setMoleTimeLimit(v)}
          min={5}
          max={300}
          step={5}
          label={t("timeLimit")}
          unit="s"
          disabled={isRunning}
          variant="emerald"
        />
        <Stepper
          value={moleInterval}
          onChange={(v) => setMoleInterval(v)}
          min={0.5}
          max={5}
          step={0.5}
          label={t("moleInterval")}
          unit="s"
          disabled={isRunning}
          variant="emerald"
        />
      </div>

      {isRunning && (
        <div className="flex flex-col gap-2">
          <div className="flex justify-between items-center bg-zinc-950/80 p-3 rounded-xl border border-zinc-900">
            <MonospaceReadout label={t("score")} value={moleScore} variant="emerald" size="md" />
            <MonospaceReadout label={t("misses")} value={moleMisses} variant="red" size="md" />
            <MonospaceReadout label={t("timeRemaining")} value={`${moleTimeRemaining}s`} variant="emerald" size="md" />
          </div>
          <Progress value={moleScore} max={moleScoreLimit} variant="emerald" />
        </div>
      )}

      <div className="flex items-center gap-2">
        {!isRunning ? (
          <Button variant="primary" onClick={startWhackMole} className="flex-1">
            <Play className="w-4 h-4 fill-current" /> {t("startRound")}
          </Button>
        ) : (
          <Button variant="secondary" onClick={resetRound} className="flex-1">
            <RotateCcw className="w-4 h-4" /> {t("resetRound")}
          </Button>
        )}
      </div>
    </div>
  );
}

export { WhackMoleAdminControls as AdminControls };
