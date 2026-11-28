import React, { useRef } from "react";
import { Upload, Trash2, Image as ImageIcon } from "lucide-react";
import { Button, Input, Switch, SettingsRow } from "@/components/ui";
import { ProjectorZoomControl } from "../../ProjectorView/projector-zoom-control";
import { optimizeImageFile } from "../../../lib/imageOptimizer";
import { useT } from "../../../contexts/I18nContext";
import { useToast } from "../../../contexts/ToastContext";
import { useAsyncAction } from "../../../hooks/infra/useAsyncAction";
import { ProjectorColumns } from "../../../types/enums";
import {
  useProjectorSettingsContext,
  useSettingsActions,
} from "../../../contexts/SettingsContext";

const PROJECTOR_COLUMN_OPTIONS: readonly ProjectorColumns[] = [
  ProjectorColumns.Auto,
  ProjectorColumns.One,
  ProjectorColumns.Two,
  ProjectorColumns.Three,
  ProjectorColumns.Four,
  ProjectorColumns.Six,
];

interface ProjectorTabProps {
  onShowNotification: (msg: string) => void;
}

export function ProjectorTab({ onShowNotification }: ProjectorTabProps) {
  const t = useT();
  const { toast } = useToast();
  const {
    title: projectorTitle,
    bgImage: projectorBgImage,
    showHeader: projectorShowHeader,
    showFooter: projectorShowFooter,
    columns: projectorColumns,
  } = useProjectorSettingsContext();
  const {
    setProjectorTitle: onProjectorTitleChange,
    setProjectorBgImage: onProjectorBgImageChange,
    setProjectorShowHeader: onProjectorShowHeaderChange,
    setProjectorShowFooter: onProjectorShowFooterChange,
    setProjectorColumns: onProjectorColumnsChange,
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
    <div className="bg-muted/40 dark:bg-zinc-900/30 rounded-2xl border border-border/80 divide-y divide-border/60 shadow-sm overflow-hidden shrink-0">
      {/* Zoom Stepper */}
      <SettingsRow
        title={t("projectorZoom")}
        description={t("projectorCompanionScreen")}
        control={<ProjectorZoomControl />}
      />

      {/* Cards per Row */}
      <SettingsRow
        orientation="vertical"
        title={t("projectorColumns")}
        description={t("projectorColumnsDesc")}
        className="gap-2.5"
      >
        <div
          role="group"
          aria-label={t("projectorColumns")}
          className="grid grid-cols-3 sm:grid-cols-6 gap-2"
        >
          {PROJECTOR_COLUMN_OPTIONS.map((opt) => {
            const isActive = projectorColumns === opt;
            return (
              <Button
                key={opt}
                type="button"
                variant={isActive ? "default" : "outline"}
                aria-pressed={isActive}
                onClick={() => onProjectorColumnsChange(opt)}
                className="min-h-11 rounded-xl font-mono text-xs font-bold"
              >
                {opt === ProjectorColumns.Auto ? t("projectorColumnsAuto") : opt}
              </Button>
            );
          })}
        </div>
      </SettingsRow>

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
          className="font-mono text-sm bg-card dark:bg-zinc-950/80 border-input rounded-xl min-h-11"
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
          <div className="flex items-center gap-3 p-2.5 bg-card dark:bg-zinc-950/60 border border-border rounded-xl">
            <div
              className="w-14 h-10 rounded-lg bg-cover bg-center border border-border shrink-0 shadow-sm"
              style={{ backgroundImage: `url(${projectorBgImage})` }}
            />
            <div className="flex-1 min-w-0">
              <span className="text-xs text-foreground font-semibold truncate block">
                {t("projectorBgImage")}
              </span>
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono">{t("statusSuccess")}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => bgFileInputRef.current?.click()}
                disabled={isUploadingBg}
                className="min-h-11 min-w-11 px-3 rounded-xl text-xs border-border hover:text-sky-700 dark:hover:text-sky-300"
                title={t("uploadBgImage")}
              >
                <Upload className="w-4 h-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onProjectorBgImageChange(null)}
                className="min-h-11 min-w-11 rounded-xl text-muted-foreground hover:text-red-600 dark:hover:text-red-400"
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
            className="w-full min-h-11 border-dashed border-border hover:border-sky-500/60 hover:bg-sky-500/5 text-foreground rounded-xl gap-2 text-xs font-semibold"
          >
            <ImageIcon className="w-4 h-4 text-sky-700 dark:text-sky-400" />
            {isUploadingBg ? t("waiting") : t("uploadBgImage")}
          </Button>
        )}
      </SettingsRow>
    </div>
  );
}

