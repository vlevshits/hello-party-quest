import { Image as ImageIcon, Play, RotateCcw, Eye } from "lucide-react";
import { Button } from "@/components/ui";
import { GuessPictureStatus, PictureItem, PictureSet } from "@/modes/types";
import { useT } from "@/contexts/I18nContext";

export interface GuessPictureRoundActions {
  onNextStage: () => void;
  onNextPicture: () => void;
  onResetPicture: () => void;
}

export interface GuessPictureRoundPanelProps {
  currentStage: number;
  stagePoints: number;
  currentItemIndex: number;
  totalItems: number;
  currentSet: PictureSet | null | undefined;
  currentPicture: PictureItem | null | undefined;
  status: GuessPictureStatus;
  actions: GuessPictureRoundActions;
}

export function RoundPanel({
  currentStage,
  stagePoints,
  currentItemIndex,
  totalItems,
  currentSet,
  currentPicture,
  status,
  actions,
}: GuessPictureRoundPanelProps) {
  const t = useT();

  return (
    <div className="bg-card/80 dark:bg-zinc-900/40 border border-border/80 rounded-2xl p-4 flex flex-col gap-4">
      <div className="flex items-center justify-between border-b border-border/60 pb-3">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider font-sans text-muted-foreground">
            {t("stageLabel")} {currentStage} / 3
          </span>
          <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 dark:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 text-[10px] font-bold font-mono">
            +{stagePoints} {stagePoints === 1 ? t("pointSingular") : t("points")}
          </span>
        </div>

        <span className="text-[10px] text-muted-foreground font-mono">
          {t("pictureProgress")} {currentItemIndex + 1} / {totalItems}
        </span>
      </div>

      {currentSet && (
        <div className="flex flex-col items-center justify-center p-2.5 rounded-2xl bg-muted/50 dark:bg-zinc-950/80 border border-cyan-500/30 text-center gap-0.5 shadow-inner">
          <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-700 dark:text-cyan-400 flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
            {t("categoryFilter")}
          </span>
          <h3 className="text-sm md:text-base font-black text-foreground tracking-tight">
            {currentSet.name}
          </h3>
        </div>
      )}

      {currentPicture && (
        <div className="flex items-center justify-center py-1">
          <div className="w-48 h-32 rounded-2xl overflow-hidden border border-cyan-500/40 shadow-xl bg-muted dark:bg-zinc-950 flex items-center justify-center">
            <img
              src={currentPicture.imageUrl}
              alt={currentPicture.title || t("modeGuessPicture")}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      )}

      {status !== GuessPictureStatus.Buzzed && (
        <div className="flex items-center gap-3 flex-wrap">
          <Button
            variant="primary"
            onClick={actions.onNextStage}
            disabled={
              currentStage >= 3 ||
              status === GuessPictureStatus.PictureSuccess ||
              status === GuessPictureStatus.PictureFailed
            }
            className="flex-1 min-h-11 bg-cyan-700 hover:bg-cyan-800 disabled:opacity-40 disabled:hover:bg-cyan-700 text-white dark:bg-cyan-700 dark:hover:bg-cyan-600 dark:text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-cyan-950/40 cursor-pointer text-xs"
          >
            <Eye className="w-4 h-4" /> {t("pictureNextStageBtn")}
          </Button>

          <Button
            variant="primary"
            onClick={actions.onNextPicture}
            disabled={
              currentItemIndex >= totalItems - 1 ||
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
            onClick={actions.onResetPicture}
            className="min-h-11 py-2.5 px-4 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> {t("restartRound")}
          </Button>
        </div>
      )}
    </div>
  );
}
