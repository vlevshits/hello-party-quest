import { Timer, AlertTriangle, Trophy, XCircle } from "lucide-react";
import { ButtonBox } from "../../../modes/types";

interface FastestFingerPresenterViewProps {
  ffPhase: "idle" | "waiting" | "active" | "finished";
  ffDisqualified: number[];
  ffReactionMs: number | null;
  winnerId: number | null;
  boxes: ButtonBox[];
  timers?: Record<number, number>;
  t: (key: any) => string;
}

export function FastestFingerPresenterView({
  ffPhase,
  ffDisqualified,
  ffReactionMs,
  winnerId,
  boxes,
  timers = {},
  t,
}: FastestFingerPresenterViewProps) {
  if (ffPhase === "waiting") {
    return (
      <div className="flex flex-col items-center animate-in zoom-in duration-300">
        <div className="w-32 h-32 rounded-full bg-amber-500/10 border-4 border-amber-500/40 flex items-center justify-center mb-8 animate-pulse">
          <Timer className="w-16 h-16 text-amber-500" />
        </div>
        <h1 className="text-5xl md:text-7xl font-black text-amber-400 tracking-widest uppercase animate-pulse">
          {t("ffGetReady")}
        </h1>
        <p className="text-zinc-500 text-sm mt-4 text-center">
          {t("ffWaitDesc")}
        </p>

        {ffDisqualified.length > 0 && (
          <div className="mt-8 flex flex-col items-center bg-red-950/15 border border-red-900/30 px-6 py-3 rounded-2xl">
            <span className="text-[9px] font-black text-red-500 uppercase tracking-widest flex items-center gap-1.5 font-mono">
              <AlertTriangle className="w-3.5 h-3.5" /> {t("earlyDisqualifications")}
            </span>
            <div className="flex flex-wrap gap-2 mt-1.5">
              {ffDisqualified.map((id) => {
                const box = boxes.find((b) => b.id === id);
                return (
                  <span key={id} className="text-xs font-bold text-red-400 font-mono">
                    [{box ? box.name : `Box ${id}`}]
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (ffPhase === "active") {
    return (
      <div className="fixed inset-0 z-[100] bg-emerald-500 flex flex-col justify-center items-center p-8 animate-in fade-in duration-75 select-none">
        <h1 className="text-8xl md:text-9xl font-black text-zinc-950 tracking-wider animate-bounce uppercase">
          {t("ffGo")}
        </h1>
        <p className="text-zinc-900 font-bold text-lg tracking-widest mt-4 uppercase">
          {t("pressNow")}
        </p>
      </div>
    );
  }

  if (ffPhase === "finished") {
    const winnerBox = boxes.find((b) => b.id === winnerId);
    return (
      <div className="flex flex-col items-center w-full max-w-4xl animate-in zoom-in duration-300">
        {winnerBox ? (
          <div className="flex flex-col items-center mb-8">
            <div className="relative mb-6">
              <div
                style={{ backgroundColor: winnerBox.color }}
                className="absolute inset-0 rounded-full opacity-10 animate-ping duration-1000"
              />
              <div
                style={{ backgroundColor: winnerBox.color }}
                className="w-36 h-36 rounded-full flex items-center justify-center border-4 border-white/20 shadow-2xl relative z-10"
              >
                <Trophy className="w-14 h-14 text-zinc-950 fill-zinc-950 opacity-90" />
              </div>
            </div>
            <h2 className="text-zinc-500 font-black tracking-widest text-xs uppercase">
              {t("ffWinnerLabel")}
            </h2>
            <h1
              className="text-5xl font-black mt-2 text-zinc-100 uppercase"
              style={{ textShadow: `0 0 30px ${winnerBox.color}50` }}
            >
              {winnerBox.name}
            </h1>
            <div className="mt-4 px-5 py-2 rounded-full border border-zinc-800 bg-zinc-900/60 font-mono text-xs font-bold text-emerald-400 flex items-center gap-2">
              <Timer className="w-4 h-4" />
              <span>
                {t("ffReactionLabel")}: {ffReactionMs ? `${ffReactionMs} ms` : "N/A"}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center mb-8">
            <div className="w-20 h-20 rounded-full bg-zinc-800 flex items-center justify-center mb-4">
              <XCircle className="w-10 h-10 text-zinc-500" />
            </div>
            <h1 className="text-3xl font-black text-zinc-500 uppercase tracking-widest">
              {t("noWinner")}
            </h1>
          </div>
        )}

        <div className="w-full max-w-2xl bg-zinc-900 border border-zinc-850 rounded-3xl p-6">
          <h4 className="text-xs font-black text-zinc-500 uppercase tracking-widest mb-4">{t("results")}</h4>
          <div className="flex flex-col gap-3">
            {boxes.map((box) => {
              const isDisq = ffDisqualified.includes(box.id);
              const isWinner = box.id === winnerId;
              const reactionTime = timers[box.id];
              return (
                <div
                  key={box.id}
                  className={`flex justify-between items-center px-4 py-3 rounded-xl border text-xs ${
                    isWinner
                      ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-300"
                      : isDisq
                      ? "border-red-500/20 bg-red-500/5 text-red-400"
                      : "border-zinc-800 text-zinc-400"
                  }`}
                >
                  <span className="font-bold">{box.name}</span>
                  <div className="flex items-center gap-3 font-mono">
                    {reactionTime !== undefined && (
                      <span className="font-bold text-zinc-200">{reactionTime} ms</span>
                    )}
                    <span className="uppercase font-black tracking-wider text-[11px]">
                      {isWinner
                        ? t("projectorWinner")
                        : isDisq
                        ? t("projectorDisqualified")
                        : t("projectorCompleted")}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      <div className="w-24 h-24 rounded-full bg-yellow-500/10 border-2 border-yellow-500/30 flex items-center justify-center mb-6 animate-pulse">
        <Timer className="w-10 h-10 text-yellow-500" />
      </div>
      <h2 className="text-2xl font-black text-zinc-300 uppercase tracking-widest text-center">
        {t("projectorWaiting")}
      </h2>
    </div>
  );
}

export { FastestFingerPresenterView as PresenterView };
