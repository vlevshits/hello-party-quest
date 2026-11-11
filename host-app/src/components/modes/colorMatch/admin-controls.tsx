import { useEffect } from "react";
import { Palette, Play, SkipForward, RotateCcw, Trophy } from "lucide-react";
import { ButtonBox, RoundStatus, GameStateSync } from "../../../modes/types";
import { useColorMatchMode } from "../../../modes/colorMatch";
import { Button } from "../../ui/button/button";
import { Stepper } from "../../ui/button/stepper";
import { Progress } from "../../ui/display/progress";
import { MonospaceReadout } from "../../ui/display/monospace-readout";
import { Language, TranslateFn } from "../../../hooks/useI18n";

interface ColorMatchAdminControlsProps {
  boxes: ButtonBox[];
  t: TranslateFn;
  language: Language;
  isMasterPaused?: boolean;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

function getColorName(hex: string, lang: Language): string {
  const h = hex.toLowerCase();
  const names: Record<string, { en: string; ru: string }> = {
    "#ff0000": { en: "Red", ru: "Красный" },
    "#00ff00": { en: "Green", ru: "Зеленый" },
    "#0000ff": { en: "Blue", ru: "Синий" },
    "#ffff00": { en: "Yellow", ru: "Желтый" },
    "#ff00ff": { en: "Magenta", ru: "Пурпурный" },
    "#00ffff": { en: "Cyan", ru: "Голубой" },
    "#ff8000": { en: "Orange", ru: "Оранжевый" },
    "#8000ff": { en: "Purple", ru: "Фиолетовый" },
    "#ff0080": { en: "Pink", ru: "Розовый" },
  };
  return names[h]?.[lang] || names[h]?.en || hex;
}

export function ColorMatchAdminControls({
  boxes,
  t,
  language,
  isMasterPaused = false,
  onRoundActiveChange,
  onGameStateChange,
}: ColorMatchAdminControlsProps) {
  const {
    roundStatus,
    targetBoxId,
    winnerId,
    boxColors,
    roundResult,
    roundsLimit,
    setRoundsLimit,
    autoNextDelay,
    setAutoNextDelay,
    currentRound,
    score,
    misses,
    startRound,
    skipRound,
    resetRound
  } = useColorMatchMode({ boxes, isMasterPaused });

  const isRunning = roundStatus === RoundStatus.Active || (roundStatus === RoundStatus.Finished && currentRound > 0 && currentRound < roundsLimit);
  const isGameCompleted = roundStatus === RoundStatus.Finished && currentRound >= roundsLimit;

  useEffect(() => {
    onRoundActiveChange?.(roundStatus === RoundStatus.Active);
  }, [roundStatus, onRoundActiveChange]);

  useEffect(() => {
    onGameStateChange?.({
      roundStatus,
      targetBoxId,
      roundResult,
      winnerId,
      boxColors,
      colorMatchCurrentRound: currentRound,
      colorMatchRoundsLimit: roundsLimit,
      colorMatchScore: score,
      colorMatchMisses: misses,
      colorMatchAutoDelay: autoNextDelay
    });
  }, [
    roundStatus,
    targetBoxId,
    roundResult,
    winnerId,
    boxColors,
    currentRound,
    roundsLimit,
    score,
    misses,
    autoNextDelay,
    onGameStateChange
  ]);

  const targetBox = boxes.find((b) => b.id === targetBoxId);
  const targetColorHex = targetBoxId !== null ? (boxColors[targetBoxId] || targetBox?.color || "#FF0000") : null;
  const targetColorName = targetColorHex ? getColorName(targetColorHex, language) : "";

  return (
    <div className="flex flex-col gap-5">
      {/* Top Configuration & Controls Card */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-pink-400" />
            <h4 className="text-sm font-bold text-zinc-200">{t("modeColorMatch")}</h4>
          </div>
        </div>

        {/* Steppers Configuration Panel */}
        <div className="grid grid-cols-2 gap-3 bg-zinc-950/80 p-3 rounded-xl border border-zinc-900">
          <Stepper
            value={roundsLimit}
            onChange={(v) => setRoundsLimit(v)}
            min={1}
            max={50}
            label={t("roundsLimit")}
            disabled={roundStatus !== RoundStatus.Idle}
            variant="pink"
          />
          <Stepper
            value={autoNextDelay}
            onChange={(v) => setAutoNextDelay(v)}
            min={0.5}
            max={5}
            step={0.5}
            label={t("autoNextDelay")}
            unit="s"
            disabled={roundStatus !== RoundStatus.Idle}
            variant="pink"
          />
        </div>

        {/* Active Target Color Display */}
        {targetColorHex && roundStatus !== RoundStatus.Idle && (
          <div className="flex items-center gap-3 p-3 bg-zinc-950/80 rounded-xl border border-zinc-800">
            <div
              className="w-6 h-6 rounded-full border border-white/20 shadow-md shrink-0 transition-all duration-300"
              style={{
                backgroundColor: targetColorHex,
                boxShadow: `0 0 12px ${targetColorHex}80`
              }}
            />
            <span className="text-xs text-zinc-300 font-sans">
              {t("targetColor")}: <strong className="text-pink-400 font-mono">{targetColorName}</strong>
            </span>
          </div>
        )}

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {roundStatus === RoundStatus.Idle ? (
            <Button variant="primary" onClick={startRound} disabled={boxes.length === 0} className="flex-1">
              <Play className="w-4 h-4 fill-current" /> {t("startRound")}
            </Button>
          ) : (
            <div className="flex items-center gap-2 flex-1">
              {isRunning && (
                <Button variant="secondary" onClick={skipRound} className="flex-1">
                  <SkipForward className="w-4 h-4" /> {t("skip")}
                </Button>
              )}
              {isGameCompleted && (
                <Button variant="primary" onClick={startRound} disabled={boxes.length === 0} className="flex-1">
                  <Play className="w-4 h-4 fill-current" /> {t("startRound")}
                </Button>
              )}
              <Button variant="secondary" onClick={resetRound}>
                <RotateCcw className="w-4 h-4" />
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Dedicated Bottom Scoreboard Section (Whack-a-Mole & Esports Reference) */}
      <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex flex-col gap-3 backdrop-blur-md shadow-xl transition-all">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-pink-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-pink-400" />
            {t("scoreboard")}
          </span>

          {isGameCompleted && (
            <span className="text-xs font-mono font-bold text-pink-400 bg-pink-500/10 px-2 py-0.5 rounded-full border border-pink-500/20">
              {t("gameCompleted")}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-zinc-950/80 p-3 rounded-xl border border-zinc-900">
          <MonospaceReadout
            label={t("rounds")}
            value={currentRound > 0 ? `${currentRound} / ${roundsLimit}` : `${roundsLimit}`}
            variant="pink"
            size="lg"
          />
          <MonospaceReadout
            label={t("score")}
            value={score}
            variant="emerald"
            size="lg"
          />
          <MonospaceReadout
            label={t("misses")}
            value={misses}
            variant="red"
            size="lg"
          />
        </div>

        <Progress value={currentRound} max={roundsLimit} variant="pink" />
      </div>
    </div>
  );
}

export { ColorMatchAdminControls as AdminControls };
