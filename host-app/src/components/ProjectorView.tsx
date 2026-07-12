import { useState, useEffect } from "react";
import { 
  Trophy, Flame, Timer, Zap, Target, CheckCircle2, XCircle, 
  Maximize2, Minimize2, Radio, UserCheck, AlertTriangle
} from "lucide-react";
import { ButtonBox, OperatingMode, RoundStatus } from "../hooks/useSerialHub";

interface ProjectorViewProps {
  mode: OperatingMode;
  roundStatus: RoundStatus;
  winnerId: number | null;
  timers: Record<number, number>;
  targetBoxId: number | null;
  roundResult: "SUCCESS" | "FAILED" | null;
  boxes: ButtonBox[];
  language: "en" | "ru";
  t: (key: any) => string;
  isConnected: boolean;

  // Simon Says
  simonSequence: number[];
  simonCurrentStep: number;
  simonPhase: "idle" | "playback" | "player";
  simonRound: number;

  // Hot Potato
  hotBoxId: number | null;

  // Fastest Finger
  ffPhase: "idle" | "waiting" | "active" | "finished";
  ffDisqualified: number[];
  ffReactionMs: number | null;

  // Whack-a-Mole
  moleBoxId: number | null;
  moleScore: number;
  moleMisses: number;
  moleScoreLimit: number;
  moleTimeLimit: number;
  moleTimeRemaining: number;

