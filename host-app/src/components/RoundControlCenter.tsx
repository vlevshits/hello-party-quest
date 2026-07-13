import { Cpu, Play, Check, SkipForward, RotateCcw, ChevronRight, Zap, Flame, Timer } from "lucide-react";
import { ButtonBox, OperatingMode, RoundStatus } from "../hooks/useSerialHub";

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

function getColorName(hex: string, lang: "en" | "ru"): string {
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
    "#80ff00": { en: "Lime", ru: "Лайм" },
    "#00ff80": { en: "Mint", ru: "Мятный" },
    "#0080ff": { en: "Sky Blue", ru: "Небесный" },
  };
  return names[h]?.[lang] || names[h]?.en || hex;
}

export function RoundControlCenter({
  mode, roundStatus, winnerId, boxes,
  startRound, successRound, skipRound, resetRound, resetGame, resetSimonRound,
  t, targetBoxId, roundResult, language,
  // Simon
  simonSequence = [], simonCurrentStep = 0, simonPhase = "idle",
  simonStartSteps = 3, setSimonStartSteps, simonGrowSteps = true,
  setSimonGrowSteps, simonRound = 0, startSimonRound, simonAdvance,
  // Hot Potato
  hotBoxId,
  // Fastest Finger
  ffPhase = "idle", ffDisqualified = [], ffReactionMs,
  startFastestFinger,
  // Whack-a-Mole
  moleBoxId, moleScore = 0, moleMisses = 0,
  moleScoreLimit = 10, setMoleScoreLimit,
  moleTimeLimit = 60, setMoleTimeLimit,
  moleInterval = 2.0, setMoleInterval,
  moleTimeRemaining = 60,
  startWhackMole,
  // Elimination
  elimPressTimestamps = {}, elimEliminatedIds = [], elimRound = 0,
  elimWinnerId, elimEvaluate, elimStartNextRound,
}: RoundControlCenterProps) {
  if (mode === OperatingMode.Simple) return null;

  const lockedBoxesCount = boxes.filter((b) => b.isLocked).length;
  const isFirstWin = mode === OperatingMode.FirstWin;
  const isColorMatch = mode === OperatingMode.ColorMatch;
  const isSimon = mode === OperatingMode.Simon;
  const isHotPotato = mode === OperatingMode.HotPotato;
  const isFastestFinger = mode === OperatingMode.FastestFinger;
  const isWhackMole = mode === OperatingMode.WhackMole;
  const isElimination = mode === OperatingMode.Elimination;

  const themeClass = isFirstWin
    ? "border-green-800/30 bg-green-950/5"
    : isColorMatch
      ? roundResult === "SUCCESS" ? "border-emerald-800/30 bg-emerald-950/5"
        : roundResult === "FAILED" ? "border-red-800/30 bg-red-950/5"
          : "border-amber-850/30 bg-amber-950/5"
    : isSimon ? "border-violet-800/30 bg-violet-950/5"
    : isHotPotato ? "border-orange-800/30 bg-orange-950/5"
    : isFastestFinger ? "border-yellow-800/30 bg-yellow-950/5"
    : isWhackMole ? "border-emerald-800/30 bg-emerald-950/5"
    : isElimination ? "border-red-800/30 bg-red-950/5"
    : "border-sky-850/30 bg-sky-950/5";

  const cpuTextClass = isFirstWin ? "text-green-400"
    : isColorMatch ? "text-amber-400"
    : isSimon ? "text-violet-400"
    : isHotPotato ? "text-orange-400"
    : isFastestFinger ? "text-yellow-400"
    : isWhackMole ? "text-emerald-400"
    : isElimination ? "text-red-400"
    : "text-sky-400";

  const targetBox = targetBoxId !== null ? boxes.find((b) => b.id === targetBoxId) : null;
  const targetColorHex = targetBox ? targetBox.color : null;

  // Elimination: compute who pressed
  const elimPressedIds = Object.keys(elimPressTimestamps).map(Number);
  // Render Simon config (pre-round)
  const simonConfig = (
    <div className="flex flex-wrap items-center gap-5 py-2.5 px-4 bg-zinc-950/40 border border-zinc-800/60 rounded-xl animate-in fade-in duration-200">
      <div className="flex items-center gap-3">
        <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">{t("simonStepsLabel")}:</span>
        <div className="flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-lg p-0.5">
          <button onClick={() => setSimonStartSteps?.(Math.max(1, simonStartSteps - 1))}
            className="w-6 h-6 rounded-md text-xs font-bold text-zinc-300 hover:text-zinc-100 bg-zinc-800 hover:bg-zinc-700 border border-zinc-750 transition-all duration-150 active:scale-[0.9] flex items-center justify-center cursor-pointer">−</button>
          <span className="text-xs font-mono font-bold text-zinc-200 w-6 text-center">{simonStartSteps}</span>
          <button onClick={() => setSimonStartSteps?.(Math.min(16, simonStartSteps + 1))}
            className="w-6 h-6 rounded-md text-xs font-bold text-zinc-300 hover:text-zinc-100 bg-zinc-800 hover:bg-zinc-700 border border-zinc-750 transition-all duration-150 active:scale-[0.9] flex items-center justify-center cursor-pointer">+</button>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">{t("simonGrowLabel")}:</span>
        <button
          onClick={() => setSimonGrowSteps?.(!simonGrowSteps)}
          className={`w-10 h-5.5 rounded-full transition-colors duration-200 cursor-pointer relative ${simonGrowSteps ? "bg-violet-600 shadow-[0_0_10px_rgba(139,92,246,0.3)]" : "bg-zinc-800 border border-zinc-750"}`}
        >
          <span className={`absolute top-0.5 w-4.5 h-4.5 rounded-full transition-all duration-200 ${simonGrowSteps ? "left-5 bg-white" : "left-0.5 bg-zinc-400"}`} />
        </button>
      </div>
    </div>
  );

  // Whack-a-Mole config
  const moleConfig = (
    <div className="flex flex-wrap items-center gap-5 py-2.5 px-4 bg-zinc-950/40 border border-zinc-800/60 rounded-xl animate-in fade-in duration-200">
      <div className="flex items-center gap-3">
        <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">{t("moleScoreLimitLabel")}:</span>
        <div className="flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-lg p-0.5">
          <button onClick={() => setMoleScoreLimit?.(Math.max(0, moleScoreLimit - 1))}
            className="w-6 h-6 rounded-md text-xs font-bold text-zinc-300 hover:text-zinc-100 bg-zinc-800 hover:bg-zinc-700 border border-zinc-750 transition-all duration-150 active:scale-[0.9] flex items-center justify-center cursor-pointer">−</button>
          <span className="text-xs font-mono font-bold text-zinc-200 w-8 text-center">{moleScoreLimit === 0 ? "∞" : moleScoreLimit}</span>
          <button onClick={() => setMoleScoreLimit?.(moleScoreLimit + 1)}
            className="w-6 h-6 rounded-md text-xs font-bold text-zinc-300 hover:text-zinc-100 bg-zinc-800 hover:bg-zinc-700 border border-zinc-750 transition-all duration-150 active:scale-[0.9] flex items-center justify-center cursor-pointer">+</button>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">{t("moleTimeLimitLabel")}:</span>
        <div className="flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-lg p-0.5">
          <button onClick={() => setMoleTimeLimit?.(Math.max(0, moleTimeLimit - 10))}
            className="w-6 h-6 rounded-md text-xs font-bold text-zinc-300 hover:text-zinc-100 bg-zinc-800 hover:bg-zinc-700 border border-zinc-750 transition-all duration-150 active:scale-[0.9] flex items-center justify-center cursor-pointer">−</button>
          <span className="text-xs font-mono font-bold text-zinc-200 w-8 text-center">{moleTimeLimit === 0 ? "∞" : moleTimeLimit}</span>
          <button onClick={() => setMoleTimeLimit?.(moleTimeLimit + 10)}
            className="w-6 h-6 rounded-md text-xs font-bold text-zinc-300 hover:text-zinc-100 bg-zinc-800 hover:bg-zinc-700 border border-zinc-750 transition-all duration-150 active:scale-[0.9] flex items-center justify-center cursor-pointer">+</button>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">{t("moleIntervalLabel")}:</span>
        <div className="flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-lg p-0.5">
          <button onClick={() => setMoleInterval?.(Math.max(0.5, Number((moleInterval - 0.5).toFixed(1))))}
            className="w-6 h-6 rounded-md text-xs font-bold text-zinc-300 hover:text-zinc-100 bg-zinc-800 hover:bg-zinc-700 border border-zinc-750 transition-all duration-150 active:scale-[0.9] flex items-center justify-center cursor-pointer">−</button>
          <span className="text-xs font-mono font-bold text-zinc-200 w-10 text-center">{moleInterval}s</span>
          <button onClick={() => setMoleInterval?.(Math.min(10.0, Number((moleInterval + 0.5).toFixed(1))))}
            className="w-6 h-6 rounded-md text-xs font-bold text-zinc-300 hover:text-zinc-100 bg-zinc-800 hover:bg-zinc-700 border border-zinc-750 transition-all duration-150 active:scale-[0.9] flex items-center justify-center cursor-pointer">+</button>
        </div>
      </div>
    </div>
  );

  return (
    <section className={`mb-6 glass rounded-2xl p-5 border flex flex-col gap-4 animate-in fade-in slide-in-from-top-4 duration-300 ${themeClass}`}>

      {/* Header row */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className={`w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-850/80 flex items-center justify-center ${cpuTextClass} shadow-inner`}>
            <Cpu className="w-5 h-5 animate-pulse" />
          </div>
          <div className="flex flex-col gap-1">
            <h4 className="font-semibold text-zinc-300 text-xs uppercase tracking-wider">
              {t("roundControl")}
            </h4>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-zinc-500">{t("statusRound")}:</span>
              {/* Status badge */}
              {roundStatus === RoundStatus.Waiting ? (
                <span className="flex items-center gap-1.5 text-xs text-yellow-400 font-semibold bg-yellow-500/5 px-2 py-0.5 rounded-md border border-yellow-500/10">
                  <span className="w-1.5 h-1.5 rounded-full bg-yellow-400 animate-ping" />
                  <span className="uppercase tracking-wider">{t("statusWaiting")}</span>
                </span>
              ) : roundStatus === RoundStatus.Active ? (
                <span className={`flex items-center gap-1.5 text-xs font-semibold bg-opacity-5 px-2 py-0.5 rounded-md border ${cpuTextClass}`}>
                  <span className="w-1.5 h-1.5 rounded-full animate-ping" style={{ backgroundColor: "currentColor" }} />
                  <span className="uppercase tracking-wider">{t("statusActive")}</span>
                  {mode === OperatingMode.PressAll && (
                    <span className="text-[10px] opacity-85">({lockedBoxesCount}/{boxes.length})</span>
                  )}
                </span>
              ) : roundStatus === RoundStatus.Checking ? (
                <span className="flex items-center gap-1.5 text-xs text-amber-400 font-semibold bg-amber-500/5 px-2 py-0.5 rounded-md border border-amber-500/10">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                  <span className="uppercase tracking-wider">{t("statusChecking")}</span>
                  {winnerId !== null && <span className="text-[10px]">({t("winnerLabel")}: #{winnerId})</span>}
                </span>
              ) : roundStatus === RoundStatus.Finished || roundStatus === RoundStatus.AllPressed ? (
                <span className="text-xs text-zinc-400 font-semibold bg-zinc-900 px-2 py-0.5 rounded-md border border-zinc-800 uppercase tracking-wider">
                  {roundStatus === RoundStatus.AllPressed ? t("statusAllPressed") : t("statusFinished")}
                </span>
              ) : (
                <span className="text-xs text-zinc-500 bg-zinc-900/40 px-2 py-0.5 rounded-md border border-zinc-900/60 uppercase tracking-wider">
                  {t("statusIdle")}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-3">
          {/* First Win mode buttons */}
          {isFirstWin && roundStatus === RoundStatus.Checking && (
            <>
              <button onClick={successRound} className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs py-2 px-4 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
                <Check className="w-3.5 h-3.5" />{t("success")}
              </button>
              <button onClick={skipRound} className="flex items-center gap-1.5 bg-amber-600/20 hover:bg-amber-650/40 border border-amber-500/30 text-amber-400 font-semibold text-xs py-2 px-4 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
                <SkipForward className="w-3.5 h-3.5" />{t("skip")}
              </button>
              <button onClick={startRound} className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 font-semibold text-xs py-2 px-4 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
                <RotateCcw className="w-3.5 h-3.5" />{t("restartRound")}
              </button>
            </>
          )}
          {isFirstWin && roundStatus !== RoundStatus.Checking && (
            <button onClick={startRound} className="flex items-center gap-1.5 bg-green-600 hover:bg-green-500 text-white font-semibold text-xs py-2 px-5 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <Play className="w-3.5 h-3.5" />{t("startRound")}
            </button>
          )}

          {/* Color Match mode buttons */}
          {isColorMatch && (roundStatus === RoundStatus.Active ? (
            <button onClick={resetRound} className="flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs py-2 px-5 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <RotateCcw className="w-3.5 h-3.5" />{t("restartRound")}
            </button>
          ) : (
            <button onClick={startRound} className="flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs py-2 px-5 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <Play className="w-3.5 h-3.5" />{t("startRound")}
            </button>
          ))}

          {/* Press All mode buttons */}
          {mode === OperatingMode.PressAll && (roundStatus === RoundStatus.Active ? (
            <button onClick={resetRound} className="flex items-center gap-1.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs py-2 px-5 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <RotateCcw className="w-3.5 h-3.5" />{t("restartRound")}
            </button>
          ) : (
            <button onClick={startRound} className="flex items-center gap-1.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs py-2 px-5 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <Play className="w-3.5 h-3.5" />{t("startRound")}
            </button>
          ))}

          {/* Simon Says buttons */}
          {isSimon && simonPhase === "idle" && (
            <button onClick={startSimonRound} className="flex items-center gap-1.5 bg-violet-600 hover:bg-violet-500 text-white font-semibold text-xs py-2 px-5 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <Play className="w-3.5 h-3.5" />{t("startRound")}
            </button>
          )}
          {isSimon && simonPhase === "playback" && (
            <button onClick={simonAdvance} className="flex items-center gap-1.5 bg-violet-600 hover:bg-violet-500 text-white font-semibold text-xs py-2 px-5 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <ChevronRight className="w-3.5 h-3.5" />{t("simonNextStepBtn")}
            </button>
          )}
          {isSimon && simonPhase === "player" && (
            <button onClick={resetSimonRound} className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 font-semibold text-xs py-2 px-4 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <RotateCcw className="w-3.5 h-3.5" />{t("resetRound")}
            </button>
          )}
          {isSimon && roundStatus === RoundStatus.Finished && (
            <>
              {roundResult === "SUCCESS" ? (
                <button onClick={startSimonRound} className="flex items-center gap-1.5 bg-violet-600 hover:bg-violet-500 text-white font-semibold text-xs py-2 px-4 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
                  <ChevronRight className="w-3.5 h-3.5" />{language === "ru" ? "Следующий раунд" : "Next Round"}
                </button>
              ) : (
                <button onClick={resetSimonRound} className="flex items-center gap-1.5 bg-zinc-850 hover:bg-zinc-800 text-zinc-300 border border-zinc-750 font-semibold text-xs py-2 px-4 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
                  <RotateCcw className="w-3.5 h-3.5" />{language === "ru" ? "Повторить раунд" : "Retry Round"}
                </button>
              )}
            </>
          )}

          {/* Hot Potato buttons */}
          {isHotPotato && (roundStatus === RoundStatus.Idle || roundStatus === RoundStatus.Finished) && (
            <button onClick={startRound} className="flex items-center gap-1.5 bg-orange-600 hover:bg-orange-500 text-white font-semibold text-xs py-2 px-5 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <Play className="w-3.5 h-3.5" />{t("startRound")}
            </button>
          )}
          {isHotPotato && roundStatus === RoundStatus.Active && (
            <button onClick={resetRound} className="flex items-center gap-1.5 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 border border-zinc-650 font-semibold text-xs py-2 px-4 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <RotateCcw className="w-3.5 h-3.5" />{t("restartRound")}
            </button>
          )}

          {/* Fastest Finger buttons */}
          {isFastestFinger && (ffPhase === "idle" || ffPhase === "finished") && (
            <button onClick={startFastestFinger} className="flex items-center gap-1.5 bg-yellow-600 hover:bg-yellow-500 text-zinc-950 font-bold text-xs py-2 px-5 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <Play className="w-3.5 h-3.5" />{t("startRound")}
            </button>
          )}
          {isFastestFinger && (ffPhase === "waiting" || ffPhase === "active") && (
            <button onClick={resetRound} className="flex items-center gap-1.5 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 border border-zinc-650 font-semibold text-xs py-2 px-4 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <RotateCcw className="w-3.5 h-3.5" />{t("restartRound")}
            </button>
          )}

          {/* Whack-a-Mole buttons */}
          {isWhackMole && roundStatus !== RoundStatus.Active && (
            <button onClick={startWhackMole} className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs py-2 px-5 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <Play className="w-3.5 h-3.5" />{t("startRound")}
            </button>
          )}
          {isWhackMole && roundStatus === RoundStatus.Active && (
            <button onClick={resetRound} className="flex items-center gap-1.5 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 border border-zinc-650 font-semibold text-xs py-2 px-4 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <RotateCcw className="w-3.5 h-3.5" />{t("restartRound")}
            </button>
          )}

          {/* Elimination buttons */}
          {isElimination && roundStatus !== RoundStatus.Active && roundStatus !== RoundStatus.AllPressed && (
            <button onClick={startRound} className="flex items-center gap-1.5 bg-red-600 hover:bg-red-500 text-white font-semibold text-xs py-2 px-5 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <Play className="w-3.5 h-3.5" />{t("startRound")}
            </button>
          )}
          {isElimination && roundStatus === RoundStatus.AllPressed && (
            <>
              <button onClick={elimEvaluate} className="flex items-center gap-1.5 bg-red-600 hover:bg-red-500 text-white font-semibold text-xs py-2 px-4 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
                <Zap className="w-3.5 h-3.5" />{t("elimEvaluateBtn")}
              </button>
            </>
          )}
          {isElimination && roundStatus === RoundStatus.Finished && elimWinnerId == null && (
            <button onClick={elimStartNextRound} className="flex items-center gap-1.5 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 border border-zinc-650 font-semibold text-xs py-2 px-4 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <ChevronRight className="w-3.5 h-3.5" />{t("elimNextRoundBtn")}
            </button>
          )}
          {isElimination && roundStatus === RoundStatus.Active && (
            <button onClick={resetRound} className="flex items-center gap-1.5 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 border border-zinc-650 font-semibold text-xs py-2 px-4 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer">
              <RotateCcw className="w-3.5 h-3.5" />{t("restartRound")}
            </button>
          )}

          {/* Global Reset Game button */}
          {resetGame && (
            (roundStatus !== RoundStatus.Idle || 
             (isSimon && simonRound > 0) || 
             (isElimination && elimRound > 0) || 
             (isWhackMole && (moleScore > 0 || moleMisses > 0))) && (
              <button 
                onClick={resetGame} 
                className="flex items-center gap-1.5 bg-red-950/20 hover:bg-red-900/30 border border-red-900/50 text-red-400 font-semibold text-xs py-2 px-4 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer shadow shadow-black/10"
              >
                <RotateCcw className="w-3.5 h-3.5" />{t("resetGame")}
              </button>
            )
          )}
        </div>
      </div>

      {/* ── Mode-specific inline panels ── */}

      {/* Color Match: target + result */}
      {isColorMatch && targetColorHex && roundStatus === RoundStatus.Active && (
        <div className="flex flex-col gap-2 mt-1 animate-in zoom-in duration-300">
          <div className="flex items-center gap-3 bg-zinc-900/60 border border-zinc-850/80 px-4 py-2 rounded-xl">
            <div className="w-5 h-5 rounded-full border border-white/20 shadow-lg animate-pulse" style={{ backgroundColor: targetColorHex }} />
            <div className="flex flex-col">
              <span className="text-[9px] text-zinc-500 uppercase tracking-wider font-bold">{t("targetColorLabel")}</span>
              <span className="text-xs font-bold text-zinc-200">{getColorName(targetColorHex, language)}</span>
            </div>
          </div>
          {targetBox && (
            <div className="p-2.5 bg-zinc-900/30 border border-zinc-800/80 rounded-xl flex items-center justify-between backdrop-blur-md">
              <span className="text-[9px] uppercase tracking-wider text-zinc-500 font-bold">{t("targetBoxLabel")}:</span>
              <span className="px-2 py-0.5 rounded-lg border text-[10px] font-mono font-bold bg-zinc-900 border-zinc-800 text-zinc-200 flex items-center gap-1.5">
                <span 
                  style={{ backgroundColor: targetBox.color && targetBox.color !== "#000000" ? targetBox.color : "#7c3aed" }} 
                  className="w-1.5 h-1.5 rounded-full" 
                />
                {targetBox.name}
              </span>
            </div>
          )}
        </div>
      )}
      {isColorMatch && roundStatus === RoundStatus.Finished && (
        <div className="animate-in slide-in-from-left duration-300">
          {roundResult === "SUCCESS" ? (
            <span className="text-emerald-400 font-bold text-xs bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20">🎉 {t("correctButtonPressed")}</span>
          ) : (
            <span className="text-red-400 font-bold text-xs bg-red-500/10 px-3 py-1.5 rounded-lg border border-red-500/20">❌ {t("wrongButtonPressed")}</span>
          )}
        </div>
      )}

      {/* Simon Says panel */}
      {isSimon && simonPhase === "idle" && simonRound === 0 && simonConfig}
      {isSimon && simonPhase === "playback" && (
        <div className="flex flex-col gap-2 mt-2 animate-in fade-in duration-300">
          <div className="flex flex-wrap items-center justify-between">
            <span className="text-xs text-violet-300 font-semibold animate-pulse">{t("simonPlaybackLabel")}</span>
            <span className="text-[10px] text-zinc-500 font-mono">{simonCurrentStep} / {simonSequence.length}</span>
          </div>
          <div className="w-full h-2 bg-zinc-950 rounded-full overflow-hidden border border-zinc-900 p-0.5">
            <div 
              style={{ 
                width: `${(simonCurrentStep / Math.max(simonSequence.length, 1)) * 100}%`
              }} 
              className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500 rounded-full transition-all duration-300"
            />
          </div>
          {simonSequence.length > 0 && (
            <div className="mt-1 p-2.5 bg-zinc-900/30 border border-zinc-800/80 rounded-xl flex flex-col gap-1 backdrop-blur-md animate-fade-in">
              <span className="text-[9px] uppercase tracking-wider text-zinc-500 font-bold">{t("simonExpectedSequence")}</span>
              <div className="flex flex-wrap items-center gap-1">
                {simonSequence.map((boxId, index) => {
                  const box = boxes.find(b => b.id === boxId);
                  const isCurrent = index === simonCurrentStep;
                  return (
                    <div key={index} className="flex items-center gap-1">
                      {index > 0 && <span className="text-zinc-650 font-bold font-mono">→</span>}
                      <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono font-bold transition-all duration-200 bg-zinc-900 border-zinc-800 text-zinc-200 flex items-center gap-1.5 ${
                        isCurrent ? "ring-1 ring-violet-500/50 scale-[1.03]" : "opacity-60"
                      }`}>
                        <span 
                          style={{ backgroundColor: box?.color && box.color !== "#000000" ? box.color : "#7c3aed" }} 
                          className="w-1.5 h-1.5 rounded-full" 
                        />
                        {box?.name || `Box ${boxId}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
      {isSimon && simonPhase === "player" && (
        <div className="flex flex-col gap-2 mt-2 animate-in fade-in duration-300">
          <div className="flex flex-wrap items-center justify-between">
            <span className="text-xs text-emerald-300 font-semibold">{t("simonPlayerLabel")}</span>
            <span className="text-[10px] text-zinc-500 font-mono">{simonCurrentStep} / {simonSequence.length}</span>
          </div>
          <div className="w-full h-2 bg-zinc-950 rounded-full overflow-hidden border border-zinc-900 p-0.5">
            <div 
              style={{ 
                width: `${(simonCurrentStep / Math.max(simonSequence.length, 1)) * 100}%`
              }} 
              className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-300"
            />
          </div>
          {simonSequence.length > 0 && (
            <div className="mt-1 p-2.5 bg-zinc-900/30 border border-zinc-800/80 rounded-xl flex flex-col gap-1 backdrop-blur-md animate-fade-in">
              <span className="text-[9px] uppercase tracking-wider text-zinc-500 font-bold">{t("simonExpectedSequence")}</span>
              <div className="flex flex-wrap items-center gap-1">
                {simonSequence.map((boxId, index) => {
                  const box = boxes.find(b => b.id === boxId);
                  const isCurrent = index === simonCurrentStep;
                  return (
                    <div key={index} className="flex items-center gap-1">
                      {index > 0 && <span className="text-zinc-650 font-bold font-mono">→</span>}
                      <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono font-bold transition-all duration-200 bg-zinc-900 border-zinc-800 text-zinc-200 flex items-center gap-1.5 ${
                        isCurrent ? "ring-1 ring-violet-500/50 scale-[1.03]" : "opacity-60"
                      }`}>
                        <span 
                          style={{ backgroundColor: box?.color && box.color !== "#000000" ? box.color : "#7c3aed" }} 
                          className="w-1.5 h-1.5 rounded-full" 
                        />
                        {box?.name || `Box ${boxId}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
      {isSimon && roundStatus === RoundStatus.Finished && (
        <div className="animate-in zoom-in duration-300">
          {roundResult === "FAILED"
            ? <span className="text-red-400 text-xs bg-red-500/10 px-3 py-1.5 rounded-lg border border-red-500/20">❌ {t("wrongButtonPressed")}</span>
            : <span className="text-emerald-400 text-xs bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20">🎉 {t("correctButtonPressed")}</span>
          }
        </div>
      )}
      {isSimon && simonRound > 0 && simonPhase === "idle" && (
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-zinc-500">{t("simonRoundLabel")} {simonRound}</span>
          {simonConfig}
        </div>
      )}

      {isHotPotato && roundStatus === RoundStatus.Active && (
        <div className="flex flex-col gap-2 mt-1 animate-in fade-in duration-300">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-orange-400 animate-pulse" />
            <span className="text-xs text-orange-300">{t("hotPotatoInfo")}</span>
          </div>
          {hotBoxId !== null && (
            <div className="p-2.5 bg-orange-950/10 border border-orange-900/30 rounded-xl flex items-center justify-between backdrop-blur-md">
              <span className="text-[9px] uppercase tracking-wider text-orange-500/80 font-bold">{t("secretHotPotato")}:</span>
              <span className="px-2 py-0.5 rounded-lg border text-[10px] font-mono font-bold bg-zinc-900 border-zinc-800 text-zinc-200 flex items-center gap-1.5">
                <span 
                  style={{ backgroundColor: boxes.find(b => b.id === hotBoxId)?.color && boxes.find(b => b.id === hotBoxId)?.color !== "#000000" ? boxes.find(b => b.id === hotBoxId)?.color : "#f97316" }} 
                  className="w-1.5 h-1.5 rounded-full animate-pulse" 
                />
                {boxes.find(b => b.id === hotBoxId)?.name || `Box ${hotBoxId}`}
              </span>
            </div>
          )}
        </div>
      )}
      {isHotPotato && roundStatus === RoundStatus.Finished && (
        <div className="animate-in zoom-in duration-300">
          {winnerId !== null
            ? <span className="text-emerald-400 text-xs bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20">🎉 {t("hotPotatoWin")}</span>
            : <span className="text-red-400 text-xs bg-red-500/10 px-3 py-1.5 rounded-lg border border-red-500/20">🔥 {t("hotPotatoLose")}</span>
          }
        </div>
      )}

      {/* Fastest Finger panel */}
      {isFastestFinger && ffPhase === "idle" && (
        <div className="text-[10px] text-zinc-500">{t("modeFastestFingerDesc")}</div>
      )}
      {isFastestFinger && ffPhase === "waiting" && (
        <div className="flex items-center gap-3 animate-in fade-in duration-200">
          <div className="w-8 h-8 rounded-full bg-yellow-500/10 border-2 border-yellow-500/40 flex items-center justify-center animate-pulse">
            <Timer className="w-4 h-4 text-yellow-400" />
          </div>
          <span className="text-sm font-bold text-yellow-300 animate-pulse">{t("ffGetReady")}</span>
          {ffDisqualified.length > 0 && (
            <span className="text-xs text-red-400 ml-2">{t("ffDisqualifiedLabel")}: #{ffDisqualified.join(", #")}</span>
          )}
        </div>
      )}
      {isFastestFinger && ffPhase === "active" && (
        <div className="flex items-center gap-3 animate-in zoom-in duration-150">
          <div className="w-8 h-8 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center">
            <Zap className="w-4 h-4 text-emerald-400" />
          </div>
          <span className="text-xl font-black text-emerald-300 tracking-widest animate-bounce">{t("ffGo")}</span>
        </div>
      )}
      {isFastestFinger && roundStatus === RoundStatus.Finished && (
        <div className="flex flex-wrap items-center gap-3 animate-in zoom-in duration-200">
          <span className="text-emerald-400 font-bold text-xs bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20">
            ⚡ {t("ffWinnerLabel")} #{winnerId}
          </span>
          {ffReactionMs !== null && (
            <span className="text-xs text-zinc-400">{t("ffReactionLabel")}: <span className="font-bold text-yellow-300">{ffReactionMs}ms</span></span>
          )}
          {ffDisqualified.length > 0 && (
            <span className="text-xs text-red-400">{t("ffDisqualifiedLabel")}: #{ffDisqualified.join(", #")}</span>
          )}
        </div>
      )}

      {/* Whack-a-Mole panel */}
      {isWhackMole && (
        <div className="flex flex-col gap-3">
          <div className={roundStatus === RoundStatus.Active ? "opacity-40 pointer-events-none" : ""}>
            {moleConfig}
          </div>
          {roundStatus === RoundStatus.Active && (
            <div className="flex flex-wrap items-center gap-4 animate-in fade-in duration-300">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-zinc-500 uppercase">{t("moleScoreLabel")}:</span>
                <span className="text-lg font-black text-emerald-400">{moleScore}</span>
                {moleScoreLimit > 0 && <span className="text-xs text-zinc-600">/{moleScoreLimit}</span>}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-zinc-500 uppercase">{t("moleMissLabel")}:</span>
                <span className="text-lg font-black text-red-400">{moleMisses}</span>
              </div>
              {moleTimeLimit > 0 && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-zinc-500 uppercase">{t("moleTimeLabel")}:</span>
                  <span className={`text-lg font-black ${moleTimeRemaining <= 10 ? "text-red-400 animate-pulse" : "text-yellow-400"}`}>{moleTimeRemaining}s</span>
                </div>
              )}
              {moleBoxId !== null && (
                <div className="flex items-center gap-2 px-2.5 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-xl animate-pulse">
                  <span className="text-[9px] uppercase tracking-wider text-emerald-400/80 font-bold">Active Mole:</span>
                  <span className="px-2 py-0.5 rounded-lg border text-[10px] font-mono font-bold bg-zinc-900 border-zinc-800 text-zinc-200 flex items-center gap-1.5">
                    <span 
                      style={{ backgroundColor: boxes.find(b => b.id === moleBoxId)?.color && boxes.find(b => b.id === moleBoxId)?.color !== "#000000" ? boxes.find(b => b.id === moleBoxId)?.color : "#10b981" }} 
                      className="w-1.5 h-1.5 rounded-full" 
                    />
                    {boxes.find(b => b.id === moleBoxId)?.name || `Box ${moleBoxId}`}
                  </span>
                </div>
              )}
            </div>
          )}
          {roundStatus === RoundStatus.Finished && (
            <div className="flex items-center gap-2 animate-in zoom-in duration-200">
              <span className="text-emerald-400 font-bold text-xs bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20">
                🎯 {t("moleScoreLabel")}: {moleScore}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Elimination panel */}
      {isElimination && roundStatus === RoundStatus.Active && (
        <div className="animate-in fade-in duration-300">
          <div className="text-[10px] text-zinc-500 mb-2">{t("elimRoundLabel")} {elimRound} • {t("elimWaitingPress")}</div>
          <div className="flex flex-wrap gap-2">
            {boxes.filter(b => !elimEliminatedIds.includes(b.id)).map(b => {
              const pressed = elimPressedIds.includes(b.id);
              return (
                <span key={b.id} className={`text-xs px-2 py-0.5 rounded-md border font-mono ${pressed ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/20" : "text-zinc-500 bg-zinc-900/40 border-zinc-700"}`}>
                  #{b.id} {pressed ? "✓" : "…"}
                </span>
              );
            })}
          </div>
        </div>
      )}
      {isElimination && roundStatus === RoundStatus.AllPressed && (
        <div className="animate-in fade-in duration-200">
          <div className="text-[10px] text-zinc-500 mb-2">{t("elimPressOrder")}:</div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(elimPressTimestamps)
              .sort(([, a], [, b]) => a - b)
              .map(([id], i) => (
                <span key={id} className={`text-xs px-2 py-0.5 rounded-md border font-mono ${i === Object.keys(elimPressTimestamps).length - 1 ? "text-red-400 bg-red-500/10 border-red-500/20" : "text-emerald-400 bg-emerald-500/10 border-emerald-500/20"}`}>
                  {i + 1}. #{id}
                </span>
              ))}
          </div>
        </div>
      )}
      {isElimination && elimEliminatedIds.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <span className="text-[10px] text-zinc-500 uppercase">{t("elimEliminatedLabel")}:</span>
          {elimEliminatedIds.map(id => (
            <span key={id} className="text-xs px-2 py-0.5 rounded-md border text-red-400 bg-red-500/10 border-red-500/20 font-mono line-through">#{id}</span>
          ))}
        </div>
      )}
      {isElimination && roundStatus === RoundStatus.Finished && winnerId !== null && (
        <div className="animate-in zoom-in duration-200">
          <span className="text-emerald-400 font-bold text-xs bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20">
            🏆 {t("elimWinnerLabel")} #{winnerId}
          </span>
        </div>
      )}
    </section>
  );
}
