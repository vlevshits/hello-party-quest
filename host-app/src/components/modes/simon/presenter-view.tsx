import { memo } from "react";
import { CheckCircle2, XCircle, Target } from "lucide-react";
import { ButtonBox, RoundStatus, RoundResult, RoundResultType, SimonPhase } from "../../../modes/types";
import { useT } from "../../../contexts/I18nContext";

interface SimonPresenterViewProps {
  roundStatus: RoundStatus;
  roundResult: RoundResultType;
  simonSequence: number[];
  simonCurrentStep: number;
  simonPhase: SimonPhase | `${SimonPhase}`;
  simonRound: number;
  boxes: ButtonBox[];
  boxColors?: Record<number, string>;
}

export const SimonPresenterView = memo(function SimonPresenterView({
  roundStatus,
  roundResult,
  simonSequence,
  simonCurrentStep,
  simonPhase,
  simonRound,
  boxes,
  boxColors = {},
}: SimonPresenterViewProps) {
  const t = useT();
  if (roundStatus === RoundStatus.Finished) {
    const success = roundResult === RoundResult.Success;
    return (
      <div className="flex flex-col items-center animate-in zoom-in duration-300">
        <div
          className={`w-32 h-32 rounded-full flex items-center justify-center border-4 border-white/20 shadow-2xl mb-6 ${success ? "bg-emerald-500 shadow-emerald-500/20" : "bg-red-500 shadow-red-500/20"
            }`}
        >
          {success ? <CheckCircle2 className="w-16 h-16 text-zinc-950" /> : <XCircle className="w-16 h-16 text-zinc-950" />}
        </div>
        <h1
          className={`text-4xl md:text-6xl font-black tracking-wide uppercase ${success ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
            }`}
        >
          {success ? t("statusSuccess") : t("statusFailed")}
        </h1>
        <p className="text-muted-foreground text-sm mt-3 uppercase tracking-wider">
          {t("simonRoundLabel")} {simonRound} {success ? `${t("projectorCompleted")}!` : t("projectorFailed")}
        </p>
      </div>
    );
  }

  if (roundStatus === RoundStatus.Active) {
    const isPlayback = simonPhase === SimonPhase.Playback;
    const displayBoxes = boxes.length > 0 ? boxes : [1, 2, 3, 4].map(id => ({ id, color: "#8b5cf6" } as ButtonBox));

    return (
      <div className="flex flex-col items-center w-full max-w-2xl">
        <div className="text-center mb-8">
          <span className="text-muted-foreground text-xs font-black tracking-widest uppercase">
            {t("simonRoundLabel")} {simonRound}
          </span>
          <h2
            className={`text-3xl font-black mt-2 tracking-wide uppercase ${isPlayback ? "text-violet-600 dark:text-violet-400 animate-pulse" : "text-amber-600 dark:text-amber-400"
              }`}
          >
            {isPlayback ? t("simonPlaybackLabel") : t("simonPlayerLabel")}
          </h2>
        </div>

        <div className="w-full bg-card/90 dark:bg-zinc-900 border border-border rounded-3xl p-8 flex flex-col items-center">
          {/* Sequence Steps Track */}
          {simonSequence.length > 0 && (
            <div className="flex items-center justify-center gap-2 mb-6 overflow-x-auto max-w-full py-2 px-1 flex-wrap">
              {simonSequence.map((boxId, idx) => {
                const isCompleted = idx < simonCurrentStep;
                const isPlaybackCurrent = isPlayback && idx === simonCurrentStep;
                const isRevealed = isCompleted || isPlaybackCurrent;
                const stepColor = isRevealed ? (boxColors[boxId] || "#8b5cf6") : "#3f3f46";

                return (
                  <div
                    key={idx}
                    style={{
                      borderColor: isCompleted
                        ? "#10b981"
                        : isPlaybackCurrent
                          ? stepColor
                          : undefined,
                      backgroundColor: isCompleted
                        ? "rgba(16, 185, 129, 0.15)"
                        : isPlaybackCurrent
                          ? `${stepColor}30`
                          : undefined,
                      boxShadow: isPlaybackCurrent
                        ? `0 0 20px ${stepColor}`
                        : isCompleted
                          ? "0 0 12px rgba(16,185,129,0.3)"
                          : undefined,
                    }}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border font-mono text-xs transition-all duration-300 ${isPlaybackCurrent
                        ? "scale-110 shadow-lg ring-2 ring-foreground/50 dark:ring-white/60"
                        : !isCompleted
                          ? "border-border bg-muted/60 dark:bg-zinc-950/80"
                          : ""
                      }`}
                  >
                    {isCompleted ? (
                      <>
                        <span
                          className="w-3 h-3 rounded-full shrink-0 border border-black/15 dark:border-white/20 shadow-sm"
                          style={{ backgroundColor: stepColor }}
                        />
                        <span className="font-bold text-emerald-700 dark:text-emerald-300">
                          #{boxId}
                        </span>
                      </>
                    ) : isPlaybackCurrent ? (
                      <>
                        <span
                          className="w-3 h-3 rounded-full shrink-0 border border-black/15 dark:border-white/20 shadow-sm animate-pulse"
                          style={{ backgroundColor: stepColor }}
                        />
                        <span className="font-bold text-foreground">
                          #{boxId}
                        </span>
                      </>
                    ) : (
                      <span className="w-4 h-4 rounded-full shrink-0 border border-border bg-secondary flex items-center justify-center text-[10px] text-muted-foreground font-bold">
                        ?
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex justify-between w-full text-xs font-mono text-muted-foreground mb-3 px-2">
            <span>{t("progress").toUpperCase()}</span>
            <span>
              {simonCurrentStep + (isPlayback ? 1 : 0)} / {simonSequence.length}
            </span>
          </div>
          <div className="w-full h-4 bg-muted dark:bg-zinc-950 rounded-full overflow-hidden border border-border p-0.5">
            <div
              style={{
                width: `${((simonCurrentStep + (isPlayback ? 1 : 0)) / Math.max(simonSequence.length, 1)) * 100}%`,
                backgroundImage: "linear-gradient(to right, #8b5cf6, #d946ef)",
              }}
              className="h-full rounded-full transition-all duration-300 shadow-md shadow-violet-500/25"
            />
          </div>
        </div>

        <div className="flex justify-center gap-4 mt-8 flex-wrap">
          {displayBoxes.map((box) => {
            const bId = box.id;
            const bColor = boxColors[bId] || box.color || "#8b5cf6";
            const isActivePlayback = isPlayback && simonSequence[simonCurrentStep] === bId;

            return (
              <div
                key={bId}
                style={{
                  backgroundColor: isActivePlayback ? bColor : `${bColor}30`,
                  boxShadow: isActivePlayback ? `0 0 30px ${bColor}, 0 0 60px ${bColor}80` : `0 0 10px ${bColor}20`,
                  borderColor: isActivePlayback ? "#ffffff" : `${bColor}80`,
                }}
                className={`w-16 h-16 rounded-2xl border-2 transition-all duration-300 flex items-center justify-center font-bold font-mono text-sm ${isActivePlayback ? "scale-110 shadow-2xl" : "opacity-80"
                  }`}
              >
                <span style={{ color: isActivePlayback ? "#ffffff" : bColor }}>
                  #{bId}
                </span>
              </div>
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
      <h2 className="text-2xl font-black text-foreground/80 uppercase tracking-widest text-center">
        {t("projectorWaiting")}
      </h2>
    </div>
  );
});

export { SimonPresenterView as PresenterView };
