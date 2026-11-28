import { Play, Sparkles, FolderHeart } from "lucide-react";
import { Button, Select } from "@/components/ui";
import { PictureRevealMode, PictureSet } from "@/modes/types";
import { useT } from "@/contexts/I18nContext";

export interface GuessPictureSetupActions {
  onPrimarySetChange: (setId: string) => void;
  onSecondarySetChange: (setId: string) => void;
  onRevealModeChange: (mode: PictureRevealMode) => void;
  onTotalRoundsChange: (rounds: number) => void;
  onStart: () => void;
}

export interface GuessPictureSetupPanelProps {
  sets: PictureSet[];
  primarySetId: string;
  secondarySetId: string;
  revealMode: PictureRevealMode;
  activeItemsCount: number;
  canStart: boolean;
  actions: GuessPictureSetupActions;
}

export function SetupPanel({
  sets,
  primarySetId,
  secondarySetId,
  revealMode,
  activeItemsCount,
  canStart,
  actions,
}: GuessPictureSetupPanelProps) {
  const t = useT();
  const set1 = sets.find((s) => s.id === primarySetId);
  const set2 = sets.find((s) => s.id === secondarySetId);
  const availablePicturesCount =
    primarySetId === secondarySetId
      ? set1
        ? set1.items.length
        : sets.flatMap((s) => s.items).length
      : (set1?.items.length || 0) + (set2?.items.length || 0);

  return (
    <div className="bg-card/80 dark:bg-zinc-900/40 border border-border/80 rounded-2xl p-4 flex flex-col gap-3">
      <span className="text-xs font-bold text-cyan-700 dark:text-cyan-400 uppercase tracking-wider font-sans flex items-center gap-1.5">
        <Sparkles className="w-3.5 h-3.5" />
        {t("sessionConfiguration")}
      </span>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="flex flex-col gap-1">
          <label className="text-xs text-foreground/90 font-sans font-medium flex items-center gap-1">
            <FolderHeart className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400" />
            {t("primaryCategoryLabel")}
          </label>
          <Select
            value={primarySetId}
            onChange={(e) => actions.onPrimarySetChange(e.target.value)}
            aria-label={t("primaryCategoryLabel")}
            className="focus:border-cyan-500/60 focus:ring-cyan-500/40"
          >
            {sets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.items.length} {t("picsCount")})
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-foreground/90 font-sans font-medium flex items-center gap-1">
            <FolderHeart className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            {t("secondaryCategoryLabel")}
          </label>
          <Select
            value={secondarySetId}
            onChange={(e) => actions.onSecondarySetChange(e.target.value)}
            aria-label={t("secondaryCategoryLabel")}
            className="focus:border-rose-500/60 focus:ring-rose-500/40"
          >
            {sets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.items.length} {t("picsCount")})
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-foreground/90 font-sans font-medium">
            {t("revealEffectMode")}
          </label>
          <Select
            value={revealMode}
            onChange={(e) => actions.onRevealModeChange(e.target.value as PictureRevealMode)}
            aria-label={t("revealEffectMode")}
            className="focus:border-cyan-500/60 focus:ring-cyan-500/40"
          >
            <option value={PictureRevealMode.Zoom}>{t("zoomMode")}</option>
            <option value={PictureRevealMode.Blur}>{t("blurMode")}</option>
            <option value={PictureRevealMode.Random}>{t("randomMode")}</option>
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-foreground/90 font-sans font-medium">
            {t("totalRounds")}
          </label>
          <Select
            value={activeItemsCount}
            onChange={(e) => actions.onTotalRoundsChange(parseInt(e.target.value, 10))}
            aria-label={t("totalRounds")}
            className="font-mono focus:border-cyan-500/60 focus:ring-cyan-500/40"
          >
            <option value={5}>5 {t("rounds")}</option>
            <option value={10}>10 {t("rounds")}</option>
            <option value={15}>15 {t("rounds")}</option>
            <option value={20}>20 {t("rounds")}</option>
            <option value={availablePicturesCount}>
              {t("catAll")} ({availablePicturesCount})
            </option>
          </Select>
        </div>
      </div>

      <Button
        variant="primary"
        onClick={actions.onStart}
        disabled={!canStart}
        className="w-full min-h-11 py-2.5 flex items-center justify-center gap-2 cursor-pointer mt-1 font-bold text-xs"
      >
        <Play className="w-4 h-4 fill-current" /> {t("pictureStartGame")} (
        {activeItemsCount} {t("picsCount")})
      </Button>
    </div>
  );
}
