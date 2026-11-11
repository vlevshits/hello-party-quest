import { useEffect, useState, lazy, Suspense } from "react";
import {
  Image as ImageIcon,
  Play,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Settings,
  Timer,
  Sparkles,
  FolderHeart,
  Eye,
  ChevronDown,
} from "lucide-react";
import { useGuessPictureMode } from "../../../modes/guessPicture";
import { Button } from "../../ui/button/button";
import { Scoreboard } from "../../ui/display/scoreboard";
import {
  GuessPictureStatus,
  PictureRevealMode,
  GameStateSync,
  ButtonBox,
} from "../../../modes/types";
import { Language, TranslateFn } from "../../../hooks/useI18n";
import { TeamManagerHook } from "../../../hooks/useTeamManager";

const PictureManagerModal = lazy(() =>
  import("../../PictureManager/picture-manager-modal").then((m) => ({
    default: m.PictureManagerModal,
  }))
);

interface GuessPictureAdminControlsProps {
  boxes?: ButtonBox[];
  t: TranslateFn;
  language: Language;
  isMasterPaused?: boolean;
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
  teamManager?: TeamManagerHook;
}

export function GuessPictureAdminControls({
  boxes = [],
  t,
  language,
  isMasterPaused = false,
  onRoundActiveChange,
  onGameStateChange,
  teamManager,
}: GuessPictureAdminControlsProps) {
  const {
    gameState,
    syncState,
    currentPicture,
    currentSet,
    stagePoints,
    nextStage,
    handleCorrect,
    handleIncorrect,
    nextPicture,
    resetPicture,
    resetGame,
    setRevealMode,
    setPrimarySetId,
    setSecondarySetId,
    setTotalRounds,
    addPictureSet,
    updatePictureSet,
    deletePictureSet,
    addPictureToSet,
    addPicturesToSet,
    updatePictureInSet,
    removePictureFromSet,
    startPictureSession,
    exportSetsToJson,
    importSetsFromJson,
  } = useGuessPictureMode({ boxes, teamManager, isMasterPaused });

  const [isManagerOpen, setIsManagerOpen] = useState(false);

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
    elapsedTimeMs,
  } = gameState;

  const isActive =
    status === GuessPictureStatus.Guessing ||
    status === GuessPictureStatus.Buzzed ||
    status === GuessPictureStatus.PictureSuccess ||
    status === GuessPictureStatus.PictureFailed;

  useEffect(() => {
    onRoundActiveChange?.(isActive);
  }, [isActive, onRoundActiveChange]);

  useEffect(() => {
    onGameStateChange?.({
      guessPictureState: syncState,
    });
  }, [syncState, onGameStateChange]);

  const formatTime = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const tenths = Math.floor((ms % 1000) / 100);
    return `${minutes.toString().padStart(2, "0")}:${seconds
      .toString()
      .padStart(2, "0")}.${tenths}`;
  };

  const activeTeam = activeTeamId ? teams[activeTeamId] : null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <ImageIcon className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-zinc-100">{t("modeGuessPicture")}</h4>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {status !== GuessPictureStatus.Idle && (
            <div className="flex items-center gap-1.5 min-h-11 px-3 py-1.5 bg-zinc-950/80 border border-zinc-800 rounded-xl text-xs font-mono text-zinc-200">
              <Timer className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
              <span>{formatTime(elapsedTimeMs)}</span>
            </div>
          )}
          {status !== GuessPictureStatus.Idle && (
            <Button
              variant="outline"
              size="sm"
              onClick={resetGame}
              className="min-h-11 gap-1.5 font-semibold text-xs text-red-400 hover:text-red-300 border-red-500/30 hover:bg-red-500/10 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t("resetGame")}</span>
            </Button>
          )}

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsManagerOpen(true)}
            className="min-h-11 gap-2 font-semibold text-xs cursor-pointer"
          >
            <Settings className="w-4 h-4 text-cyan-400" />
            <span>{t("manageSets")}</span>
          </Button>
        </div>
      </div>

      {status === GuessPictureStatus.Idle &&
        (() => {
          const set1 = sets.find((s) => s.id === primarySetId);
          const set2 = sets.find((s) => s.id === secondarySetId);
          const availablePicturesCount =
            primarySetId === secondarySetId
              ? set1
                ? set1.items.length
                : sets.flatMap((s) => s.items).length
              : (set1?.items.length || 0) + (set2?.items.length || 0);

          return (
            <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex flex-col gap-3">
              <span className="text-xs font-bold text-cyan-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                {t("sessionConfiguration")}
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-zinc-300 font-sans font-medium flex items-center gap-1">
                    <FolderHeart className="w-3.5 h-3.5 text-cyan-400" />
                    {t("primaryCategoryLabel")}
                  </label>
                  <div className="relative w-full">
                    <select
                      value={primarySetId}
                      onChange={(e) => setPrimarySetId(e.target.value)}
                      className="w-full min-h-11 pl-3 pr-8 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 appearance-none focus:outline-none focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/40 cursor-pointer transition-all"
                    >
                      {sets.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.items.length} {t("picsCount")})
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs text-zinc-300 font-sans font-medium flex items-center gap-1">
                    <FolderHeart className="w-3.5 h-3.5 text-rose-400" />
                    {t("secondaryCategoryLabel")}
                  </label>
                  <div className="relative w-full">
                    <select
                      value={secondarySetId}
                      onChange={(e) => setSecondarySetId(e.target.value)}
                      className="w-full min-h-11 pl-3 pr-8 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 appearance-none focus:outline-none focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/40 cursor-pointer transition-all"
                    >
                      {sets.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.items.length} {t("picsCount")})
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs text-zinc-300 font-sans font-medium">
                    {t("revealEffectMode")}
                  </label>
                  <div className="relative w-full">
                    <select
                      value={revealMode}
                      onChange={(e) => setRevealMode(e.target.value as PictureRevealMode)}
                      className="w-full min-h-11 pl-3 pr-8 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 appearance-none focus:outline-none focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/40 cursor-pointer transition-all"
                    >
                      <option value={PictureRevealMode.Zoom}>{t("zoomMode")}</option>
                      <option value={PictureRevealMode.Blur}>{t("blurMode")}</option>
                      <option value={PictureRevealMode.Random}>{t("randomMode")}</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs text-zinc-300 font-sans font-medium">
                    {t("totalRounds")}
                  </label>
                  <div className="relative w-full">
                    <select
                      value={activeItems.length}
                      onChange={(e) => setTotalRounds(parseInt(e.target.value, 10))}
                      className="w-full min-h-11 pl-3 pr-8 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 appearance-none focus:outline-none focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/40 font-mono cursor-pointer transition-all"
                    >
                      <option value={5}>5 {t("rounds")}</option>
                      <option value={10}>10 {t("rounds")}</option>
                      <option value={15}>15 {t("rounds")}</option>
                      <option value={20}>20 {t("rounds")}</option>
                      <option value={availablePicturesCount}>
                        {t("catAll")} ({availablePicturesCount})
                      </option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              <Button
                variant="primary"
                onClick={startPictureSession}
                disabled={activeItems.length === 0 || boxes.length === 0}
                className="w-full min-h-11 py-2.5 flex items-center justify-center gap-2 cursor-pointer mt-1 font-bold text-xs"
              >
                <Play className="w-4 h-4 fill-current" /> {t("pictureStartGame")} (
                {activeItems.length} {t("picsCount")})
              </Button>
            </div>
          );
        })()}

      {status !== GuessPictureStatus.Idle && (
        <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-zinc-800/60 pb-3">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider font-sans text-zinc-500">
                {t("stageLabel")} {currentStage} / 3
              </span>
              <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[10px] font-bold font-mono">
                +{stagePoints} {stagePoints === 1 ? t("pointSingular") : t("points")}
              </span>
            </div>

            <span className="text-[10px] text-zinc-400 font-mono">
              {t("pictureProgress")} {currentItemIndex + 1} / {activeItems.length}
            </span>
          </div>

          {currentSet && (
            <div className="flex flex-col items-center justify-center p-2.5 rounded-2xl bg-zinc-950/80 border border-cyan-500/30 text-center gap-0.5 shadow-inner">
              <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-400 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                {t("categoryFilter")}
              </span>
              <h3 className="text-sm md:text-base font-black text-zinc-100 tracking-tight">
                {currentSet.name}
              </h3>
            </div>
          )}

          {currentPicture && (
            <div className="flex items-center justify-center py-1">
              <div className="w-48 h-32 rounded-2xl overflow-hidden border border-cyan-500/40 shadow-xl bg-zinc-950 flex items-center justify-center">
                <img
                  src={currentPicture.imageUrl}
                  alt={currentPicture.title || t("modeGuessPicture")}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          )}

          {status === GuessPictureStatus.Buzzed && activeTeam && (
            <div className="p-4 bg-amber-500/10 border border-amber-500/40 rounded-2xl flex flex-col items-center justify-center gap-3 text-center animate-in zoom-in-95 duration-200">
              <span className="text-xs font-bold text-amber-300 uppercase tracking-wider relative inline-flex items-center justify-center">
                <span className="absolute -left-5 w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
                <span className="absolute -left-5 w-2.5 h-2.5 rounded-full bg-amber-400" />
                <span>{t("buzzedIn")}</span>
              </span>
              <h3 className="text-lg font-extrabold text-zinc-100">{activeTeam.name}</h3>

              <div className="flex items-center gap-3 w-full max-w-sm mt-1">
                <Button
                  variant="primary"
                  onClick={handleCorrect}
                  className="flex-1 min-h-11 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5" /> {t("pictureCorrectBtn")} (+{stagePoints})
                </Button>
                <Button
                  variant="secondary"
                  onClick={handleIncorrect}
                  className="flex-1 min-h-11 bg-red-600 hover:bg-red-500 text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-red-950/40 cursor-pointer"
                >
                  <XCircle className="w-5 h-5" /> {t("pictureIncorrectBtn")}
                </Button>
              </div>
            </div>
          )}

          {status !== GuessPictureStatus.Buzzed && (
            <div className="flex items-center gap-3 flex-wrap">
              <Button
                variant="primary"
                onClick={nextStage}
                disabled={
                  currentStage >= 3 ||
                  status === GuessPictureStatus.PictureSuccess ||
                  status === GuessPictureStatus.PictureFailed
                }
                className="flex-1 min-h-11 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 disabled:hover:bg-cyan-600 text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-cyan-950/40 cursor-pointer text-xs"
              >
                <Eye className="w-4 h-4" /> {t("pictureNextStageBtn")}
              </Button>

              <Button
                variant="primary"
                onClick={nextPicture}
                disabled={
                  currentItemIndex >= activeItems.length - 1 ||
                  (status !== GuessPictureStatus.PictureSuccess &&
                    status !== GuessPictureStatus.PictureFailed &&
                    currentStage < 3)
                }
                className="flex-1 min-h-11 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:hover:bg-emerald-600 text-white font-extrabold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 cursor-pointer text-xs"
              >
                <Play className="w-4 h-4 fill-current" /> {t("nextPictureBtn")}
              </Button>

              <Button
                variant="secondary"
                onClick={resetPicture}
                className="min-h-11 py-2.5 px-4 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> {t("restartRound")}
              </Button>
            </div>
          )}
        </div>
      )}

      {status !== GuessPictureStatus.Idle && (
        <Scoreboard
          teams={Object.values(teams)}
          activeTeamId={activeTeamId}
          t={t}
          showReset={false}
        />
      )}

      {isManagerOpen && (
        <Suspense fallback={null}>
          <PictureManagerModal
            isOpen={isManagerOpen}
            onClose={() => setIsManagerOpen(false)}
            sets={sets}
            onAddSet={addPictureSet}
            onUpdateSet={updatePictureSet}
            onDeleteSet={deletePictureSet}
            onAddPicture={addPictureToSet}
            onAddPictures={addPicturesToSet}
            onUpdatePicture={updatePictureInSet}
            onRemovePicture={removePictureFromSet}
            onExportJson={exportSetsToJson}
            onImportJson={importSetsFromJson}
            t={t}
            language={language}
          />
        </Suspense>
      )}
    </div>
  );
}

export { GuessPictureAdminControls as AdminControls };
