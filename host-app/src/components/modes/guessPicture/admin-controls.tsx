import { useEffect, useState, useRef } from "react";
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
  Plus,
  Trash2,
  Upload,
  AlertCircle
} from "lucide-react";
import { useGuessPictureMode } from "../../../modes/guessPicture";
import { Button } from "../../ui/button/button";
import { Scoreboard } from "../../ui/display/scoreboard";
import {
  GuessPictureStatus,
  PictureRevealMode,
  GameStateSync,
  ButtonBox
} from "../../../modes/types";

interface GuessPictureAdminControlsProps {
  boxes?: ButtonBox[];
  t: (key: any) => string;
  language: "en" | "ru";
  onRoundActiveChange?: (isActive: boolean) => void;
  onGameStateChange?: (state: GameStateSync) => void;
}

export function GuessPictureAdminControls({
  boxes = [],
  t,
  language: _language,
  onRoundActiveChange,
  onGameStateChange
}: GuessPictureAdminControlsProps) {
  const {
    gameState,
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
    deletePictureSet,
    addPictureToSet,
    removePictureFromSet,
    startPictureSession
  } = useGuessPictureMode({ boxes });

  const [isManagerOpen, setIsManagerOpen] = useState(false);
  const [newSetName, setNewSetName] = useState("");
  const [selectedManagerSetId, setSelectedManagerSetId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
      guessPictureState: gameState
    });
  }, [gameState, onGameStateChange]);

  // Format stopwatch elapsed time (same format as guessMovie)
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

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !selectedManagerSetId) return;

    Array.from(files).forEach((file) => {
      const cleanTitle = file.name.replace(/\.[^/.]+$/, "");
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        if (result) {
          addPictureToSet(selectedManagerSetId, result, cleanTitle);
        }
      };
      reader.readAsDataURL(file);
    });

    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleCreateSet = () => {
    if (!newSetName.trim()) return;
    const created = addPictureSet(newSetName);
    setNewSetName("");
    setSelectedManagerSetId(created.id);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Mode Header - Matched to GuessMovie */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <ImageIcon className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-zinc-100">{t("modeGuessPicture")}</h4>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Stopwatch metric readout */}
          {status !== GuessPictureStatus.Idle && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-950/80 border border-zinc-800 rounded-xl text-xs font-mono text-zinc-200">
              <Timer className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
              <span>{formatTime(elapsedTimeMs)}</span>
            </div>
          )}
          {status !== GuessPictureStatus.Idle && (
            <Button
              variant="outline"
              size="sm"
              onClick={resetGame}
              className="gap-1.5 font-semibold text-xs text-red-400 hover:text-red-300 border-red-500/30 hover:bg-red-500/10 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t("resetGame")}</span>
            </Button>
          )}

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsManagerOpen(!isManagerOpen)}
            className="gap-2 font-semibold text-xs cursor-pointer"
          >
            <Settings className="w-4 h-4 text-cyan-400" />
            <span>{t("manageSets")}</span>
          </Button>
        </div>
      </div>

      {/* Category & Image Set Manager Panel */}
      {isManagerOpen && (
        <div className="bg-zinc-900/40 border border-cyan-500/40 rounded-2xl p-4 flex flex-col gap-3 animate-in fade-in duration-200">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
            <span className="text-xs font-bold text-cyan-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
              <FolderHeart className="w-3.5 h-3.5" />
              {t("manageCategoriesTitle")}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder={t("newCategoryPlaceholder")}
              value={newSetName}
              onChange={(e) => setNewSetName(e.target.value)}
              className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-cyan-500/60"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={handleCreateSet}
              className="gap-1 font-bold text-xs"
            >
              <Plus className="w-3.5 h-3.5 text-cyan-400" />
              <span>{t("addCategory")}</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {sets.map(s => (
                <div
                  key={s.id}
                  onClick={() => setSelectedManagerSetId(s.id)}
                  className={`flex items-center justify-between p-2 rounded-xl border cursor-pointer text-xs transition-all ${
                    selectedManagerSetId === s.id
                      ? "bg-cyan-500/15 border-cyan-500/60 text-cyan-200"
                      : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <span className="font-bold truncate">{s.name}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-mono text-zinc-500">{s.items.length} {t("picsCount")}</span>
                    {sets.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deletePictureSet(s.id);
                        }}
                        className="text-zinc-600 hover:text-red-400 p-0.5"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="md:col-span-2 bg-zinc-950/80 border border-zinc-800 rounded-xl p-3 flex flex-col gap-2 min-h-[140px]">
              {selectedManagerSetId ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-zinc-300">
                      {sets.find(s => s.id === selectedManagerSetId)?.name}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs py-1 h-7 gap-1"
                    >
                      <Upload className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{t("uploadPictures")}</span>
                    </Button>
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileUpload}
                      multiple
                      accept="image/*"
                      className="hidden"
                    />
                  </div>

                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-36 overflow-y-auto p-1">
                    {sets.find(s => s.id === selectedManagerSetId)?.items.map(item => (
                      <div key={item.id} className="relative aspect-square rounded-lg overflow-hidden border border-zinc-800 group">
                        <img src={item.imageUrl} alt="preview" className="w-full h-full object-cover" />
                        <button
                          onClick={() => removePictureFromSet(selectedManagerSetId, item.id)}
                          className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-red-400 transition-opacity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    {sets.find(s => s.id === selectedManagerSetId)?.items.length === 0 && (
                      <div className="col-span-full py-6 text-center text-xs text-zinc-500 font-mono">
                        {t("emptySetUploadPrompt")}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-xs text-zinc-500 font-mono">
                  {t("selectSetToUploadPrompt")}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Session Setup Options (Before Game Starts or in Idle) - Matched to GuessMovie */}
      {status === GuessPictureStatus.Idle && (() => {
        const set1 = sets.find(s => s.id === primarySetId);
        const set2 = sets.find(s => s.id === secondarySetId);
        const availablePicturesCount = primarySetId === secondarySetId
          ? (set1 ? set1.items.length : sets.flatMap(s => s.items).length)
          : (set1?.items.length || 0) + (set2?.items.length || 0);

        return (
          <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex flex-col gap-3">
            <span className="text-xs font-bold text-cyan-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              {t("sessionConfiguration")}
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Category 1 Selector */}
              <div className="flex flex-col gap-1">
                <label className="text-xs text-zinc-300 font-sans font-medium flex items-center gap-1">
                  <FolderHeart className="w-3.5 h-3.5 text-cyan-400" />
                  {t("primaryCategoryLabel")}
                </label>
                <select
                  value={primarySetId}
                  onChange={(e) => setPrimarySetId(e.target.value)}
                  className="px-3 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 focus:outline-none focus:border-cyan-500/60 cursor-pointer"
                >
                  {sets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.items.length} {t("picsCount")})
                    </option>
                  ))}
                </select>
              </div>

              {/* Category 2 Selector */}
              <div className="flex flex-col gap-1">
                <label className="text-xs text-zinc-300 font-sans font-medium flex items-center gap-1">
                  <FolderHeart className="w-3.5 h-3.5 text-rose-400" />
                  {t("secondaryCategoryLabel")}
                </label>
                <select
                  value={secondarySetId}
                  onChange={(e) => setSecondarySetId(e.target.value)}
                  className="px-3 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 focus:outline-none focus:border-rose-500/60 cursor-pointer"
                >
                  {sets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.items.length} {t("picsCount")})
                    </option>
                  ))}
                </select>
              </div>

              {/* Reveal Mode Selector */}
              <div className="flex flex-col gap-1">
                <label className="text-xs text-zinc-300 font-sans font-medium">{t("revealEffectMode")}</label>
                <select
                  value={revealMode}
                  onChange={(e) => setRevealMode(e.target.value as PictureRevealMode)}
                  className="px-3 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 focus:outline-none focus:border-cyan-500/60 cursor-pointer"
                >
                  <option value={PictureRevealMode.Zoom}>{t("zoomMode")}</option>
                  <option value={PictureRevealMode.Blur}>{t("blurMode")}</option>
                  <option value={PictureRevealMode.Random}>{t("randomMode")}</option>
                </select>
              </div>

              {/* Total Rounds Selector */}
              <div className="flex flex-col gap-1">
                <label className="text-xs text-zinc-300 font-sans font-medium">{t("totalRounds")}</label>
                <select
                  value={activeItems.length}
                  onChange={(e) => setTotalRounds(parseInt(e.target.value, 10))}
                  className="px-3 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 focus:outline-none focus:border-cyan-500/60 font-mono cursor-pointer"
                >
                  <option value={5}>5 {t("rounds")}</option>
                  <option value={10}>10 {t("rounds")}</option>
                  <option value={15}>15 {t("rounds")}</option>
                  <option value={20}>20 {t("rounds")}</option>
                  <option value={availablePicturesCount}>{t("catAll")} ({availablePicturesCount})</option>
                </select>
              </div>
            </div>

          {boxes.length === 0 && (
            <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center gap-2.5 text-xs text-amber-300 font-medium">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{t("connectDevicesToStart")}</span>
            </div>
          )}

          <Button
            variant="primary"
            onClick={startPictureSession}
            disabled={activeItems.length === 0 || boxes.length === 0}
            className="w-full py-2.5 flex items-center justify-center gap-2 cursor-pointer mt-1 font-bold text-xs"
          >
            <Play className="w-4 h-4 fill-current" /> {t("pictureStartGame")} ({activeItems.length} {t("picsCount")})
          </Button>
        </div>
      );
    })()}

      {/* Main Game Stage Card (Only active when session has started) - Matched to GuessMovie */}
      {status !== GuessPictureStatus.Idle && (
        <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-4 flex flex-col gap-4">
          {/* Stage & Points Indicator */}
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

          {/* Current Category Banner */}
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

          {/* Picture Thumbnail Preview in Admin Controls */}
          {currentPicture && (
            <div className="flex items-center justify-center py-1">
              <div className="w-48 h-32 rounded-2xl overflow-hidden border border-cyan-500/40 shadow-xl bg-zinc-950 flex items-center justify-center">
                <img src={currentPicture.imageUrl} alt="preview" className="w-full h-full object-cover" />
              </div>
            </div>
          )}

          {/* Buzzed Spotlight or Status Text - Matched to GuessMovie */}
          {status === GuessPictureStatus.Buzzed && activeTeam && (
            <div className="p-4 bg-amber-500/10 border border-amber-500/40 rounded-2xl flex flex-col items-center justify-center gap-3 text-center animate-in zoom-in-95 duration-200">
              <span className="text-xs font-bold text-amber-300 uppercase tracking-wider relative inline-flex items-center justify-center">
                <span className="absolute -left-5 w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
                <span className="absolute -left-5 w-2.5 h-2.5 rounded-full bg-amber-400" />
                <span>{t("buzzedIn")}</span>
              </span>
              <h3 className="text-lg font-extrabold text-zinc-100">{activeTeam.name}</h3>

              {/* Admin Action Buttons: Correct / Incorrect - Matched to GuessMovie */}
              <div className="flex items-center gap-3 w-full max-w-sm mt-1">
                <Button
                  variant="primary"
                  onClick={handleCorrect}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5" /> {t("pictureCorrectBtn")} (+{stagePoints})
                </Button>
                <Button
                  variant="secondary"
                  onClick={handleIncorrect}
                  className="flex-1 bg-red-600 hover:bg-red-500 text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-red-950/40 cursor-pointer"
                >
                  <XCircle className="w-5 h-5" /> {t("pictureIncorrectBtn")}
                </Button>
              </div>
            </div>
          )}

          {/* Stage Progression & Round Actions */}
          {status !== GuessPictureStatus.Buzzed && (
            <div className="flex items-center gap-3">
              <Button
                variant="primary"
                onClick={nextStage}
                disabled={currentStage >= 3 || status === GuessPictureStatus.PictureSuccess || status === GuessPictureStatus.PictureFailed}
                className="flex-1 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 disabled:hover:bg-cyan-600 text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-cyan-950/40 cursor-pointer text-xs"
              >
                <Eye className="w-4 h-4" /> {t("pictureNextStageBtn")}
              </Button>

              <Button
                variant="primary"
                onClick={nextPicture}
                disabled={
                  currentItemIndex >= activeItems.length - 1 ||
                  (status !== GuessPictureStatus.PictureSuccess && status !== GuessPictureStatus.PictureFailed && currentStage < 3)
                }
                className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:hover:bg-emerald-600 text-white font-extrabold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 cursor-pointer text-xs"
              >
                <Play className="w-4 h-4 fill-current" /> {t("nextPictureBtn")}
              </Button>

              <Button
                variant="secondary"
                onClick={resetPicture}
                className="py-2.5 px-4 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> {t("restartRound")}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Scoreboard Block (Identical to GuessMovie) */}
      {status !== GuessPictureStatus.Idle && (
        <Scoreboard
          teams={Object.values(teams)}
          activeTeamId={activeTeamId}
          t={t}
          showReset={false}
        />
      )}
    </div>
  );
}

export { GuessPictureAdminControls as AdminControls };
