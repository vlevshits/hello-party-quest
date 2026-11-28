import { Target, Play, RotateCcw, Trophy } from "lucide-react";
import { ButtonBox, GameStateSync, RoundStatus } from "../../../modes/types";
import { useWhackMoleMode } from "../../../modes/whackMole";
import { Button, Stepper, Progress, MonospaceReadout } from "@/components/ui";
import { useT } from "../../../contexts/I18nContext";
import { ModeHeader, useModeBridge } from "../shared";

interface WhackMoleAdminControlsProps {
  boxes: ButtonBox[];
  isMasterPaused?: boolean;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function WhackMoleAdminControls({
  boxes,
  isMasterPaused = false,
  onRoundActiveChange,
  onGameStateChange,
}: WhackMoleAdminControlsProps) {
  const t = useT();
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
  } = useWhackMoleMode({ boxes, isMasterPaused });

  const isRunning = roundStatus === RoundStatus.Active;
  const isFinished = roundStatus === RoundStatus.Finished;

  useModeBridge({
    isRoundActive: isRunning,
    sync: {
      common: { roundStatus },
      whackMole: {
        moleBoxId,
        score: moleScore,
        misses: moleMisses,
        scoreLimit: moleScoreLimit,
        timeLimit: moleTimeLimit,
        timeRemaining: moleTimeRemaining,
      },
    },
    onRoundActiveChange,
    onGameStateChange,
  });

  return (
    <div className="flex flex-col gap-5">
      {/* Top Controls Card */}
      <div className="flex flex-col gap-4">
        <ModeHeader icon={<Target />} title={t("modeWhackMole")} tone="emerald" />

        <div className="grid grid-cols-3 gap-2 bg-muted/50 dark:bg-zinc-950/80 p-3 rounded-xl border border-border/60 dark:border-zinc-900">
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
      <div className="bg-card/80 dark:bg-zinc-900/40 border border-border/80 rounded-2xl p-4 flex flex-col gap-3 backdrop-blur-md shadow-lg shadow-zinc-900/5 dark:shadow-xl transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            {t("scoreboard")}
          </span>

          {isFinished && (
            <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
              {moleScore >= moleScoreLimit ? t("statusSuccess") : t("statusFinished")}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-muted/50 dark:bg-zinc-950/80 p-3 rounded-xl border border-border/60 dark:border-zinc-900">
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
