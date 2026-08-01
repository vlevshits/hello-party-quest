import {
  Image as ImageIcon,
  Trophy,
  Sparkles,
  Clock,
  CheckCircle,
  XCircle,
  Lock,
  ZoomIn,
  Eye
} from "lucide-react";
import {
  GuessPictureStatus,
  PictureRevealMode,
  GameStateSync,
  ButtonBox
} from "../../../modes/types";

interface GuessPicturePresenterViewProps {
  guessPictureState?: GameStateSync["guessPictureState"];
  boxes?: ButtonBox[];
  language?: "en" | "ru";
  t: (key: any) => string;
}

export function PresenterView({
  guessPictureState,
  boxes: _boxes = [],
  language: _language = "ru",
  t
}: GuessPicturePresenterViewProps) {
  if (!guessPictureState) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-zinc-500 font-mono">
        <ImageIcon className="w-12 h-12 mb-3 animate-pulse text-zinc-600" />
        <span>{t("projectorWaiting")}</span>
      </div>
    );
  }

  const {
    sets,
    primarySetId,
    secondarySetId,
    activeItems,
    currentItemIndex,
    currentStage,
    revealMode,
    status,
    activeTeamId,
    teams,
    elapsedTimeMs
  } = guessPictureState;

  const effectiveMode = guessPictureState.effectiveRevealMode || revealMode;

  const currentPicture = activeItems[currentItemIndex] || null;
  const currentSet = currentPicture ? sets.find(s => s.id === currentPicture.setId) || null : null;
  const primarySet = sets.find(s => s.id === primarySetId);
  const secondarySet = sets.find(s => s.id === secondarySetId);
  const activeTeam = activeTeamId ? teams[activeTeamId] : null;

  const stagePoints = currentStage === 1 ? 3 : currentStage === 2 ? 2 : 1;

  // Extract clean filename or title for image caption
  const getPictureFilename = (picture: typeof currentPicture) => {
    if (!picture) return "";
    if (picture.title && picture.title.trim().length > 0) return picture.title;
    if (picture.imageUrl.startsWith("data:")) return "";
    try {
      const urlParts = picture.imageUrl.split('/');
      const rawFileName = urlParts[urlParts.length - 1] || "";
      const decodedName = decodeURIComponent(rawFileName);
      const cleanName = decodedName.split('?')[0].replace(/\.[^/.]+$/, "");
      return cleanName;
    } catch (e) {
      return "";
    }
  };

  // Format stopwatch elapsed time (same format as guessMovie)
  const formatTime = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  };

  // Standby / Idle Waiting Screen (Matched to GuessMovie)
  if (status === GuessPictureStatus.Idle) {
    return (
      <div className="w-full max-w-4xl flex flex-col items-center justify-center text-center gap-6 py-16 animate-in fade-in duration-300">
        <div className="w-20 h-20 rounded-3xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-2xl shadow-cyan-950/50">
          <ImageIcon className="w-10 h-10 animate-pulse" />
        </div>

        <div className="flex flex-col items-center gap-2">
          <h1 className="text-4xl md:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-zinc-100 via-cyan-100 to-zinc-300 tracking-tight">
            {t("modeGuessPicture")}
          </h1>
          <p className="text-sm md:text-base text-zinc-400 font-sans max-w-lg leading-relaxed">
            {t("modeGuessPictureDesc")}
          </p>

          {/* Dual Category Matchup Pill */}
          {primarySet && secondarySet && primarySet.id !== secondarySet.id && (
            <div className="mt-2 flex items-center gap-2.5 px-5 py-2 rounded-2xl bg-zinc-900/80 border border-cyan-500/40 text-xs font-bold text-zinc-200 shadow-xl">
              <span className="text-cyan-400">{primarySet.name}</span>
              <span className="text-zinc-500 font-mono text-[10px] uppercase font-black">{t("versusLabel")}</span>
              <span className="text-rose-400">{secondarySet.name}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-zinc-900/60 border border-zinc-800 text-xs font-bold text-zinc-400 font-mono tracking-widest uppercase shadow-lg">
          <Sparkles className="w-4 h-4 text-cyan-400 animate-spin" />
          <span>{t("statusWaiting")}</span>
        </div>
      </div>
    );
  }

  // Picture Reveal / Summary Screen Mode (Matched to GuessMovie)
  if (status === GuessPictureStatus.PictureSuccess || status === GuessPictureStatus.PictureFailed) {
    const isSuccess = status === GuessPictureStatus.PictureSuccess;

    return (
      <div className="w-full max-w-5xl flex flex-col items-center justify-center gap-6 py-4 animate-in zoom-in-95 duration-300">
        {/* Result Header Banner */}
        <div className="flex flex-col items-center text-center gap-2">
          <div
            className={`flex items-center gap-2 px-6 py-2 rounded-full border text-sm font-extrabold uppercase tracking-widest shadow-xl ${
              isSuccess
                ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300 shadow-emerald-950/40"
                : "bg-red-500/20 border-red-500/50 text-red-300 shadow-red-950/40"
            }`}
          >
            {isSuccess ? (
              <>
                <CheckCircle className="w-5 h-5 text-emerald-400" />
                <span>{t("pictureSuccess")}</span>
              </>
            ) : (
              <>
                <XCircle className="w-5 h-5 text-red-400" />
                <span>{t("pictureFailed")}</span>
              </>
            )}
          </div>

          <span className="text-xs text-zinc-400 font-mono mt-1">
            {t("pictureProgress")} {currentItemIndex + 1} / {activeItems.length} • {formatTime(elapsedTimeMs)}
          </span>
        </div>

        {/* Full Image Card Display with Filename / Title Caption Overlay */}
        <div className="w-full bg-zinc-900/40 border border-zinc-800/80 backdrop-blur-xl rounded-3xl p-6 md:p-8 flex flex-col items-center text-center gap-5 shadow-2xl shadow-cyan-950/20 max-w-4xl mx-auto">
          {currentSet && (
            <span className="text-xs font-bold text-cyan-400 uppercase tracking-widest font-sans flex items-center gap-1.5 shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
              {currentSet.name}
            </span>
          )}

          {currentPicture && (
            <div className="relative w-full max-w-3xl aspect-[16/10] bg-zinc-950 rounded-2xl overflow-hidden border border-cyan-500/40 shadow-2xl flex items-center justify-center">
              <img
                src={currentPicture.imageUrl}
                alt="Full Revealed Photo"
                className="w-full h-full object-cover"
              />
              {isSuccess && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-5 py-2 rounded-2xl bg-zinc-950/85 border border-zinc-700/80 backdrop-blur-md shadow-2xl text-center max-w-[90%] font-bold text-sm text-zinc-100 font-sans tracking-wide">
                  {getPictureFilename(currentPicture)}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Team Scoreboard (Matched to GuessMovie 1:1) */}
        <div className="w-full bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md rounded-3xl p-6 shadow-xl">
          <div className="flex items-center justify-between mb-4 border-b border-zinc-800/80 pb-3">
            <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider font-sans flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              {t("scoreboard")}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Object.values(teams).map((team) => (
              <div
                key={team.id}
                className="p-4 rounded-2xl bg-zinc-950/80 border border-zinc-800 flex flex-col items-center text-center gap-1 shadow-lg"
              >
                <span className="text-xs font-bold text-zinc-300">{team.name}</span>
                <span className="text-2xl font-black font-mono text-cyan-400">
                  {team.score}
                </span>
                <span className="text-[10px] text-zinc-500 font-sans">{t("points")}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Active Guessing / Buzzed Stage View (Matched to GuessMovie)
  const getPictureStyle = () => {
    if (effectiveMode === PictureRevealMode.Blur) {
      const blurPx = currentStage === 1 ? 45 : currentStage === 2 ? 24 : 10;
      return {
        filter: `blur(${blurPx}px)`,
        transform: "scale(1.05)"
      };
    } else {
      const scale = currentStage === 1 ? 8.5 : currentStage === 2 ? 4.8 : 2.2;
      const zoomX = currentPicture?.zoomPoint?.x ?? 50;
      const zoomY = currentPicture?.zoomPoint?.y ?? 50;
      return {
        transform: `scale(${scale})`,
        transformOrigin: `${zoomX}% ${zoomY}%`,
        filter: "blur(0px)"
      };
    }
  };

  return (
    <div className="w-full max-w-5xl flex flex-col items-center justify-center gap-8 py-4">
      {/* Top Bar Info - Matched to GuessMovie */}
      <div className="w-full flex items-center justify-between bg-zinc-900/30 border border-zinc-800/80 backdrop-blur-md rounded-2xl px-6 py-3 shadow-lg">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider font-sans">
            {t("pictureProgress")} {currentItemIndex + 1} / {activeItems.length}
          </span>
          <span className="px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-xs font-extrabold font-mono flex items-center gap-1.5">
            {effectiveMode === PictureRevealMode.Zoom ? <ZoomIn className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {t("stageLabel")} {currentStage} (+{stagePoints} {stagePoints === 1 ? t("pointSingular") : t("points")})
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-zinc-300">
          <Clock className="w-4 h-4 text-cyan-400 animate-pulse" />
          <span>{formatTime(elapsedTimeMs)}</span>
        </div>
      </div>

      {/* Main Image Stage Display Card */}
      <div className="w-full bg-zinc-900/40 border border-zinc-800/80 backdrop-blur-xl rounded-3xl p-6 md:p-8 flex flex-col items-center justify-center gap-6 shadow-2xl shadow-cyan-950/20 min-h-[320px]">
        {primarySet && secondarySet && primarySet.id !== secondarySet.id ? (
          <span className="text-xs font-bold text-zinc-300 uppercase tracking-widest font-sans flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <span className="text-cyan-400">{primarySet.name}</span>
            <span className="text-zinc-500 font-mono text-[10px] uppercase font-black">{t("versusLabel")}</span>
            <span className="text-rose-400">{secondarySet.name}</span>
          </span>
        ) : currentSet && (
          <span className="text-xs font-bold text-zinc-400 uppercase tracking-widest font-sans flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            {currentSet.name}
          </span>
        )}

        {currentPicture ? (
          <div className="relative w-full max-w-3xl aspect-[16/10] bg-zinc-950 rounded-2xl overflow-hidden border border-cyan-500/40 shadow-2xl flex items-center justify-center">
            <img
              src={currentPicture.imageUrl}
              alt="Guess Item"
              className="w-full h-full object-cover transition-all duration-700 ease-out select-none"
              style={getPictureStyle()}
            />
          </div>
        ) : (
          <div className="text-zinc-500 font-mono text-sm">{t("noPicturesUploaded")}</div>
        )}
      </div>

      {/* Buzzed Spotlight State or Team Lockout Status Badges - Matched to GuessMovie 1:1 */}
      {status === GuessPictureStatus.Buzzed && activeTeam ? (
        <div className="w-full bg-amber-500/10 border-2 border-amber-500/60 rounded-3xl p-6 flex flex-col items-center justify-center gap-2 text-center shadow-2xl shadow-amber-950/50 animate-in zoom-in-95 duration-200">
          <span className="text-xs font-black uppercase tracking-widest text-amber-400 relative inline-flex items-center justify-center">
            <span className="absolute -left-6 w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
            <span className="absolute -left-6 w-2.5 h-2.5 rounded-full bg-amber-400" />
            <span>{t("buzzedIn")}</span>
          </span>
          <h2 className="text-3xl md:text-4xl font-black text-zinc-100">
            {activeTeam.name}
          </h2>
        </div>
      ) : (
        /* Team Lockout Status Badges (Identical to GuessMovie 1:1) */
        <div className="w-full grid grid-cols-2 md:grid-cols-4 gap-3">
          {Object.values(teams).map((team) => (
            <div
              key={team.id}
              className={`p-3 rounded-2xl border flex items-center justify-between ${
                team.isLockedOut
                  ? "bg-red-950/20 border-red-500/30 text-red-400 opacity-50"
                  : "bg-zinc-900/30 border-zinc-800/80 text-zinc-300"
              }`}
            >
              <div className="flex items-center gap-2">
                {team.isLockedOut ? (
                  <Lock className="w-3.5 h-3.5 text-red-400" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                )}
                <span className="text-xs font-semibold">{team.name}</span>
              </div>
              <span className="text-xs font-mono font-bold text-cyan-400">{team.score} {t("points")}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
