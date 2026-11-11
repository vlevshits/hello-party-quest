import React, { useRef, useState } from "react";
import { Minus, Plus, Upload, Trash2, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { optimizeImageFile } from "../../../lib/imageOptimizer";
import { TranslateFn } from "../../../hooks/useI18n";
import { ProjectorZoomPreset } from "../../../types/enums";

interface ProjectorTabProps {
  projectorZoom: number;
  onProjectorZoomChange: (zoom: number) => void;
  projectorTitle: string;
  onProjectorTitleChange: (title: string) => void;
  projectorBgImage: string | null;
  onProjectorBgImageChange: (bg: string | null) => void;
  projectorShowHeader: boolean;
  onProjectorShowHeaderChange: (show: boolean) => void;
  projectorShowFooter: boolean;
  onProjectorShowFooterChange: (show: boolean) => void;
  onShowNotification: (msg: string) => void;
  t: TranslateFn;
}

export function ProjectorTab({
  projectorZoom,
  onProjectorZoomChange,
  projectorTitle,
  onProjectorTitleChange,
  projectorBgImage,
  onProjectorBgImageChange,
  projectorShowHeader,
  onProjectorShowHeaderChange,
  projectorShowFooter,
  onProjectorShowFooterChange,
  onShowNotification,
  t,
}: ProjectorTabProps) {
  const [isUploadingBg, setIsUploadingBg] = useState<boolean>(false);
  const bgFileInputRef = useRef<HTMLInputElement>(null);

  const handleBgFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingBg(true);
    try {
      const optimizedUrl = await optimizeImageFile(file, 1920, 0.85);
      onProjectorBgImageChange(optimizedUrl);
      onShowNotification(t("statusSuccess"));
    } catch (err) {
      console.error("Failed to optimize background image:", err);
    } finally {
      setIsUploadingBg(false);
      if (bgFileInputRef.current) {
        bgFileInputRef.current.value = "";
      }
    }
  };

  return (
    <div className="bg-zinc-900/30 rounded-2xl border border-zinc-800/80 divide-y divide-zinc-800/60 shadow-sm overflow-hidden shrink-0">
      {/* Zoom Stepper */}
      <div className="p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h4 className="text-sm font-semibold text-zinc-200">{t("projectorZoom")}</h4>
          <p className="text-xs text-zinc-400 mt-0.5">{t("projectorCompanionScreen")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-zinc-950/80 border border-zinc-800 rounded-xl p-1 shadow-inner">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onProjectorZoomChange(ProjectorZoomPreset.Fit)}
              className={`min-h-11 px-3 text-xs rounded-lg font-mono ${
                projectorZoom === ProjectorZoomPreset.Fit
                  ? "bg-sky-500/20 text-sky-300 font-bold"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {t("presetFit")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onProjectorZoomChange(ProjectorZoomPreset.Normal)}
              className={`min-h-11 px-3 text-xs rounded-lg font-mono ${
                projectorZoom === ProjectorZoomPreset.Normal
                  ? "bg-sky-500/20 text-sky-300 font-bold"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {t("presetNormal")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onProjectorZoomChange(ProjectorZoomPreset.Fill)}
              className={`min-h-11 px-3 text-xs rounded-lg font-mono ${
                projectorZoom === ProjectorZoomPreset.Fill
                  ? "bg-sky-500/20 text-sky-300 font-bold"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {t("presetFill")}
            </Button>
          </div>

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
      </div>

      {/* Custom Projector Title */}
      <div className="p-4 flex flex-col gap-2">
        <label className="text-sm font-semibold text-zinc-200">{t("projectorTitleSetting")}</label>
        <Input
          value={projectorTitle}
          onChange={(e) => onProjectorTitleChange(e.target.value)}
          placeholder={t("projectorTitlePlaceholder")}
          className="font-mono text-sm bg-zinc-950/80 border-zinc-700/60 rounded-xl min-h-11"
        />
      </div>

      {/* Show Header Toggle */}
      <div className="p-4 flex items-center justify-between gap-4">
        <div>
          <h4 className="text-sm font-semibold text-zinc-200">{t("projectorShowHeader")}</h4>
          <p className="text-xs text-zinc-400 mt-0.5">{t("projectorShowHeaderDesc")}</p>
        </div>
        <Switch checked={projectorShowHeader} onCheckedChange={onProjectorShowHeaderChange} />
      </div>

      {/* Show Footer Toggle */}
      <div className="p-4 flex items-center justify-between gap-4">
        <div>
          <h4 className="text-sm font-semibold text-zinc-200">{t("projectorShowFooter")}</h4>
          <p className="text-xs text-zinc-400 mt-0.5">{t("projectorShowFooterDesc")}</p>
        </div>
        <Switch checked={projectorShowFooter} onCheckedChange={onProjectorShowFooterChange} />
      </div>

      {/* Background Wallpaper */}
      <div className="p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-semibold text-zinc-200">{t("projectorBgImage")}</h4>
            <p className="text-xs text-zinc-400 mt-0.5">{t("wallpaperResolutionHint")}</p>
          </div>

          <input
            type="file"
            ref={bgFileInputRef}
            accept="image/*"
            className="hidden"
            onChange={handleBgFileSelect}
          />
        </div>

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
      </div>
    </div>
  );
}

