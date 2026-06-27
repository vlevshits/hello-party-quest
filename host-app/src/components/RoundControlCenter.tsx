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
}: RoundControlCenterProps) {
  if (mode === OperatingMode.Simple) return null;

  const lockedBoxesCount = boxes.filter((b) => b.isLocked).length;
  const isFirstWin = mode === OperatingMode.FirstWin;

  const containerClass = isFirstWin
    ? "mb-6 glass rounded-2xl p-5 border border-green-800/30 bg-green-950/5 shadow-[0_0_15px_rgba(34,197,94,0.03)] flex flex-col md:flex-row justify-between items-center gap-4 animate-in fade-in slide-in-from-top-4 duration-300"
    : "mb-6 glass rounded-2xl p-5 border border-sky-850/30 bg-sky-950/5 shadow-[0_0_15px_rgba(14,165,233,0.03)] flex flex-col md:flex-row justify-between items-center gap-4 animate-in fade-in slide-in-from-top-4 duration-300";

  const cpuTextClass = isFirstWin ? "text-green-400" : "text-sky-400";

  return (
    <section className={containerClass}>
      <div className="flex items-center gap-4 w-full md:w-auto">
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
