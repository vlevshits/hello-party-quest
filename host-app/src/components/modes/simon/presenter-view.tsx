import { CheckCircle2, XCircle, Target } from "lucide-react";
import { ButtonBox, RoundStatus } from "../../../modes/types";

interface SimonPresenterViewProps {
  roundStatus: RoundStatus;
  roundResult: "SUCCESS" | "FAILED" | null;
  simonSequence: number[];
  simonCurrentStep: number;
  simonPhase: "idle" | "playback" | "player";
  simonRound: number;
  boxes: ButtonBox[];
  t: (key: any) => string;
}

export function SimonPresenterView({
  roundStatus,
  roundResult,
  simonSequence,
  simonCurrentStep,
  simonPhase,
  simonRound,
  boxes,
  t,
}: SimonPresenterViewProps) {
  if (roundStatus === RoundStatus.Finished) {
    const success = roundResult === "SUCCESS";
    return (
      <div className="flex flex-col items-center animate-in zoom-in duration-300">
        <div
          className={`w-32 h-32 rounded-full flex items-center justify-center border-4 border-white/20 shadow-2xl mb-6 ${
            success ? "bg-emerald-500 shadow-emerald-500/20" : "bg-red-500 shadow-red-500/20"
          }`}
        >
          {success ? <CheckCircle2 className="w-16 h-16 text-zinc-950" /> : <XCircle className="w-16 h-16 text-zinc-950" />}
        </div>
        <h1
          className={`text-4xl md:text-6xl font-black tracking-wide uppercase ${
            success ? "text-emerald-400" : "text-red-400"
          }`}
        >
          {success ? t("statusSuccess") : t("statusFailed")}
        </h1>
        <p className="text-zinc-400 text-sm mt-3 uppercase tracking-wider">
          {t("simonRoundLabel")} {simonRound} {success ? `${t("projectorCompleted")}!` : t("projectorFailed")}
        </p>
      </div>
    );
  }

  if (roundStatus === RoundStatus.Active) {
    const isPlayback = simonPhase === "playback";
    return (
      <div className="flex flex-col items-center w-full max-w-2xl">
        <div className="text-center mb-8">
          <span className="text-zinc-500 text-xs font-black tracking-widest uppercase">
            {t("simonRoundLabel")} {simonRound}
          </span>
          <h2
            className={`text-3xl font-black mt-2 tracking-wide uppercase ${
              isPlayback ? "text-violet-400 animate-pulse" : "text-amber-400"
            }`}
          >
            {isPlayback ? t("simonPlaybackLabel") : t("simonPlayerLabel")}
          </h2>
        </div>

        <div className="w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-8 flex flex-col items-center">
          <div className="flex justify-between w-full text-xs font-mono text-zinc-500 mb-3 px-2">
            <span>{t("progress").toUpperCase()}</span>
            <span>
              {simonCurrentStep} / {simonSequence.length}
            </span>
          </div>
          <div className="w-full h-4 bg-zinc-950 rounded-full overflow-hidden border border-zinc-900 p-0.5">
            <div
              style={{
                width: `${(simonCurrentStep / Math.max(simonSequence.length, 1)) * 100}%`,
                backgroundImage: "linear-gradient(to right, #8b5cf6, #d946ef)",
              }}
              className="h-full rounded-full transition-all duration-300 shadow-md shadow-violet-500/25"
            />
          </div>
        </div>

        <div className="flex justify-center gap-4 mt-8">
          {boxes.map((box) => {
            const isActivePlayback = isPlayback && simonSequence[simonCurrentStep] === box.id;
            return (
              <div
                key={box.id}
                style={{
                  backgroundColor: isActivePlayback ? box.color : "#1f1f23",
                  boxShadow: isActivePlayback ? `0 0 20px ${box.color}` : "none",
                  borderColor: isActivePlayback ? "white" : "rgba(39, 39, 42, 0.4)",
                }}
                className="w-12 h-12 rounded-xl border-2 transition-all duration-200"
              />
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      <div className="w-24 h-24 rounded-full bg-violet-500/10 border-2 border-violet-500/30 flex items-center justify-center mb-6 animate-pulse">
        <Target className="w-10 h-10 text-violet-500" />
      </div>
      <h2 className="text-2xl font-black text-zinc-300 uppercase tracking-widest text-center">
        {t("projectorWaiting")}
      </h2>
    </div>
  );
}

export { SimonPresenterView as PresenterView };
