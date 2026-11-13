import React, { useRef } from "react";
import { Minus, Plus, Upload, Trash2, Image as ImageIcon } from "lucide-react";
import { Button, Input, Switch, SegmentedControl, SettingsRow } from "@/components/ui";
import { optimizeImageFile } from "../../../lib/imageOptimizer";
import { useT } from "../../../contexts/I18nContext";
import { useToast } from "../../../contexts/ToastContext";
import { useAsyncAction } from "../../../hooks/infra/useAsyncAction";
import {
  useProjectorSettingsContext,
  useSettingsActions,
} from "../../../contexts/SettingsContext";
import { ProjectorZoomPreset } from "../../../types/enums";

interface ProjectorTabProps {
  onShowNotification: (msg: string) => void;
}

export function ProjectorTab({ onShowNotification }: ProjectorTabProps) {
  const t = useT();
  const { toast } = useToast();
  const {
    zoom: projectorZoom,
    title: projectorTitle,
    bgImage: projectorBgImage,
    showHeader: projectorShowHeader,
    showFooter: projectorShowFooter,
  } = useProjectorSettingsContext();
  const {
    setProjectorZoom: onProjectorZoomChange,
    setProjectorTitle: onProjectorTitleChange,
    setProjectorBgImage: onProjectorBgImageChange,
    setProjectorShowHeader: onProjectorShowHeaderChange,
    setProjectorShowFooter: onProjectorShowFooterChange,
  } = useSettingsActions();
  const bgFileInputRef = useRef<HTMLInputElement>(null);

  const { run: uploadBgImage, isPending: isUploadingBg } = useAsyncAction(
    async (file: File) => {
      const optimizedUrl = await optimizeImageFile(file, 1920, 0.85);
      onProjectorBgImageChange(optimizedUrl);
      onShowNotification(t("statusSuccess"));
    },
    {
      errorMessage: "Failed to optimize background image:",
      onError: () => toast.error(t("errorImageOptimize")),
    }
  );

  const handleBgFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadBgImage(file);
    if (bgFileInputRef.current) {
      bgFileInputRef.current.value = "";
    }
  };

  return (
    <div className="bg-zinc-900/30 rounded-2xl border border-zinc-800/80 divide-y divide-zinc-800/60 shadow-sm overflow-hidden shrink-0">
      {/* Zoom Stepper */}
      <SettingsRow
        title={t("projectorZoom")}
        description={t("projectorCompanionScreen")}
        control={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl<ProjectorZoomPreset>
              size="md"
              value={projectorZoom as ProjectorZoomPreset}
              onChange={onProjectorZoomChange}
              options={[
                { value: ProjectorZoomPreset.Fit, label: t("presetFit") },
                { value: ProjectorZoomPreset.Normal, label: t("presetNormal") },
                { value: ProjectorZoomPreset.Fill, label: t("presetFill") },
              ]}
              className="bg-zinc-950/80 border-zinc-800 p-1 font-mono"
            />

            <div className="flex items-center bg-zinc-950/80 border border-zinc-800 rounded-xl p-1 shadow-inner">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() =>
                  onProjectorZoomChange(Math.max(1, Number((projectorZoom - 0.25).toFixed(2))))
                }
                disabled={projectorZoom <= 1}
                className="min-h-11 min-w-11 rounded-lg text-zinc-300 hover:text-white"
                title={t("zoomOut")}
              >
                <Minus className="w-4 h-4" />
              </Button>
              <span className="font-mono text-sm font-bold text-sky-400 w-16 text-center select-none tabular-nums">
                {projectorZoom % 1 === 0 ? `${projectorZoom}.0x` : `${projectorZoom}x`}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() =>
                  onProjectorZoomChange(Math.min(3, Number((projectorZoom + 0.25).toFixed(2))))
                }
                disabled={projectorZoom >= 3}
                className="min-h-11 min-w-11 rounded-lg text-zinc-300 hover:text-white"
                title={t("zoomIn")}
              >
                <Plus className="w-4 h-4" />
              </Button>
            </div>
          </div>
        }
      />

      {/* Custom Projector Title */}
      <SettingsRow
        orientation="vertical"
        title={t("projectorTitleSetting")}
        className="gap-2"
      >
        <Input
          value={projectorTitle}
          onChange={(e) => onProjectorTitleChange(e.target.value)}
          placeholder={t("projectorTitlePlaceholder")}
          aria-label={t("projectorTitleSetting")}
          className="font-mono text-sm bg-zinc-950/80 border-zinc-700/60 rounded-xl min-h-11"
        />
      </SettingsRow>

      {/* Show Header Toggle */}
      <SettingsRow
        title={t("projectorShowHeader")}
        description={t("projectorShowHeaderDesc")}
        control={
          <Switch
            checked={projectorShowHeader}
            onCheckedChange={onProjectorShowHeaderChange}
            aria-label={t("projectorShowHeader")}
          />
        }
      />

      {/* Show Footer Toggle */}
      <SettingsRow
        title={t("projectorShowFooter")}
        description={t("projectorShowFooterDesc")}
        control={
          <Switch
            checked={projectorShowFooter}
            onCheckedChange={onProjectorShowFooterChange}
            aria-label={t("projectorShowFooter")}
          />
        }
      />

      {/* Background Wallpaper */}
      <SettingsRow
        orientation="vertical"
        title={t("projectorBgImage")}
        description={t("wallpaperResolutionHint")}
      >
        <Input
          type="file"
          ref={bgFileInputRef}
          accept="image/*"
          className="hidden"
          onChange={handleBgFileSelect}
        />

        {projectorBgImage ? (
          <div className="flex items-center gap-3 p-2.5 bg-zinc-950/60 border border-zinc-800 rounded-xl">
            <div
              className="w-14 h-10 rounded-lg bg-cover bg-center border border-zinc-700/80 shrink-0 shadow-sm"
              style={{ backgroundImage: `url(${projectorBgImage})` }}
            />
            <div className="flex-1 min-w-0">
              <span className="text-xs text-zinc-200 font-semibold truncate block">
                {t("projectorBgImage")}
              </span>
              <span className="text-[11px] text-emerald-400 font-mono">{t("statusSuccess")}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => bgFileInputRef.current?.click()}
                disabled={isUploadingBg}
                className="min-h-11 min-w-11 px-3 rounded-xl text-xs border-zinc-700 hover:text-sky-300"
                title={t("uploadBgImage")}
              >
                <Upload className="w-4 h-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onProjectorBgImageChange(null)}
                className="min-h-11 min-w-11 rounded-xl text-zinc-400 hover:text-red-400"
                title={t("removeBgImage")}
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={() => bgFileInputRef.current?.click()}
            disabled={isUploadingBg}
            className="w-full min-h-11 border-dashed border-zinc-700/80 hover:border-sky-500/60 hover:bg-sky-500/5 text-zinc-300 hover:text-white rounded-xl gap-2 text-xs font-semibold"
          >
            <ImageIcon className="w-4 h-4 text-sky-400" />
            {isUploadingBg ? t("waiting") : t("uploadBgImage")}
          </Button>
        )}
      </SettingsRow>
    </div>
  );
}