  // Elimination
  elimPressTimestamps: Record<number, number>;
  elimEliminatedIds: number[];
  elimRound: number;
  elimWinnerId: number | null;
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

export function ProjectorView({
  mode, roundStatus, winnerId, timers, targetBoxId, roundResult, boxes, language, t,
  simonSequence, simonCurrentStep, simonPhase, simonRound,
  hotBoxId,
  ffPhase, ffDisqualified, ffReactionMs,
  moleBoxId, moleScore, moleMisses, moleScoreLimit, moleTimeLimit, moleTimeRemaining,
  elimPressTimestamps, elimEliminatedIds, elimRound, elimWinnerId,
  isConnected
}: ProjectorViewProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch (err) {
      console.error("Fullscreen toggle failed:", err);
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  // Format milliseconds to seconds (e.g. 1.24s)
  const formatMs = (ms: number) => (ms / 1000).toFixed(2) + "s";

  // Mode Display Info
  const modeInfo = {
    [OperatingMode.Simple]: { label: t("modeSimple"), color: "from-sky-500 to-blue-600" },
    [OperatingMode.FirstWin]: { label: t("modeFirstWin"), color: "from-red-500 to-rose-600" },
    [OperatingMode.PressAll]: { label: t("modePressAll"), color: "from-emerald-500 to-teal-600" },
    [OperatingMode.ColorMatch]: { label: t("modeColorMatch"), color: "from-amber-500 to-yellow-600" },
    [OperatingMode.Simon]: { label: t("modeSimon"), color: "from-violet-500 to-purple-600" },
    [OperatingMode.HotPotato]: { label: t("modeHotPotato"), color: "from-orange-500 to-amber-600" },
    [OperatingMode.FastestFinger]: { label: t("modeFastestFinger"), color: "from-yellow-500 to-amber-600" },
    [OperatingMode.WhackMole]: { label: t("modeWhackMole"), color: "from-pink-500 to-rose-600" },
    [OperatingMode.Elimination]: { label: t("modeElimination"), color: "from-red-600 to-orange-600" },
  };

  const currentModeInfo = modeInfo[mode] || { label: "Unknown", color: "from-zinc-500 to-zinc-600" };

  return (
    <div className="min-h-screen w-screen bg-zinc-950 text-zinc-100 font-sans flex flex-col justify-between p-8 relative overflow-hidden select-none">
      
      {/* Background ambient glow effect */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-[40%] -left-[20%] w-[80%] h-[80%] rounded-full bg-indigo-500/5 blur-[120px]" />
        <div className="absolute -bottom-[30%] -right-[10%] w-[60%] h-[70%] rounded-full bg-sky-500/5 blur-[120px]" />
      </div>

      {/* Header */}
      <header className="relative z-10 flex justify-between items-center border-b border-zinc-900 pb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Radio className="w-5 h-5 text-white animate-pulse" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-wider text-zinc-200">QUEST SPECTATOR</h1>
            <p className="text-[10px] text-emerald-400 font-mono flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
              {t("projectorTitle")}
            </p>
          </div>
        </div>

        {/* Mode pill */}
        <div className={`px-5 py-2 rounded-full bg-gradient-to-r ${currentModeInfo.color} text-white font-bold text-xs uppercase tracking-widest shadow-lg shadow-black/30 flex items-center gap-2 border border-white/10 animate-fade-in`}>
          <span>{currentModeInfo.label}</span>
        </div>

        {/* Fullscreen Toggle */}
        <button
          onClick={toggleFullscreen}
          className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition duration-200 cursor-pointer shadow-md"
          title="Toggle fullscreen"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col justify-center items-center relative z-10 py-6">
        {boxes.length === 0 ? (
          /* Spectator Waiting Screen */
          <div className="flex flex-col items-center justify-center p-12 border border-dashed border-zinc-800/80 rounded-3xl bg-zinc-900/10 max-w-xl text-center animate-in zoom-in duration-300">
            <div className="w-16 h-16 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-6 text-zinc-500 shadow-inner">
              <Radio className="w-8 h-8 animate-pulse text-zinc-400" />
            </div>
            <h3 className="text-zinc-300 font-semibold text-lg">{t("awaitingConnections")}</h3>
            <p className="text-zinc-500 text-sm mt-3 leading-relaxed">
              {t("noBoxesRegistered")}
            </p>
          </div>
        ) : (
          /* Render Active Spectator Interface based on Mode */
          <div className="w-full h-full flex flex-col justify-center items-center">
            {(() => {
              // --- 1. DIRECT EMULATION (SIMPLE) MODE ---
              if (mode === OperatingMode.Simple) {
                return (
                  <div className="w-full max-w-6xl grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 animate-in fade-in duration-300">
                    {boxes.map((box) => {
                      const isPressed = box.lastEvent === "PRESSED";
                      return (
                        <div
                          key={box.id}
                          style={{
                            borderColor: isPressed ? box.color : "rgba(39, 39, 42, 0.4)",
                            boxShadow: isPressed ? `0 0 25px ${box.color}30` : "none",
                            background: isPressed ? `${box.color}0a` : "rgba(9, 9, 11, 0.6)"
                          }}
                          className={`flex flex-col items-center justify-center p-8 rounded-3xl border-2 transition-all duration-150 ${
                            isPressed ? "scale-105 border-opacity-100" : "opacity-80"
                          }`}
                        >
                          <div
                            style={{
                              backgroundColor: isPressed ? box.color : "#1f1f23",
                              boxShadow: isPressed ? `0 0 20px ${box.color}` : "none",
                            }}
                            className={`w-20 h-20 rounded-full border border-white/10 flex items-center justify-center transition-all duration-150`}
                          >
                            <Zap className={`w-8 h-8 ${isPressed ? "text-white animate-pulse" : "text-zinc-600"}`} />
                          </div>
                          <span className="text-sm font-bold text-zinc-400 mt-5 tracking-wide">{box.name}</span>
                          <span
                            style={{ color: isPressed ? box.color : "#52525b" }}
                            className={`text-xs font-black uppercase mt-2 tracking-widest ${isPressed ? "animate-pulse" : ""}`}
                          >
                            {isPressed ? t("statusPressed") : t("statusIdle")}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              }

              // --- 2. BUZZER DUEL (FIRST WIN) MODE ---
              if (mode === OperatingMode.FirstWin) {
                const winnerBox = boxes.find(b => b.id === winnerId);
                
                if (roundStatus === RoundStatus.Finished && winnerBox) {
                  return (
                    <div className="flex flex-col items-center animate-in zoom-in duration-300">
                      <div className="relative mb-6">
                        {/* Winner spotlight pulse rings */}
                        <div style={{ backgroundColor: winnerBox.color }} className="absolute inset-0 rounded-full opacity-10 animate-ping duration-1000" />
                        <div style={{ backgroundColor: winnerBox.color }} className="absolute inset-0 rounded-full opacity-20 scale-110 blur-sm" />
                        <div 
                          style={{ backgroundColor: winnerBox.color }} 
                          className="w-40 h-40 rounded-full flex items-center justify-center border-4 border-white/20 shadow-2xl relative z-10"
                        >
                          <Trophy className="w-16 h-16 text-zinc-950 fill-zinc-950 opacity-90" />
                        </div>
                      </div>
                      <h2 className="text-zinc-500 font-black tracking-widest text-lg uppercase">{t("winnerLabel")}</h2>
                      <h1 className="text-5xl md:text-7xl font-black mt-2 tracking-wide text-zinc-100 uppercase" style={{ textShadow: `0 0 40px ${winnerBox.color}60` }}>
                        {winnerBox.name}
                      </h1>
                      <div className="mt-8 px-6 py-2.5 rounded-full border border-zinc-850 bg-zinc-900/60 font-mono text-zinc-400 flex items-center gap-2">
                        <Timer className="w-4 h-4 text-rose-500" />
                        <span>Reaction: {formatMs(timers[winnerBox.id] || 0)}</span>
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="flex flex-col items-center">
                    <div className="w-24 h-24 rounded-full bg-red-500/10 border-2 border-red-500/30 flex items-center justify-center mb-6 animate-pulse">
                      <Target className="w-10 h-10 text-red-500" />
                    </div>
                    <h2 className="text-2xl font-black text-zinc-300 uppercase tracking-widest text-center">
                      {roundStatus === RoundStatus.Active ? t("statusActive") : t("projectorWaiting")}
                    </h2>
                    <p className="text-zinc-500 text-sm mt-2 text-center max-w-sm">
                      {roundStatus === RoundStatus.Active ? "Buzz in as fast as you can to lock out other players!" : ""}
                    </p>

                    {/* Show grid of players waiting */}
                    <div className="flex flex-wrap justify-center gap-4 mt-8 opacity-60">
                      {boxes.map(box => (
                        <div key={box.id} className="px-4 py-2 rounded-xl bg-zinc-900 border border-zinc-850 text-xs font-bold text-zinc-400">
                          {box.name}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              }

              // --- 3. ALL-PRESS CHALLENGE MODE ---
              if (mode === OperatingMode.PressAll) {
                const totalPlayers = boxes.length;
                const pressedPlayers = boxes.filter(b => b.isLocked || b.lastEvent === "SUCCESS").length;
                
                if (roundStatus === RoundStatus.AllPressed) {
                  return (
                    <div className="flex flex-col items-center animate-in zoom-in duration-300">
                      <div className="w-32 h-32 rounded-full bg-emerald-500 flex items-center justify-center border-4 border-white/20 shadow-2xl mb-6 shadow-emerald-500/20 animate-pulse">
                        <CheckCircle2 className="w-16 h-16 text-zinc-950" />
                      </div>
                      <h1 className="text-4xl md:text-6xl font-black tracking-wide text-emerald-400 uppercase">
                        {t("statusAllPressed")}
                      </h1>
                      <p className="text-zinc-500 text-sm mt-3 uppercase tracking-wider">{t("statusSuccess")}</p>

                      <div className="mt-8 grid grid-cols-2 md:grid-cols-3 gap-4 max-w-2xl w-full">
                        {boxes.map(box => (
                          <div key={box.id} className="p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800 flex justify-between items-center text-xs font-mono text-zinc-400">
                            <span>{box.name}</span>
                            <span className="text-emerald-400 font-bold">{formatMs(timers[box.id] || 0)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="w-full max-w-4xl flex flex-col items-center">
                    {/* Header tracker */}
                    <div className="flex items-center gap-3 mb-8 bg-zinc-905 border border-zinc-800 rounded-2xl px-6 py-3">
                      <span className="text-xs text-zinc-400 uppercase tracking-widest font-bold">Progress:</span>
                      <span className="text-lg font-black text-emerald-400">{pressedPlayers} / {totalPlayers}</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 w-full">
                      {boxes.map(box => {
                        const pressed = box.isLocked || box.lastEvent === "SUCCESS";
                        return (
                          <div
                            key={box.id}
                            style={{
                              borderColor: pressed ? "rgba(16, 185, 129, 0.4)" : "rgba(39, 39, 42, 0.4)",
                              background: pressed ? "rgba(16, 185, 129, 0.04)" : "rgba(9, 9, 11, 0.6)"
                            }}
                            className={`p-6 rounded-2xl border-2 transition-all flex items-center justify-between ${
                              pressed ? "opacity-100" : "opacity-60"
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div
                                style={{ backgroundColor: pressed ? box.color : "#27272a" }}
                                className="w-10 h-10 rounded-full border border-white/5 flex items-center justify-center"
                              >
                                {pressed ? (
                                  <UserCheck className="w-5 h-5 text-white" />
                                ) : (
                                  <div className="w-2 h-2 rounded-full bg-zinc-600 animate-pulse" />
                                )}
                              </div>
                              <div className="flex flex-col">
                                <span className="text-xs font-bold text-zinc-300">{box.name}</span>
                                <span className={`text-[10px] mt-0.5 ${pressed ? "text-emerald-400" : "text-zinc-500"}`}>
                                  {pressed ? t("statusPressed") : "WAITING..."}
                                </span>
                              </div>
                            </div>
                            <span className={`font-mono text-xs ${pressed ? "text-zinc-400" : "text-zinc-650"}`}>
                              {formatMs(timers[box.id] || 0)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              // --- 4. COLOR MATCH GAME MODE ---
              if (mode === OperatingMode.ColorMatch) {
                const targetBox = boxes.find(b => b.id === targetBoxId);
                const targetColorHex = targetBox ? targetBox.color : null;

                if (roundStatus === RoundStatus.Finished) {
                  const success = roundResult === "SUCCESS";
                  return (
                    <div className="flex flex-col items-center animate-in zoom-in duration-300">
                      <div className={`w-32 h-32 rounded-full flex items-center justify-center border-4 border-white/20 shadow-2xl mb-6 ${
                        success ? "bg-emerald-500 shadow-emerald-500/20" : "bg-red-500 shadow-red-500/20"
                      }`}>
                        {success ? <CheckCircle2 className="w-16 h-16 text-zinc-950" /> : <XCircle className="w-16 h-16 text-zinc-950" />}
                      </div>
                      <h1 className={`text-4xl md:text-6xl font-black tracking-wide uppercase ${
                        success ? "text-emerald-400" : "text-red-400"
                      }`}>
                        {success ? t("statusSuccess") : t("statusFailed")}
                      </h1>
                      <p className="text-zinc-400 text-sm mt-3 text-center max-w-sm">
                        {success ? t("correctButtonPressed") : t("wrongButtonPressed")}
                      </p>
                    </div>
                  );
                }

                if (roundStatus === RoundStatus.Active && targetColorHex) {
                  return (
                    <div className="flex flex-col items-center animate-in zoom-in duration-300">
                      <div 
                        style={{ 
                          backgroundColor: targetColorHex, 
                          boxShadow: `0 0 50px ${targetColorHex}60`,
                        }} 
                        className="w-48 h-48 rounded-full border-4 border-white/20 mb-8 animate-pulse duration-1000"
                      />
                      <h2 className="text-zinc-500 font-black tracking-widest text-xs uppercase">{t("targetColorLabel")}</h2>
                      <h1 className="text-4xl md:text-5xl font-black mt-2 text-zinc-200 uppercase">
                        {getColorName(targetColorHex, language)}
                      </h1>
                      <p className="text-zinc-500 text-sm mt-3 max-w-xs text-center leading-relaxed">
                        Match the screen color by pressing the correct physical box!
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="flex flex-col items-center">
                    <div className="w-24 h-24 rounded-full bg-amber-500/10 border-2 border-amber-500/30 flex items-center justify-center mb-6 animate-pulse">
                      <Target className="w-10 h-10 text-amber-500" />
                    </div>
                    <h2 className="text-2xl font-black text-zinc-300 uppercase tracking-widest text-center">
                      {t("projectorWaiting")}
                    </h2>
                  </div>
                );
              }

              // --- 5. SIMON SAYS MODE ---
              if (mode === OperatingMode.Simon) {
                if (roundStatus === RoundStatus.Finished) {
                  const success = roundResult === "SUCCESS";
                  return (
                    <div className="flex flex-col items-center animate-in zoom-in duration-300">
                      <div className={`w-32 h-32 rounded-full flex items-center justify-center border-4 border-white/20 shadow-2xl mb-6 ${
                        success ? "bg-emerald-500 shadow-emerald-500/20" : "bg-red-500 shadow-red-500/20"
                      }`}>
                        {success ? <CheckCircle2 className="w-16 h-16 text-zinc-950" /> : <XCircle className="w-16 h-16 text-zinc-950" />}
                      </div>
                      <h1 className={`text-4xl md:text-6xl font-black tracking-wide uppercase ${
                        success ? "text-emerald-400" : "text-red-400"
                      }`}>
                        {success ? t("statusSuccess") : t("statusFailed")}
                      </h1>
                      <p className="text-zinc-400 text-sm mt-3 uppercase tracking-wider">
                        {t("simonRoundLabel")} {simonRound} {success ? "COMPLETED!" : "FAILED"}
                      </p>
                    </div>
                  );
                }

                if (roundStatus === RoundStatus.Active) {
                  const isPlayback = simonPhase === "playback";
                  return (
                    <div className="flex flex-col items-center w-full max-w-2xl">
                      {/* Active Phase Info */}
                      <div className="text-center mb-8">
                        <span className="text-zinc-500 text-xs font-black tracking-widest uppercase">
                          {t("simonRoundLabel")} {simonRound}
                        </span>
                        <h2 className={`text-3xl font-black mt-2 tracking-wide uppercase ${
                          isPlayback ? "text-violet-400 animate-pulse" : "text-amber-400"
                        }`}>
                          {isPlayback ? t("simonPlaybackLabel") : t("simonPlayerLabel")}
                        </h2>
                      </div>

                      {/* Display active sequence progression */}
                      <div className="w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-8 flex flex-col items-center">
                        <div className="flex justify-between w-full text-xs font-mono text-zinc-500 mb-3 px-2">
                          <span>PROGRESS</span>
                          <span>{simonCurrentStep} / {simonSequence.length}</span>
                        </div>
                        {/* Progress Bar */}
                        <div className="w-full h-4 bg-zinc-950 rounded-full overflow-hidden border border-zinc-900 p-0.5">
                          <div 
                            style={{ 
                              width: `${(simonCurrentStep / Math.max(simonSequence.length, 1)) * 100}%`,
                              backgroundImage: "linear-gradient(to right, #8b5cf6, #d946ef)"
                            }} 
                            className="h-full rounded-full transition-all duration-300 shadow-md shadow-violet-500/25"
                          />
                        </div>
                      </div>

                      {/* Floating sectors matching sequence boxes */}
                      <div className="flex justify-center gap-4 mt-8">
                        {boxes.map(box => {
                          const isActivePlayback = isPlayback && simonSequence[simonCurrentStep] === box.id;
                          return (
                            <div 
                              key={box.id}
                              style={{ 
                                backgroundColor: isActivePlayback ? box.color : "#1f1f23",
                                boxShadow: isActivePlayback ? `0 0 20px ${box.color}` : "none",
                                borderColor: isActivePlayback ? "white" : "rgba(39, 39, 42, 0.4)"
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

              // --- 6. HOT POTATO MODE ---
              if (mode === OperatingMode.HotPotato) {
                if (roundStatus === RoundStatus.Finished) {
                  const winner = winnerId !== null;
                  const explodedBox = boxes.find(b => b.id === hotBoxId);
                  
                  return (
                    <div className="flex flex-col items-center animate-in zoom-in duration-300">
                      <div className={`w-32 h-32 rounded-full flex items-center justify-center border-4 border-white/20 shadow-2xl mb-6 ${
                        winner ? "bg-emerald-500 shadow-emerald-500/20" : "bg-orange-600 shadow-orange-600/30 animate-bounce"
                      }`}>
                        {winner ? <Trophy className="w-16 h-16 text-zinc-950" /> : <Flame className="w-16 h-16 text-zinc-950" />}
                      </div>
                      <h1 className={`text-4xl md:text-6xl font-black tracking-wide uppercase ${
                        winner ? "text-emerald-400" : "text-orange-500"
                      }`}>
                        {winner ? t("hotPotatoWin") : t("hotPotatoLose")}
                      </h1>
                      
                      {explodedBox && !winner && (
                        <div className="mt-8 text-center bg-orange-950/15 border border-orange-900/30 px-8 py-5 rounded-3xl max-w-md">
                          <span className="text-[10px] font-black text-orange-400 uppercase tracking-widest">BOOM!</span>
                          <h3 className="text-2xl font-black text-zinc-200 mt-1 uppercase" style={{ textShadow: `0 0 20px ${explodedBox.color}50` }}>
                            {explodedBox.name} exploded!
                          </h3>
                        </div>
                      )}
                    </div>
                  );
                }

                if (roundStatus === RoundStatus.Active) {
                  return (
                    <div className="flex flex-col items-center">
                      <div className="w-28 h-28 rounded-full bg-orange-500/10 border-2 border-orange-500/30 flex items-center justify-center mb-6 animate-pulse">
                        <Flame className="w-12 h-12 text-orange-500 animate-pulse" />
                      </div>
                      <h2 className="text-3xl font-black text-orange-400 uppercase tracking-widest text-center animate-pulse">
                        HOT POTATO
                      </h2>
                      <p className="text-zinc-500 text-sm mt-3 text-center max-w-sm leading-relaxed">
                        {t("hotPotatoInfo")}
                      </p>

                      {/* Display player statuses */}
                      <div className="flex flex-wrap justify-center gap-4 mt-8">
                        {boxes.map(box => {
                          const pressed = box.lastEvent === "PRESSED" || box.isLocked;
                          return (
                            <div 
                              key={box.id}
                              style={{ 
                                borderColor: pressed ? "rgba(16, 185, 129, 0.4)" : "rgba(39, 39, 42, 0.5)",
                                background: pressed ? "rgba(16, 185, 129, 0.05)" : "transparent"
                              }}
                              className="px-6 py-3 rounded-2xl border-2 font-bold text-xs uppercase flex items-center gap-2"
                            >
                              {pressed && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                              <span className={pressed ? "text-emerald-300" : "text-zinc-400"}>
                                {box.name}: {pressed ? t("projectorSafe") : "WAITING..."}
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
                    <div className="w-24 h-24 rounded-full bg-orange-500/10 border-2 border-orange-500/30 flex items-center justify-center mb-6 animate-pulse">
                      <Flame className="w-10 h-10 text-orange-500" />
                    </div>
                    <h2 className="text-2xl font-black text-zinc-300 uppercase tracking-widest text-center">
                      {t("projectorWaiting")}
                    </h2>
                  </div>
                );
              }

              // --- 7. FASTEST FINGER MODE ---
              if (mode === OperatingMode.FastestFinger) {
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
                        Wait for the GO signal! Pressing early will disqualify you.
                      </p>

                      {/* Disqualified list */}
                      {ffDisqualified.length > 0 && (
                        <div className="mt-8 flex flex-col items-center bg-red-950/15 border border-red-900/30 px-6 py-3 rounded-2xl">
                          <span className="text-[9px] font-black text-red-500 uppercase tracking-widest flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5" /> early press disqualifications:
                          </span>
                          <div className="flex flex-wrap gap-2 mt-1.5">
                            {ffDisqualified.map(id => {
                              const box = boxes.find(b => b.id === id);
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
                    <div className="w-screen h-screen absolute inset-0 bg-emerald-500 flex flex-col justify-center items-center z-50 animate-in fade-in duration-75">
                      <h1 className="text-8xl md:text-9xl font-black text-zinc-950 tracking-wider animate-bounce uppercase">
                        {t("ffGo")}
                      </h1>
                      <p className="text-zinc-900 font-bold text-lg tracking-widest mt-4 uppercase">
                        PRESS NOW!
                      </p>
                    </div>
                  );
                }

                if (ffPhase === "finished") {
                  const winnerBox = boxes.find(b => b.id === winnerId);
                  return (
                    <div className="flex flex-col items-center w-full max-w-4xl animate-in zoom-in duration-300">
                      {winnerBox ? (
                        <div className="flex flex-col items-center mb-8">
                          <div className="relative mb-6">
                            <div style={{ backgroundColor: winnerBox.color }} className="absolute inset-0 rounded-full opacity-10 animate-ping duration-1000" />
                            <div 
                              style={{ backgroundColor: winnerBox.color }} 
                              className="w-36 h-36 rounded-full flex items-center justify-center border-4 border-white/20 shadow-2xl relative z-10"
                            >
                              <Trophy className="w-14 h-14 text-zinc-950 fill-zinc-950 opacity-90" />
                            </div>
                          </div>
                          <h2 className="text-zinc-500 font-black tracking-widest text-xs uppercase">{t("ffWinnerLabel")}</h2>
                          <h1 className="text-5xl font-black mt-2 text-zinc-100 uppercase" style={{ textShadow: `0 0 30px ${winnerBox.color}50` }}>
                            {winnerBox.name}
                          </h1>
                          <div className="mt-4 px-5 py-2 rounded-full border border-zinc-800 bg-zinc-900/60 font-mono text-xs font-bold text-emerald-400 flex items-center gap-2">
                            <Timer className="w-4 h-4" />
                            <span>{t("ffReactionLabel")}: {ffReactionMs ? `${ffReactionMs} ms` : "N/A"}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center mb-8">
                          <div className="w-20 h-20 rounded-full bg-zinc-800 flex items-center justify-center mb-4">
                            <XCircle className="w-10 h-10 text-zinc-500" />
                          </div>
                          <h1 className="text-3xl font-black text-zinc-500 uppercase tracking-widest">
                            No Winner
                          </h1>
                        </div>
                      )}

                      {/* Standings/Disqualified breakdown */}
                      <div className="w-full max-w-2xl bg-zinc-900 border border-zinc-850 rounded-3xl p-6">
                        <h4 className="text-xs font-black text-zinc-500 uppercase tracking-widest mb-4">RESULTS</h4>
                        <div className="flex flex-col gap-3">
                          {boxes.map(box => {
                            const isDisq = ffDisqualified.includes(box.id);
                            const isWinner = box.id === winnerId;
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
                                <span className="font-mono uppercase font-black tracking-wider">
                                  {isWinner ? "WINNER!" : isDisq ? t("projectorDisqualified") : "COMPLETED"}
                                </span>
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

              // --- 8. WHACK-A-MOLE MODE ---
              if (mode === OperatingMode.WhackMole) {
                if (roundStatus === RoundStatus.Finished) {
                  return (
                    <div className="flex flex-col items-center animate-in zoom-in duration-300">
                      <div className="w-32 h-32 rounded-full bg-pink-500/10 border-4 border-pink-500/40 flex items-center justify-center mb-8 shadow-2xl shadow-pink-500/10">
                        <Trophy className="w-14 h-14 text-pink-400" />
                      </div>
                      <h1 className="text-4xl md:text-6xl font-black text-pink-400 uppercase tracking-wider">
                        ROUND FINISHED
                      </h1>
                      
                      {/* Score display */}
                      <div className="mt-8 flex gap-8">
                        <div className="bg-zinc-900 border border-zinc-850 px-8 py-5 rounded-3xl flex flex-col items-center">
                          <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">{t("moleScoreLabel")}</span>
                          <span className="text-3xl font-black text-zinc-100 mt-1">{moleScore} / {moleScoreLimit}</span>
                        </div>
                        <div className="bg-zinc-900 border border-zinc-850 px-8 py-5 rounded-3xl flex flex-col items-center">
                          <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">{t("moleMissLabel")}</span>
                          <span className="text-3xl font-black text-zinc-100 mt-1">{moleMisses}</span>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (roundStatus === RoundStatus.Active) {
                  const activeMoleBox = boxes.find(b => b.id === moleBoxId);
                  
                  return (
                    <div className="w-full max-w-4xl flex flex-col items-center animate-in zoom-in duration-300">
                      {/* Whack-a-Mole Scoreboard */}
                      <div className="flex gap-6 w-full max-w-2xl justify-center mb-8">
                        <div className="flex-1 bg-zinc-900 border border-zinc-850 p-6 rounded-3xl flex flex-col items-center">
                          <span className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">{t("moleScoreLabel")}</span>
                          <span className="text-4xl font-black text-pink-500 mt-1">{moleScore}</span>
                          <span className="text-[9px] text-zinc-650 mt-1 font-mono">TARGET: {moleScoreLimit}</span>
                        </div>

                        <div className="flex-1 bg-zinc-900 border border-zinc-850 p-6 rounded-3xl flex flex-col items-center">
                          <span className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">{t("moleMissLabel")}</span>
                          <span className="text-4xl font-black text-red-500 mt-1">{moleMisses}</span>
                        </div>

                        <div className="flex-1 bg-zinc-900 border border-zinc-850 p-6 rounded-3xl flex flex-col items-center">
                          <span className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">{t("moleTimeLabel")}</span>
                          <span className="text-4xl font-black text-zinc-200 mt-1">{moleTimeRemaining}s</span>
                          <span className="text-[9px] text-zinc-650 mt-1 font-mono">LIMIT: {moleTimeLimit}s</span>
                        </div>
                      </div>

                      {/* Time Progress Bar */}
                      {moleTimeLimit > 0 && (
                        <div className="w-full max-w-2xl bg-zinc-950 rounded-full h-3 border border-zinc-900 p-0.5 mb-12">
                          <div 
                            style={{ width: `${(moleTimeRemaining / moleTimeLimit) * 100}%` }}
                            className="h-full rounded-full bg-pink-500/80 transition-all duration-1000 shadow-md shadow-pink-500/25"
                          />
                        </div>
                      )}

                      {/* Giant Target/Mole indicator */}
                      {activeMoleBox ? (
                        <div className="flex flex-col items-center animate-bounce duration-1000">
                          <div 
                            style={{ 
                              backgroundColor: activeMoleBox.color,
                              boxShadow: `0 0 60px ${activeMoleBox.color}60`
                            }}
                            className="w-44 h-44 rounded-full border-4 border-white/20 flex items-center justify-center animate-pulse"
                          >
                            <Target className="w-16 h-16 text-zinc-950 opacity-90 animate-spin duration-3000" />
                          </div>
                          <h2 className="text-2xl font-black uppercase text-zinc-200 tracking-wider mt-6">
                            HIT {activeMoleBox.name}!
                          </h2>
                        </div>
                      ) : (
                        <div className="text-zinc-650 font-bold uppercase tracking-wider animate-pulse">
                          Awaiting Next Mole...
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <div className="flex flex-col items-center">
                    <div className="w-24 h-24 rounded-full bg-pink-500/10 border-2 border-pink-500/30 flex items-center justify-center mb-6 animate-pulse">
                      <Target className="w-10 h-10 text-pink-500" />
                    </div>
                    <h2 className="text-2xl font-black text-zinc-300 uppercase tracking-widest text-center">
                      {t("projectorWaiting")}
                    </h2>
                  </div>
                );
              }

              // --- 9. ELIMINATION MODE ---
              if (mode === OperatingMode.Elimination) {
                // Sorted pressed items (ascending order of press timestamps - fastest first)
                const pressedEntries = Object.entries(elimPressTimestamps)
                  .map(([id, ts]) => ({ id: Number(id), ts }))
                  .sort((a, b) => a.ts - b.ts);

                // Round winner screen (all buttons pressed, or evaluated)
                if (roundStatus === RoundStatus.Finished) {
                  const winnerBox = boxes.find(b => b.id === elimWinnerId);
                  return (
                    <div className="flex flex-col items-center w-full max-w-4xl animate-in zoom-in duration-300">
                      {winnerBox ? (
                        <div className="flex flex-col items-center mb-8">
                          <div className="relative mb-6">
                            <div style={{ backgroundColor: winnerBox.color }} className="absolute inset-0 rounded-full opacity-10 animate-ping duration-1000" />
                            <div 
                              style={{ backgroundColor: winnerBox.color }} 
                              className="w-36 h-36 rounded-full flex items-center justify-center border-4 border-white/20 shadow-2xl relative z-10 animate-pulse"
                            >
                              <Trophy className="w-16 h-16 text-zinc-950 fill-zinc-950 opacity-90" />
                            </div>
                          </div>
                          <h2 className="text-zinc-500 font-black tracking-widest text-xs uppercase">{t("elimRoundLabel")} {elimRound} • {t("elimWinnerLabel")}</h2>
                          <h1 className="text-5xl font-black mt-2 text-zinc-100 uppercase" style={{ textShadow: `0 0 35px ${winnerBox.color}60` }}>
                            {winnerBox.name}
                          </h1>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center mb-8">
                          <div className="w-20 h-20 rounded-full bg-zinc-800 flex items-center justify-center mb-4">
                            <AlertTriangle className="w-10 h-10 text-orange-400" />
                          </div>
                          <h1 className="text-3xl font-black text-zinc-300 uppercase tracking-widest">
                            Round Completed
                          </h1>
                        </div>
                      )}

                      {/* Standings with eliminated players */}
                      <div className="w-full max-w-2xl bg-zinc-900 border border-zinc-850 rounded-3xl p-6">
                        <h4 className="text-xs font-black text-zinc-500 uppercase tracking-widest mb-4">LEADERBOARD</h4>
                        <div className="flex flex-col gap-3">
                          {boxes.map(box => {
                            const isElim = elimEliminatedIds.includes(box.id);
                            return (
                              <div 
                                key={box.id}
                                className={`flex justify-between items-center px-4 py-3 rounded-xl border text-xs ${
                                  isElim 
                                    ? "border-red-500/20 bg-red-500/5 text-red-500/60 line-through"
                                    : "border-zinc-800 text-zinc-300"
                                }`}
                              >
                                <span className="font-bold">{box.name}</span>
                                <span className="font-mono uppercase font-black tracking-wider">
                                  {isElim ? t("projectorEliminated") : "ACTIVE"}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                }

                // Active Elimination play
                if (roundStatus === RoundStatus.Active) {
                  return (
                    <div className="w-full max-w-5xl flex flex-col md:flex-row gap-8 animate-in zoom-in duration-300">
                      
                      {/* Left: Active Players Check-in */}
                      <div className="flex-1 bg-zinc-900 border border-zinc-850 rounded-3xl p-6">
                        <h4 className="text-xs font-black text-zinc-500 uppercase tracking-widest mb-4">{t("elimRoundLabel")} {elimRound} • PLAYERS STANDINGS</h4>
                        <div className="flex flex-col gap-3">
                          {boxes.map(box => {
                            const isElim = elimEliminatedIds.includes(box.id);
                            const hasPressed = elimPressTimestamps[box.id] !== undefined;
                            
                            return (
                              <div 
                                key={box.id}
                                className={`flex items-center justify-between px-4 py-3.5 rounded-xl border text-xs transition duration-200 ${
                                  isElim
                                    ? "border-red-500/10 bg-red-500/5 opacity-40 line-through"
                                    : hasPressed
                                    ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-300"
                                    : "border-zinc-800 bg-zinc-950/20"
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <div 
                                    style={{ backgroundColor: isElim ? "#27272a" : hasPressed ? box.color : "#3f3f46" }} 
                                    className="w-7 h-7 rounded-full border border-white/5 flex items-center justify-center"
                                  >
                                    {hasPressed && !isElim && <UserCheck className="w-4 h-4 text-white" />}
                                  </div>
                                  <span className="font-bold">{box.name}</span>
                                </div>
                                <span className="font-mono uppercase font-black text-[10px]">
                                  {isElim ? t("projectorEliminated") : hasPressed ? t("projectorSafe") : "WAITING..."}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Right: Real-time Press Order */}
                      <div className="flex-1 bg-zinc-900 border border-zinc-850 rounded-3xl p-6">
                        <h4 className="text-xs font-black text-zinc-500 uppercase tracking-widest mb-4">{t("elimPressOrder")}</h4>
                        {pressedEntries.length === 0 ? (
                          <div className="h-48 border border-dashed border-zinc-850 rounded-2xl flex flex-col justify-center items-center text-zinc-650 text-xs font-bold uppercase tracking-wider">
                            <Radio className="w-6 h-6 animate-pulse mb-3" />
                            {t("elimWaitingPress")}
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2.5">
                            {pressedEntries.map((entry, idx) => {
                              const box = boxes.find(b => b.id === entry.id);
                              const isSlowest = idx === boxes.filter(b => !elimEliminatedIds.includes(b.id)).length - 1;
                              return (
                                <div 
                                  key={entry.id} 
                                  className={`flex justify-between items-center px-4 py-3 rounded-xl border text-xs ${
                                    isSlowest && pressedEntries.length === boxes.filter(b => !elimEliminatedIds.includes(b.id)).length
                                      ? "border-red-500/30 bg-red-500/5 text-red-400 font-bold"
                                      : "border-zinc-800 bg-zinc-950/40 text-zinc-400"
                                  }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono font-black text-zinc-500">#{idx + 1}</span>
                                    <span>{box ? box.name : `Player ${entry.id}`}</span>
                                  </div>
                                  <span className="font-mono font-bold text-zinc-400">
                                    {isSlowest && pressedEntries.length === boxes.filter(b => !elimEliminatedIds.includes(b.id)).length
                                      ? t("projectorSlowest")
                                      : `${entry.ts} ms`
                                    }
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                    </div>
                  );
                }

                return (
                  <div className="flex flex-col items-center">
                    <div className="w-24 h-24 rounded-full bg-red-500/10 border-2 border-red-500/30 flex items-center justify-center mb-6 animate-pulse">
                      <Target className="w-10 h-10 text-red-500" />
                    </div>
                    <h2 className="text-2xl font-black text-zinc-300 uppercase tracking-widest text-center">
                      {t("projectorWaiting")}
                    </h2>
                  </div>
                );
              }

              // Default Fallback
              return (
                <div className="text-zinc-500 font-bold uppercase tracking-widest">
                  Awaiting Gameplay Action
                </div>
              );
            })()}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-zinc-900 pt-5 flex justify-between items-center text-[10px] text-zinc-500 font-mono">
        <span>© QUEST HUB COMPANION SCREEN</span>
        <div className="flex items-center gap-3">
          <span>STATUS:</span>
          {(() => {
            if (!isConnected) {
              return (
                <span className="text-red-500 uppercase tracking-wider font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 bg-red-500 rounded-full" />
                  {t("projectorDisconnect")}
                </span>
              );
            }
            return (
              <span className="text-emerald-400 uppercase tracking-wider font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
                {t("receiverConnected")}
              </span>
            );
          })()}
        </div>
      </footer>

    </div>
  );
}
