import { useEffect } from "react";
import { Target, Play, RotateCcw, Trophy } from "lucide-react";
import { ButtonBox, GameStateSync, RoundStatus } from "../../../modes/types";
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

  const isRunning = roundStatus === RoundStatus.Active;
  const isFinished = roundStatus === RoundStatus.Finished;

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
    <div className="flex flex-col gap-5">
      {/* Top Controls Card */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Target className="w-5 h-5 text-emerald-400" />
            <h4 className="text-sm font-bold text-zinc-200">{t("modeWhackMole")}</h4>
          </div>
          {roundStatus !== RoundStatus.Idle && (
            <StatusBadge
              variant={isFinished ? "winner" : "success"}
              pulse={isRunning}
              label={isFinished ? t("statusFinished") : t("statusActive")}
            />
          )}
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

        <div className="flex items-center gap-2">
          {!isRunning ? (
            <Button variant="primary" onClick={startWhackMole} disabled={boxes.length === 0} className="flex-1">
              <Play className="w-4 h-4 fill-current" /> {t("startRound")}
            </Button>
          ) : (
            <Button variant="secondary" onClick={resetRound} className="flex-1">
              <RotateCcw className="w-4 h-4" /> {t("resetRound")}
            </Button>
          )}
        </div>
      </div>

      {/* Dedicated Bottom Scoring Section (Consistent with GuessMovie Scoreboard) */}
      <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex flex-col gap-3 backdrop-blur-md shadow-xl transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-emerald-400" />
            {t("scoreboard")}
          </span>

          {isFinished && (
            <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
              {moleScore >= moleScoreLimit ? t("statusSuccess") : t("statusFinished")}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-zinc-950/80 p-3 rounded-xl border border-zinc-900">
          <MonospaceReadout label={t("score")} value={`${moleScore} / ${moleScoreLimit}`} variant="emerald" size="lg" />
          <MonospaceReadout label={t("misses")} value={moleMisses} variant="red" size="lg" />
          <MonospaceReadout label={t("timeRemaining")} value={`${moleTimeRemaining}s`} variant="emerald" size="lg" />
        </div>

        <Progress value={moleScore} max={moleScoreLimit} variant="emerald" />
      </div>
    </div>
  );
}

export { WhackMoleAdminControls as AdminControls };
