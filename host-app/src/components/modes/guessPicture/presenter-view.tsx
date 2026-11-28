import { memo, useEffect, useState } from "react";
import {
  Image as ImageIcon,
  Trophy,
  Sparkles,
  Clock,
  CheckCircle,
  XCircle,
  Lock,
  ZoomIn,
  Eye,
} from "lucide-react";
import {
  GuessPictureStatus,
  PictureRevealMode,
  GameStateSync,
  ButtonBox,
  GuessPictureSyncItem,
} from "../../../modes/types";
import { useT } from "../../../contexts/I18nContext";
import { ProjectorCardGrid } from "../../ProjectorView/projector-card-grid";

interface GuessPicturePresenterViewProps {
  guessPictureState?: GameStateSync["guessPicture"];
  boxes?: ButtonBox[];
}

export const PresenterView = memo(function PresenterView({
  guessPictureState,
  boxes: _boxes = [],
}: GuessPicturePresenterViewProps) {
  const t = useT();
  const status = guessPictureState?.status;
  const stageStartedAt = guessPictureState?.stageStartedAt ?? null;
  const pausedElapsedMs = guessPictureState?.pausedElapsedMs ?? 0;

  const [liveElapsedMs, setLiveElapsedMs] = useState<number>(pausedElapsedMs);

  useEffect(() => {
    if (status === GuessPictureStatus.Guessing && stageStartedAt !== null) {
      setLiveElapsedMs(Math.max(0, Date.now() - stageStartedAt));
      const interval = setInterval(() => {
        setLiveElapsedMs(Math.max(0, Date.now() - stageStartedAt));
      }, 200);
      return () => clearInterval(interval);
    }
    setLiveElapsedMs(pausedElapsedMs);
  }, [status, stageStartedAt, pausedElapsedMs]);

  if (!guessPictureState) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-muted-foreground font-mono">
        <ImageIcon className="w-12 h-12 mb-3 animate-pulse text-muted-foreground" />
        <span>{t("projectorWaiting")}</span>
      </div>
    );
  }

  const {
    currentPicture,
    currentItemIndex,
    totalCount,
    currentStage,
    revealMode,
    effectiveRevealMode,
    activeCategoryTitle,
    primaryCategoryTitle,
    secondaryCategoryTitle,
    isDualCategory,
    activeTeamId,
    teams,
  } = guessPictureState;

  const effectiveMode = effectiveRevealMode || revealMode;
  const activeTeam = activeTeamId ? teams[activeTeamId] : null;
  const stagePoints = currentStage === 1 ? 3 : currentStage === 2 ? 2 : 1;

  const getPictureFilename = (picture: GuessPictureSyncItem | null) => {
    if (!picture) return "";
    if (picture.title && picture.title.trim().length > 0) return picture.title;
    if (picture.imageUrl.startsWith("data:")) return "";
    try {
      const urlParts = picture.imageUrl.split("/");
      const rawFileName = urlParts[urlParts.length - 1] || "";
      const decodedName = decodeURIComponent(rawFileName);
      return (decodedName.split("?")[0] ?? "").replace(/\.[^/.]+$/, "");
    } catch {
      return "";
    }
  };

  const formatTime = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  };

  if (status === GuessPictureStatus.Idle) {
    return (
      <div className="w-full max-w-4xl flex flex-col items-center justify-center text-center gap-6 py-16 animate-in fade-in duration-300">
        <div className="w-20 h-20 rounded-3xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-700 dark:text-cyan-400 shadow-2xl shadow-cyan-500/15 dark:shadow-cyan-950/50">
          <ImageIcon className="w-10 h-10 animate-pulse" />
        </div>

        <div className="flex flex-col items-center gap-2">
          <h1 className="text-4xl md:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-zinc-900 via-cyan-700 to-zinc-700 dark:from-zinc-100 dark:via-cyan-100 dark:to-zinc-300 tracking-tight">
            {t("modeGuessPicture")}
          </h1>
          <p className="text-sm md:text-base text-muted-foreground font-sans max-w-lg leading-relaxed">
            {t("modeGuessPictureDesc")}
          </p>

          {isDualCategory && primaryCategoryTitle && secondaryCategoryTitle && (
            <div className="mt-2 flex items-center gap-2.5 px-5 py-2 rounded-2xl bg-card/85 dark:bg-zinc-900/80 border border-cyan-500/40 text-xs font-bold text-foreground shadow-xl">
              <span className="text-cyan-700 dark:text-cyan-400">{primaryCategoryTitle}</span>
              <span className="text-muted-foreground font-mono text-xs uppercase font-black">
                {t("versusLabel")}
              </span>
              <span className="text-rose-600 dark:text-rose-400">{secondaryCategoryTitle}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-card/80 dark:bg-zinc-900/60 border border-border text-xs font-bold text-muted-foreground font-mono tracking-widest uppercase shadow-lg">
          <Sparkles className="w-4 h-4 text-cyan-700 dark:text-cyan-400 animate-spin" />
          <span>{t("statusWaiting")}</span>
        </div>
      </div>
    );
  }

  if (
    status === GuessPictureStatus.PictureSuccess ||
    status === GuessPictureStatus.PictureFailed
  ) {
    const isSuccess = status === GuessPictureStatus.PictureSuccess;
    const caption = getPictureFilename(currentPicture);

    return (
      <div className="w-full max-w-5xl flex flex-col items-center justify-center gap-6 py-4 animate-in zoom-in-95 duration-300">
        <div className="flex flex-col items-center text-center gap-2">
          <div
            className={`flex items-center gap-2 px-6 py-2 rounded-full border text-sm font-extrabold uppercase tracking-widest shadow-xl ${isSuccess
                ? "bg-emerald-500/15 dark:bg-emerald-500/20 border-emerald-500/50 text-emerald-700 dark:text-emerald-300 shadow-emerald-500/10 dark:shadow-emerald-950/40"
                : "bg-red-500/15 dark:bg-red-500/20 border-red-500/50 text-red-700 dark:text-red-300 shadow-red-500/10 dark:shadow-red-950/40"
              }`}
          >
            {isSuccess ? (
              <>
                <CheckCircle className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                <span>{t("pictureSuccess")}</span>
              </>
            ) : (
              <>
                <XCircle className="w-5 h-5 text-red-600 dark:text-red-400" />
                <span>{t("pictureFailed")}</span>
              </>
            )}
          </div>

          <span className="text-xs text-muted-foreground font-mono mt-1">
            {t("pictureProgress")} {currentItemIndex + 1} / {totalCount} •{" "}
            {formatTime(liveElapsedMs)}
          </span>
        </div>

        <div className="w-full bg-card/85 dark:bg-zinc-900/40 border border-border/80 backdrop-blur-xl rounded-3xl p-6 md:p-8 flex flex-col items-center text-center gap-5 shadow-2xl shadow-cyan-500/10 dark:shadow-cyan-950/20 max-w-4xl mx-auto">
          {activeCategoryTitle && (
            <span className="text-xs font-bold text-cyan-700 dark:text-cyan-400 uppercase tracking-widest font-sans flex items-center gap-1.5 shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
              {activeCategoryTitle}
            </span>
          )}

          {currentPicture && (
            <div className="relative w-full max-w-3xl aspect-[16/10] bg-muted dark:bg-zinc-950 rounded-2xl overflow-hidden border border-cyan-500/40 shadow-2xl flex items-center justify-center">
              <img
                src={currentPicture.imageUrl}
                alt={caption || t("modeGuessPicture")}
                className="w-full h-full object-cover"
              />
              {isSuccess && caption && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-5 py-2 rounded-2xl bg-zinc-950/85 border border-zinc-700/80 backdrop-blur-md shadow-2xl text-center max-w-[90%] font-bold text-sm text-zinc-100 font-sans tracking-wide">
                  {caption}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="w-full bg-card/80 dark:bg-zinc-900/30 border border-border/80 backdrop-blur-md rounded-3xl p-6 shadow-xl">
          <div className="flex items-center justify-between mb-4 border-b border-border/80 pb-3">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider font-sans flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              {t("scoreboard")}
            </span>
          </div>

          <ProjectorCardGrid defaultAutoMax={4} gap="md" className="w-full">
            {Object.values(teams).map((team) => (
              <div
                key={team.id}
                className="w-full h-full p-4 rounded-2xl bg-muted/50 dark:bg-zinc-950/80 border border-border flex flex-col items-center text-center gap-1 shadow-lg"
              >
                <span className="text-xs font-bold text-foreground">{team.name}</span>
                <span className="text-2xl font-black font-mono text-cyan-700 dark:text-cyan-400">{team.score}</span>
                <span className="text-xs text-muted-foreground font-sans">{t("points")}</span>
              </div>
            ))}
          </ProjectorCardGrid>
        </div>
      </div>
    );
  }

  const getPictureStyle = () => {
    if (effectiveMode === PictureRevealMode.Blur) {
      const blurPx = currentStage === 1 ? 45 : currentStage === 2 ? 24 : 10;
      return {
        filter: `blur(${blurPx}px)`,
        transform: "scale(1.05)",
      };
    }
    const scale = currentStage === 1 ? 8.5 : currentStage === 2 ? 4.8 : 2.2;
    const zoomX = currentPicture?.zoomPoint?.x ?? 50;
    const zoomY = currentPicture?.zoomPoint?.y ?? 50;
    return {
      transform: `scale(${scale})`,
      transformOrigin: `${zoomX}% ${zoomY}%`,
      filter: "blur(0px)",
    };
  };

  return (
    <div className="w-full max-w-5xl flex flex-col items-center justify-center gap-8 py-4">
      <div className="w-full flex items-center justify-between bg-card/80 dark:bg-zinc-900/30 border border-border/80 backdrop-blur-md rounded-2xl px-6 py-3 shadow-lg">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider font-sans">
            {t("pictureProgress")} {currentItemIndex + 1} / {totalCount}
          </span>
          <span className="px-3 py-1 rounded-full bg-cyan-500/15 dark:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 text-xs font-extrabold font-mono flex items-center gap-1.5">
            {effectiveMode === PictureRevealMode.Zoom ? (
              <ZoomIn className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            {t("stageLabel")} {currentStage} (+{stagePoints}{" "}
            {stagePoints === 1 ? t("pointSingular") : t("points")})
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-foreground">
          <Clock className="w-4 h-4 text-cyan-700 dark:text-cyan-400 animate-pulse" />
          <span>{formatTime(liveElapsedMs)}</span>
        </div>
      </div>

      <div className="w-full bg-card/85 dark:bg-zinc-900/40 border border-border/80 backdrop-blur-xl rounded-3xl p-6 md:p-8 flex flex-col items-center justify-center gap-6 shadow-2xl shadow-cyan-500/10 dark:shadow-cyan-950/20 min-h-[320px]">
        {isDualCategory && primaryCategoryTitle && secondaryCategoryTitle ? (
          <span className="text-xs font-bold text-foreground uppercase tracking-widest font-sans flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-700 dark:text-cyan-400" />
            <span className="text-cyan-700 dark:text-cyan-400">{primaryCategoryTitle}</span>
            <span className="text-muted-foreground font-mono text-xs uppercase font-black">
              {t("versusLabel")}
            </span>
            <span className="text-rose-600 dark:text-rose-400">{secondaryCategoryTitle}</span>
          </span>
        ) : (
          activeCategoryTitle && (
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest font-sans flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-700 dark:text-cyan-400" />
              {activeCategoryTitle}
            </span>
          )
        )}

        {currentPicture ? (
          <div className="relative w-full max-w-3xl aspect-[16/10] bg-muted dark:bg-zinc-950 rounded-2xl overflow-hidden border border-cyan-500/40 shadow-2xl flex items-center justify-center">
            <img
              src={currentPicture.imageUrl}
              alt={t("modeGuessPicture")}
              className="w-full h-full object-cover transition-all duration-700 ease-out select-none"
              style={getPictureStyle()}
            />
          </div>
        ) : (
          <div className="text-muted-foreground font-mono text-sm">{t("noPicturesUploaded")}</div>
        )}
      </div>

      {status === GuessPictureStatus.Buzzed && activeTeam ? (
        <div className="w-full bg-amber-500/10 border-2 border-amber-500/60 rounded-3xl p-6 flex flex-col items-center justify-center gap-2 text-center shadow-2xl shadow-amber-500/15 dark:shadow-amber-950/50 animate-in zoom-in-95 duration-200">
          <span className="text-xs font-black uppercase tracking-widest text-amber-700 dark:text-amber-400 relative inline-flex items-center justify-center">
            <span className="absolute -left-6 w-2.5 h-2.5 rounded-full bg-amber-500 dark:bg-amber-400 animate-ping" />
            <span className="absolute -left-6 w-2.5 h-2.5 rounded-full bg-amber-500 dark:bg-amber-400" />
            <span>{t("buzzedIn")}</span>
          </span>
          <h2 className="text-3xl md:text-4xl font-black text-foreground">{activeTeam.name}</h2>
        </div>
      ) : (
        <ProjectorCardGrid defaultAutoMax={4} gap="sm" className="w-full">
          {Object.values(teams).map((team) => (
            <div
              key={team.id}
              className={`w-full h-full p-3 rounded-2xl border flex items-center justify-between ${team.isLockedOut
                  ? "bg-red-500/10 dark:bg-red-950/20 border-red-500/30 text-red-700 dark:text-red-400 opacity-60"
                  : "bg-card/80 dark:bg-zinc-900/30 border-border/80 text-foreground"
                }`}
            >
              <div className="flex items-center gap-2">
                {team.isLockedOut ? (
                  <Lock className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
                )}
                <span className="text-xs font-semibold">{team.name}</span>
              </div>
              <span className="text-xs font-mono font-bold text-cyan-700 dark:text-cyan-400">
                {team.score} {t("points")}
              </span>
            </div>
          ))}
        </ProjectorCardGrid>
      )}
    </div>
  );
});
