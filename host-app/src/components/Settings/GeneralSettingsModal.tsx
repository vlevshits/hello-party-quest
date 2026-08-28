import React, { useRef, useState } from "react";
import {
  Tv,
  Palette,
  Minus,
  Plus,
  Upload,
  Trash2,
  PowerOff,
  Sparkles,
  SlidersHorizontal,
  Check,
  Image as ImageIcon
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { COLOR_PALETTES } from "../../data/palettes";
import { optimizeImageFile } from "../../lib/imageOptimizer";
import { Language } from "../../hooks/useI18n";

interface GeneralSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectorZoom: number;
  onProjectorZoomChange: (zoom: number) => void;
  projectorTitle: string;
  onProjectorTitleChange: (title: string) => void;
  projectorBgImage: string | null;
  onProjectorBgImageChange: (bg: string | null) => void;
  selectedPaletteId: string | null;
  onSelectPalette: (paletteId: string) => void;
  onTurnOffAll: () => void;
  language: Language;
  t: (key: any) => string;
}

export function GeneralSettingsModal({
  isOpen,
  onClose,
  projectorZoom,
  onProjectorZoomChange,
  projectorTitle,
  onProjectorTitleChange,
  projectorBgImage,
  onProjectorBgImageChange,
  selectedPaletteId = "neon",
  onSelectPalette,
  onTurnOffAll,
  t,
}: GeneralSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<"projector" | "backlight">("projector");
  const [isUploadingBg, setIsUploadingBg] = useState<boolean>(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement>(null);

  const showNotification = (msg: string) => {
    setFeedbackMessage(msg);
    setTimeout(() => setFeedbackMessage(null), 2500);
  };

  const handleBgFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingBg(true);
    try {
      const optimizedUrl = await optimizeImageFile(file, 1920, 0.85);
      onProjectorBgImageChange(optimizedUrl);
      showNotification(t("statusSuccess"));
    } catch (err) {
      console.error("Failed to optimize background image:", err);
    } finally {
      setIsUploadingBg(false);
      if (bgFileInputRef.current) {
        bgFileInputRef.current.value = "";
      }
    }
  };

  const handlePaletteSelect = (paletteId: string) => {
    if (paletteId === "off") {
      onTurnOffAll();
    } else {
      onSelectPalette(paletteId);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col bg-zinc-950/95 border-zinc-800/80 backdrop-blur-2xl text-zinc-100 rounded-3xl p-6 shadow-2xl">
        <DialogHeader className="flex flex-row items-center justify-between pb-3 border-b border-zinc-800/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold tracking-tight">
                {t("appearanceSettingsTitle")}
              </DialogTitle>
              <DialogDescription className="text-xs text-zinc-400">
                {t("appearanceSettingsDesc")}
              </DialogDescription>
            </div>
          </div>

          {feedbackMessage && (
            <Badge
              variant="outline"
              className="text-xs bg-emerald-500/10 text-emerald-400 border-emerald-500/30 animate-in fade-in"
            >
              <Check className="w-3 h-3 mr-1" />
              {feedbackMessage}
            </Badge>
          )}
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={(val: any) => setActiveTab(val)}
          className="flex-1 flex flex-col min-h-0 mt-3"
        >
          <TabsList className="grid grid-cols-2 bg-zinc-900/60 p-1 rounded-2xl border border-zinc-800/80 shrink-0">
            <TabsTrigger
              value="projector"
              className="rounded-xl text-xs font-semibold data-[state=active]:bg-zinc-800 data-[state=active]:text-zinc-100 gap-1.5"
            >
              <Tv className="w-3.5 h-3.5 text-sky-400" />
              {t("projectorSettingsTab")}
            </TabsTrigger>
            <TabsTrigger
              value="backlight"
              className="rounded-xl text-xs font-semibold data-[state=active]:bg-zinc-800 data-[state=active]:text-zinc-100 gap-1.5"
            >
              <Palette className="w-3.5 h-3.5 text-amber-400" />
              {t("backlightSettingsTab")}
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: PROJECTOR & DISPLAY */}
          <TabsContent
            value="projector"
            className="flex-1 flex flex-col gap-4 mt-4 overflow-y-auto pr-1 custom-scrollbar"
          >
            {/* Zoom Stepper */}
            <div className="bg-zinc-900/40 rounded-2xl p-4 border border-zinc-800/60 flex items-center justify-between gap-3 shadow-sm">
              <div>
                <h4 className="text-sm font-semibold text-zinc-200">
                  {t("projectorZoom")}
                </h4>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {t("projectorCompanionScreen")}
                </p>
              </div>

              <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-xl p-0.5 shadow-inner">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    onProjectorZoomChange(Math.max(1, Number((projectorZoom - 0.25).toFixed(2))))
                  }
                  disabled={projectorZoom <= 1}
                  className="h-8 w-8 rounded-lg text-zinc-300 hover:text-white"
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
                  className="h-8 w-8 rounded-lg text-zinc-300 hover:text-white"
                  title={t("zoomIn")}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Custom Projector Title */}
            <div className="bg-zinc-900/40 rounded-2xl p-4 border border-zinc-800/60 flex flex-col gap-2 shadow-sm">
              <label className="text-sm font-semibold text-zinc-200">
                {t("projectorTitleSetting")}
              </label>
              <Input
                value={projectorTitle}
                onChange={(e) => onProjectorTitleChange(e.target.value)}
                placeholder={t("projectorTitlePlaceholder")}
                className="font-mono text-sm bg-zinc-950/80 border-zinc-700/60 rounded-xl h-10"
              />
            </div>

            {/* Background Wallpaper */}
            <div className="bg-zinc-900/40 rounded-2xl p-4 border border-zinc-800/60 flex flex-col gap-3 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-zinc-200">
                    {t("projectorBgImage")}
                  </h4>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    1920x1080 Full HD / 4K
                  </p>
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
                <div className="flex items-center gap-3 p-3 bg-zinc-950/80 border border-zinc-800 rounded-2xl">
                  <div
                    className="w-16 h-12 rounded-xl bg-cover bg-center border border-zinc-700 shrink-0 shadow-md"
                    style={{ backgroundImage: `url(${projectorBgImage})` }}
                  />
                  <div className="flex-1 min-w-0">
                    <span className="text-xs text-zinc-200 font-semibold truncate block">
                      {t("projectorBgImage")}
                    </span>
                    <span className="text-[11px] text-emerald-400 font-mono">
                      {t("statusSuccess")}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => bgFileInputRef.current?.click()}
                      disabled={isUploadingBg}
                      className="h-8 text-xs rounded-xl border-zinc-700 hover:text-sky-300"
                    >
                      <Upload className="w-3.5 h-3.5 mr-1" />
                      {t("uploadBgImage")}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        onProjectorBgImageChange(null);
                        showNotification(t("reset"));
                      }}
                      className="h-8 w-8 rounded-xl text-zinc-400 hover:text-red-400"
                      title={t("removeBgImage")}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => bgFileInputRef.current?.click()}
                  disabled={isUploadingBg}
                  className="w-full h-12 text-xs font-semibold gap-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 rounded-2xl"
                >
                  <ImageIcon className="w-4 h-4 text-sky-400" />
                  {isUploadingBg ? t("waiting") : t("uploadBgImage")}
                </Button>
              )}
            </div>
          </TabsContent>

          {/* TAB 2: BUTTON BACKLIGHT & LED PALETTES */}
          <TabsContent
            value="backlight"
            className="flex-1 flex flex-col gap-3 mt-4 overflow-y-auto pr-1 custom-scrollbar"
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-xs text-zinc-400 font-mono flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                {t("applyPalette")}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {COLOR_PALETTES.map((p) => {
                const isSelected = selectedPaletteId === p.id;
                const isOff = p.id === "off";

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePaletteSelect(p.id)}
                    className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition-all cursor-pointer group ${
                      isSelected
                        ? "border-amber-500/80 bg-amber-500/10 shadow-[0_0_20px_rgba(245,158,11,0.25)] ring-1 ring-amber-500/40 text-amber-200 font-bold"
                        : "bg-zinc-900/50 hover:bg-zinc-800/80 border-zinc-800/80 hover:border-amber-500/40 text-zinc-300"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isOff ? (
                        <PowerOff className="w-4 h-4 text-zinc-400 shrink-0" />
                      ) : (
                        <span
                          className="w-3 h-3 rounded-full shrink-0 shadow-sm"
                          style={{ backgroundColor: p.colors[0] }}
                        />
                      )}
                      <span className="text-xs font-semibold whitespace-nowrap truncate">
                        {t(p.nameKey)}
                      </span>
                    </div>

                    {!isOff && (
                      <div className="flex items-center gap-1 shrink-0">
                        {p.colors.map((color, i) => (
                          <span
                            key={i}
                            className={`w-2.5 h-2.5 rounded-full border border-black/40 shadow-sm transition-transform ${
                              isSelected ? "scale-125 ring-1 ring-amber-400" : "group-hover:scale-110"
                            }`}
                            style={{ backgroundColor: color }}
                          />
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </TabsContent>
        </Tabs>

        <div className="flex justify-end pt-3 border-t border-zinc-800/80 mt-3">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="h-8 px-4 text-xs text-zinc-400 hover:text-zinc-200 rounded-xl"
          >
            {t("close")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
