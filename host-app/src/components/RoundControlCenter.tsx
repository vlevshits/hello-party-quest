import { Cpu, Play, Check, SkipForward, RotateCcw } from "lucide-react";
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
  t: (key: any) => string;
  targetBoxId: number | null;
  roundResult: "SUCCESS" | "FAILED" | null;
  language: "en" | "ru";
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
  mode,
  roundStatus,
  winnerId,
  boxes,
  startRound,
  successRound,
  skipRound,
  resetRound,
  t,
  targetBoxId,
  roundResult,
  language,
}: RoundControlCenterProps) {
  if (mode === OperatingMode.Simple) return null;

  const lockedBoxesCount = boxes.filter((b) => b.isLocked).length;
  const isFirstWin = mode === OperatingMode.FirstWin;
  const isColorMatch = mode === OperatingMode.ColorMatch;

  let containerClass = "mb-6 glass rounded-2xl p-5 border flex flex-col md:flex-row justify-between items-center gap-4 animate-in fade-in slide-in-from-top-4 duration-300 ";
  if (isFirstWin) {
    containerClass += "border-green-800/30 bg-green-950/5 shadow-[0_0_15px_rgba(34,197,94,0.03)]";
  } else if (isColorMatch) {
    if (roundStatus === RoundStatus.Finished) {
      if (roundResult === "SUCCESS") {
        containerClass += "border-emerald-800/30 bg-emerald-950/5 shadow-[0_0_15px_rgba(16,185,129,0.03)]";
      } else {
        containerClass += "border-red-800/30 bg-red-950/5 shadow-[0_0_15px_rgba(239,68,68,0.03)]";
      }
    } else {
      containerClass += "border-amber-850/30 bg-amber-950/5 shadow-[0_0_15px_rgba(245,158,11,0.03)]";
    }
  } else {
    containerClass += "border-sky-850/30 bg-sky-950/5 shadow-[0_0_15px_rgba(14,165,233,0.03)]";
  }

  const cpuTextClass = isFirstWin ? "text-green-400" : isColorMatch ? "text-amber-400" : "text-sky-400";

  const targetBox = targetBoxId !== null ? boxes.find((b) => b.id === targetBoxId) : null;
  const targetColorHex = targetBox ? targetBox.color : null;

  return (
    <section className={containerClass}>
      <div className="flex flex-col md:flex-row items-start md:items-center gap-4 w-full md:w-auto">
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
              {isFirstWin ? (
                roundStatus === RoundStatus.Active ? (
                  <span className="flex items-center gap-1.5 text-xs text-green-400 font-semibold bg-green-500/5 px-2 py-0.5 rounded-md border border-green-500/10">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-ping" />
                    <span className="uppercase tracking-wider">{t("statusActive")}</span>
                  </span>
                ) : roundStatus === RoundStatus.Checking ? (
                  <span className="flex items-center gap-1.5 text-xs text-amber-400 font-semibold bg-amber-500/5 px-2 py-0.5 rounded-md border border-amber-500/10">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                    <span className="uppercase tracking-wider">{t("statusChecking")}</span>
                    <span className="text-[10px] text-amber-400/85">({t("winnerLabel")}: #{winnerId})</span>
                  </span>
                ) : roundStatus === RoundStatus.Finished ? (
                  <span className="text-xs text-zinc-400 font-semibold bg-zinc-900 px-2 py-0.5 rounded-md border border-zinc-800">
                    <span className="uppercase tracking-wider">{t("statusFinished")}</span>
                  </span>
                ) : (
                  <span className="text-xs text-zinc-500 bg-zinc-900/40 px-2 py-0.5 rounded-md border border-zinc-900/60">
                    <span className="uppercase tracking-wider">{t("statusIdle")}</span>
                  </span>
                )
              ) : isColorMatch ? (
                roundStatus === RoundStatus.Active ? (
                  <span className="flex items-center gap-1.5 text-xs text-amber-400 font-semibold bg-amber-500/5 px-2 py-0.5 rounded-md border border-amber-500/10">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
                    <span className="uppercase tracking-wider">{t("statusActive")}</span>
                  </span>
                ) : roundStatus === RoundStatus.Finished ? (
                  roundResult === "SUCCESS" ? (
                    <span className="text-xs text-emerald-400 font-semibold bg-emerald-500/5 px-2 py-0.5 rounded-md border border-emerald-500/10">
                      <span className="uppercase tracking-wider">{t("statusSuccess")}</span>
                    </span>
                  ) : (
                    <span className="text-xs text-red-400 font-semibold bg-red-500/5 px-2 py-0.5 rounded-md border border-red-500/10">
                      <span className="uppercase tracking-wider">{t("statusFailed")}</span>
                    </span>
                  )
                ) : (
                  <span className="text-xs text-zinc-500 font-semibold bg-zinc-900/40 px-2 py-0.5 rounded-md border border-zinc-900/60">
                    <span className="uppercase tracking-wider">{t("statusIdle")}</span>
                  </span>
                )
              ) : (
                roundStatus === RoundStatus.Finished || roundStatus === RoundStatus.AllPressed ? (
                  <span className="text-xs text-emerald-400 font-semibold bg-emerald-500/5 px-2 py-0.5 rounded-md border border-emerald-500/10">
                    <span className="uppercase tracking-wider">{t("statusAllPressed")}</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-xs text-sky-400 font-semibold bg-sky-500/5 px-2 py-0.5 rounded-md border border-sky-500/10">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-ping" />
                    <span className="uppercase tracking-wider">{t("statusActive")}</span>
                    <span className="text-[10px] text-sky-400/85">({lockedBoxesCount} / {boxes.length} {t("locked").toLowerCase()})</span>
                  </span>
                )
              )}
            </div>
          </div>
        </div>

        {/* Render Target Color details in Color Match Mode */}
        {isColorMatch && targetColorHex && roundStatus === RoundStatus.Active && (
          <div className="flex items-center gap-3 bg-zinc-900/60 border border-zinc-850/80 px-4 py-2 rounded-xl shrink-0 animate-in zoom-in duration-300">
            <div 
              className="w-5 h-5 rounded-full border border-white/20 shadow-lg animate-pulse"
              style={{ backgroundColor: targetColorHex }}
            />
            <div className="flex flex-col">
              <span className="text-[9px] text-zinc-500 uppercase tracking-wider font-bold">{t("targetColorLabel")}</span>
              <span className="text-xs font-bold text-zinc-200 tracking-tight">{getColorName(targetColorHex, language)}</span>
            </div>
          </div>
        )}

        {/* Render Win/Loss messages in Color Match Mode */}
        {isColorMatch && roundStatus === RoundStatus.Finished && (
          <div className="flex items-center gap-2 shrink-0 animate-in slide-in-from-left duration-300">
            {roundResult === "SUCCESS" ? (
              <span className="text-emerald-400 font-bold text-xs bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20">
                🎉 {t("correctButtonPressed")}
              </span>
            ) : (
              <span className="text-red-400 font-bold text-xs bg-red-500/10 px-3 py-1.5 rounded-lg border border-red-500/20">
                ❌ {t("wrongButtonPressed")}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 w-full md:w-auto justify-end">
        {isFirstWin ? (
          roundStatus === RoundStatus.Checking ? (
            <>
              <button
                onClick={successRound}
                className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-semibold text-xs py-2 px-4 rounded-xl shadow-lg shadow-emerald-600/10 transition-colors cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {t("success")}
              </button>
              <button
                onClick={skipRound}
                className="flex items-center gap-1.5 bg-amber-600/20 hover:bg-amber-650/40 border border-amber-500/30 text-amber-400 font-semibold text-xs py-2 px-4 rounded-xl transition-colors cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
                {t("skip")}
              </button>
              <button
                onClick={startRound}
                className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 font-semibold text-xs py-2 px-4 rounded-xl transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {t("restartRound")}
              </button>
            </>
          ) : (
            <button
              onClick={startRound}
              className="flex items-center gap-1.5 bg-green-600 hover:bg-green-500 active:bg-green-700 text-white font-semibold text-xs py-2 px-5 rounded-xl shadow-lg shadow-green-600/10 transition-all cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {t("startRound")}
            </button>
          )
        ) : isColorMatch ? (
          roundStatus === RoundStatus.Active ? (
            <button
              onClick={resetRound}
              className="flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 active:bg-amber-700 text-white font-semibold text-xs py-2 px-5 rounded-xl shadow-lg shadow-amber-600/10 transition-all cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t("restartRound")}
            </button>
          ) : (
            <button
              onClick={startRound}
              className="flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 active:bg-amber-700 text-white font-semibold text-xs py-2 px-5 rounded-xl shadow-lg shadow-amber-600/10 transition-all cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {t("startRound")}
            </button>
          )
        ) : (
          roundStatus === RoundStatus.Active ? (
            <button
              onClick={resetRound}
              className="flex items-center gap-1.5 bg-sky-600 hover:bg-sky-500 active:bg-sky-700 text-white font-semibold text-xs py-2 px-5 rounded-xl shadow-lg shadow-sky-600/10 transition-all cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t("restartRound")}
            </button>
          ) : (
            <button
              onClick={startRound}
              className="flex items-center gap-1.5 bg-sky-600 hover:bg-sky-500 active:bg-sky-700 text-white font-semibold text-xs py-2 px-5 rounded-xl shadow-lg shadow-sky-600/10 transition-all cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {t("startRound")}
            </button>
          )
        )}
      </div>
    </section>
  );
}
