import React, { useRef, useState } from "react";
import {
  Tv,
  Palette,
  Minus,
  Plus,
  Upload,
  Trash2,
  PowerOff,
  SlidersHorizontal,
  Check,
  Image as ImageIcon,
  Volume2,
  VolumeX,
  Volume1,
  Play,
  RotateCcw,
  Music,
  Radio,
  Sun,
  RotateCw,
  Sparkles,
  Flame,
  Activity,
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
import { Switch } from "@/components/ui/switch";
import { COLOR_PALETTES, normalizePaletteId } from "../../data/palettes";
import { optimizeImageFile } from "../../lib/imageOptimizer";
import { Language } from "../../hooks/useI18n";
import { useSoundEffects } from "../../hooks/useSoundEffects";
import { SoundEffectType, SoundPackId, ButtonAnimationMode, ProjectorZoomPreset } from "../../types/enums";
import { SOUND_PRESETS, SOUND_EVENTS } from "../../types/sound";

const ANIMATION_MODES: Array<{
  id: ButtonAnimationMode;
  titleKey: string;
  descKey: string;
  icon: React.ElementType;
}> = [
  { id: ButtonAnimationMode.Breathing, titleKey: "animBreathing", descKey: "animBreathingDesc", icon: Radio },
  { id: ButtonAnimationMode.Still,     titleKey: "animStill",     descKey: "animStillDesc",     icon: Sun },
  { id: ButtonAnimationMode.Circle,    titleKey: "animCircle",    descKey: "animCircleDesc",    icon: RotateCw },
  { id: ButtonAnimationMode.Rainbow,   titleKey: "animRainbow",   descKey: "animRainbowDesc",   icon: Sparkles },
  { id: ButtonAnimationMode.Sparkle,   titleKey: "animSparkle",   descKey: "animSparkleDesc",   icon: Flame },
  { id: ButtonAnimationMode.Pulse,     titleKey: "animPulse",     descKey: "animPulseDesc",     icon: Activity },
];

interface GeneralSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectorZoom: number;
  onProjectorZoomChange: (zoom: number) => void;
  projectorTitle: string;
  onProjectorTitleChange: (title: string) => void;
  projectorBgImage: string | null;
  onProjectorBgImageChange: (bg: string | null) => void;
  projectorShowHeader?: boolean;
  onProjectorShowHeaderChange?: (show: boolean) => void;
  projectorShowFooter?: boolean;
  onProjectorShowFooterChange?: (show: boolean) => void;
  selectedPaletteId: string | null;
  onSelectPalette: (paletteId: string) => void;
  onTurnOffAll: () => void;
  selectedAnimationMode: ButtonAnimationMode;
  onSelectAnimationMode: (mode: ButtonAnimationMode) => void;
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
  projectorShowHeader = true,
  onProjectorShowHeaderChange = () => {},
  projectorShowFooter = true,
  onProjectorShowFooterChange = () => {},
  selectedPaletteId = "neon",
  onSelectPalette,
  onTurnOffAll,
  selectedAnimationMode = ButtonAnimationMode.Breathing,
  onSelectAnimationMode,
  t,
}: GeneralSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<"projector" | "backlight" | "audio">("projector");
  const [isUploadingBg, setIsUploadingBg] = useState<boolean>(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [playingSfxType, setPlayingSfxType] = useState<SoundEffectType | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRefs = useRef<Partial<Record<SoundEffectType, HTMLInputElement | null>>>({});

  const {
    soundSettings,
    previewSfx,
    setMasterVolume,
    toggleMute,
    setPreset,
    uploadCustomSound,
    removeCustomSound,
    resetSoundSettings,
  } = useSoundEffects();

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

  const handlePreviewSfx = (type: SoundEffectType) => {
    setPlayingSfxType(type);
    previewSfx(type);
    setTimeout(() => {
      setPlayingSfxType((prev) => (prev === type ? null : prev));
    }, 600);
  };

  const handleCustomAudioUpload = async (
    type: SoundEffectType,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const success = await uploadCustomSound(type, file);
    if (success) {
      showNotification(t("statusSuccess"));
    }
    if (audioFileInputRefs.current[type]) {
      audioFileInputRefs.current[type]!.value = "";
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl h-[85vh] max-h-[85vh] flex flex-col min-h-0 bg-zinc-950/95 border-zinc-800/80 backdrop-blur-2xl text-zinc-100 rounded-3xl p-6 shadow-2xl overflow-hidden">
        <DialogHeader className="flex flex-row items-center justify-between pb-3 border-b border-zinc-800/80 shrink-0">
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
          className="flex-1 flex flex-col min-h-0 mt-3 overflow-hidden"
        >
          <TabsList className="grid grid-cols-3 bg-zinc-900/60 p-1 rounded-2xl border border-zinc-800/80 shrink-0">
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
            <TabsTrigger
              value="audio"
              className="rounded-xl text-xs font-semibold data-[state=active]:bg-zinc-800 data-[state=active]:text-zinc-100 gap-1.5"
            >
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              {t("soundSettingsTab")}
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: PROJECTOR & DISPLAY */}
          <TabsContent
            value="projector"
            className="flex-1 min-h-0 mt-4 overflow-y-auto pr-1.5 custom-scrollbar"
          >
            <div className="bg-zinc-900/30 rounded-2xl border border-zinc-800/80 divide-y divide-zinc-800/60 shadow-sm overflow-hidden shrink-0">
              {/* Zoom Stepper */}
              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-semibold text-zinc-200">
                    {t("projectorZoom")}
                  </h4>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {t("projectorCompanionScreen")}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-zinc-950/80 border border-zinc-800 rounded-xl p-0.5 shadow-inner">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onProjectorZoomChange(ProjectorZoomPreset.Fit)}
                      className={`h-7 px-2.5 text-xs rounded-lg font-mono ${projectorZoom === ProjectorZoomPreset.Fit ? "bg-sky-500/20 text-sky-300 font-bold" : "text-zinc-400 hover:text-zinc-200"}`}
                    >
                      {t("presetFit")}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onProjectorZoomChange(ProjectorZoomPreset.Normal)}
                      className={`h-7 px-2.5 text-xs rounded-lg font-mono ${projectorZoom === ProjectorZoomPreset.Normal ? "bg-sky-500/20 text-sky-300 font-bold" : "text-zinc-400 hover:text-zinc-200"}`}
                    >
                      {t("preset100")}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onProjectorZoomChange(ProjectorZoomPreset.Fill)}
                      className={`h-7 px-2.5 text-xs rounded-lg font-mono ${projectorZoom === ProjectorZoomPreset.Fill ? "bg-sky-500/20 text-sky-300 font-bold" : "text-zinc-400 hover:text-zinc-200"}`}
                    >
                      {t("presetFill")}
                    </Button>
                  </div>

                  <div className="flex items-center bg-zinc-950/80 border border-zinc-800 rounded-xl p-0.5 shadow-inner">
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
              </div>

              {/* Custom Projector Title */}
              <div className="p-4 flex flex-col gap-2">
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

              {/* Show Header Toggle */}
              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-semibold text-zinc-200">
                    {t("projectorShowHeader")}
                  </h4>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {t("projectorShowHeaderDesc")}
                  </p>
                </div>
                <Switch
                  checked={projectorShowHeader}
                  onCheckedChange={onProjectorShowHeaderChange}
                />
              </div>

              {/* Show Footer Toggle */}
              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-semibold text-zinc-200">
                    {t("projectorShowFooter")}
                  </h4>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {t("projectorShowFooterDesc")}
                  </p>
                </div>
                <Switch
                  checked={projectorShowFooter}
                  onCheckedChange={onProjectorShowFooterChange}
                />
              </div>

              {/* Background Wallpaper */}
              <div className="p-4 flex flex-col gap-3">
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
                  <div className="flex items-center gap-3 p-2.5 bg-zinc-950/60 border border-zinc-800 rounded-xl">
                    <div
                      className="w-14 h-10 rounded-lg bg-cover bg-center border border-zinc-700/80 shrink-0 shadow-sm"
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
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => bgFileInputRef.current?.click()}
                        disabled={isUploadingBg}
                        className="h-8 px-2 rounded-xl text-xs border-zinc-700 hover:text-sky-300"
                        title={t("uploadBgImage")}
                      >
                        <Upload className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => onProjectorBgImageChange(null)}
                        className="h-8 w-8 rounded-xl text-zinc-400 hover:text-red-400"
                        title={t("removeBgImage")}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => bgFileInputRef.current?.click()}
                    disabled={isUploadingBg}
                    className="w-full h-11 border-dashed border-zinc-700/80 hover:border-sky-500/60 hover:bg-sky-500/5 text-zinc-300 hover:text-white rounded-xl gap-2 text-xs font-semibold"
                  >
                    <ImageIcon className="w-4 h-4 text-sky-400" />
                    {isUploadingBg ? t("waiting") : t("uploadBgImage")}
                  </Button>
                )}
              </div>
            </div>
          </TabsContent>

          {/* TAB 2: GLOBAL COLOR PALETTE & BUTTON BACKLIGHT */}
          <TabsContent
            value="backlight"
            className="flex-1 min-h-0 mt-4 overflow-y-auto pr-1.5 custom-scrollbar space-y-4"
          >
            {/* LED Animation Mode Selection */}
            <div className="bg-zinc-900/30 rounded-2xl border border-zinc-800/80 shadow-sm overflow-hidden flex flex-col p-4 gap-3.5 shrink-0">
              <div>
                <h4 className="text-sm font-semibold text-zinc-200">
                  {t("buttonAnimationTitle")}
                </h4>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {t("buttonAnimationDesc")}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {ANIMATION_MODES.map((mode) => {
                  const isSelected = selectedAnimationMode === mode.id;
                  const Icon = mode.icon;

                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onSelectAnimationMode(mode.id)}
                      className={`p-3 rounded-xl border flex flex-col gap-2 transition-all cursor-pointer text-left group relative overflow-hidden ${
                        isSelected
                          ? "border-sky-500/80 bg-sky-500/10 shadow-[0_0_20px_rgba(14,165,233,0.2)] ring-1 ring-sky-500/40 text-sky-200 font-bold"
                          : "bg-zinc-950/60 hover:bg-zinc-900 border-zinc-800/80 hover:border-sky-500/40 text-zinc-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0 w-full">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className={`w-6 h-6 rounded-lg flex items-center justify-center ${isSelected ? "bg-sky-500/20 text-sky-400" : "bg-zinc-900 text-zinc-400 group-hover:text-zinc-200"}`}>
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <span className="text-xs font-bold whitespace-nowrap truncate">
                            {t(mode.titleKey)}
                          </span>
                        </div>

                        {isSelected && (
                          <Badge
                            variant="outline"
                            className="text-[10px] h-4 bg-sky-500/20 text-sky-300 border-sky-500/40 gap-1 px-1.5 shrink-0"
                          >
                            <Check className="w-2.5 h-2.5 text-sky-400" />
                            {t("statusActive")}
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-400 font-normal leading-tight line-clamp-2">
                        {t(mode.descKey)}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color Palettes */}
            <div className="bg-zinc-900/30 rounded-2xl border border-zinc-800/80 shadow-sm overflow-hidden flex flex-col p-4 gap-3.5 shrink-0">
              <div>
                <h4 className="text-sm font-semibold text-zinc-200">
                  {t("globalColorPalette")}
                </h4>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {t("globalColorPaletteDesc")}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {COLOR_PALETTES.map((p) => {
                  const isSelected = p.id === "off" ? selectedPaletteId === "off" : normalizePaletteId(selectedPaletteId) === p.id;
                  const isOff = p.id === "off";

                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handlePaletteSelect(p.id)}
                      className={`p-3.5 rounded-xl border flex flex-col gap-2.5 transition-all cursor-pointer text-left group ${
                        isSelected
                          ? "border-amber-500/80 bg-amber-500/10 shadow-[0_0_20px_rgba(245,158,11,0.2)] ring-1 ring-amber-500/40 text-amber-200 font-bold"
                          : "bg-zinc-950/60 hover:bg-zinc-900 border-zinc-800/80 hover:border-amber-500/40 text-zinc-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0 w-full">
                        <div className="flex items-center gap-2 min-w-0">
                          {isOff ? (
                            <PowerOff className="w-4 h-4 text-zinc-400 shrink-0" />
                          ) : (
                            <span
                              className="w-3 h-3 rounded-full shrink-0 shadow-sm"
                              style={{ backgroundColor: p.colors[0] }}
                            />
                          )}
                          <span className="text-xs font-bold whitespace-nowrap truncate">
                            {t(p.nameKey) || p.name}
                          </span>
                        </div>

                        {isSelected && (
                          <Badge
                            variant="outline"
                            className="text-[10px] h-4 bg-amber-500/20 text-amber-300 border-amber-500/40 gap-1 px-1.5"
                          >
                            <Check className="w-2.5 h-2.5 text-amber-400" />
                            {t("statusActive")}
                          </Badge>
                        )}
                      </div>

                      {!isOff && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {p.colors.map((color, i) => (
                            <span
                              key={i}
                              className={`w-3 h-3 rounded-full border border-black/50 shadow-sm transition-transform ${
                                isSelected ? "scale-110 ring-1 ring-amber-400/80" : "group-hover:scale-110"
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
            </div>
          </TabsContent>

          {/* TAB 3: AUDIO & SOUND FX */}
          <TabsContent
            value="audio"
            className="flex-1 min-h-0 mt-4 overflow-y-auto pr-1.5 custom-scrollbar space-y-4"
          >
            {/* Master Volume & Global Mute Card */}
            <div className="bg-zinc-900/30 rounded-2xl p-4 border border-zinc-800/80 flex flex-col gap-3 shadow-sm shrink-0">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-zinc-200">
                    {t("masterVolume")}
                  </h4>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {t("masterVolumeDesc")}
                  </p>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={toggleMute}
                  className={`h-9 px-3 rounded-xl border transition-all text-xs font-semibold gap-1.5 ${
                    soundSettings.isMuted
                      ? "border-zinc-700 bg-zinc-800 text-zinc-400 hover:text-zinc-200"
                      : "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                  }`}
                >
                  {soundSettings.isMuted ? (
                    <>
                      <VolumeX className="w-4 h-4 text-red-400" />
                      {t("muteAudio")}
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4 text-emerald-400" />
                      {t("statusActive")}
                    </>
                  )}
                </Button>
              </div>

              <div className="flex items-center gap-3 bg-zinc-950/80 p-3 rounded-xl border border-zinc-800/80">
                <Volume1 className="w-4 h-4 text-zinc-400 shrink-0" />
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={soundSettings.isMuted ? 0 : soundSettings.masterVolume}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setMasterVolume(val);
                    if (soundSettings.isMuted && val > 0) {
                      toggleMute();
                    }
                  }}
                  className="flex-1 accent-emerald-500 h-2 bg-zinc-800 rounded-lg cursor-pointer transition-all"
                />
                <span className="font-mono text-xs font-bold text-emerald-400 w-12 text-right select-none tabular-nums">
                  {soundSettings.isMuted ? "0%" : `${Math.round(soundSettings.masterVolume * 100)}%`}
                </span>
              </div>
            </div>

            {/* Sound Presets Selector Grid */}
            <div className="flex flex-col gap-2.5 shrink-0">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs text-zinc-400 font-mono flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5 text-sky-400" />
                  {t("soundPresetsTitle")}
                </span>
                <span className="text-[11px] text-zinc-500">
                  {t("soundPresetsDesc")}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SOUND_PRESETS.map((preset) => {
                  const isSelected = soundSettings.currentPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setPreset(preset.id)}
                      className={`p-3 rounded-2xl border text-left flex flex-col gap-1 transition-all cursor-pointer ${
                        isSelected
                          ? "border-emerald-500/80 bg-emerald-500/10 shadow-[0_0_20px_rgba(16,185,129,0.2)] ring-1 ring-emerald-500/40 text-emerald-200"
                          : "bg-zinc-900/50 hover:bg-zinc-800/80 border-zinc-800/80 hover:border-emerald-500/40 text-zinc-300"
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="text-xs font-bold">{t(preset.nameKey)}</span>
                        {isSelected && (
                          <Badge variant="outline" className="text-[10px] h-4 bg-emerald-500/20 text-emerald-300 border-emerald-500/40">
                            {t("statusActive")}
                          </Badge>
                        )}
                      </div>
                      <span className="text-[11px] text-zinc-400 leading-tight">
                        {t(preset.descriptionKey)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sound Triggers & Preview List Card */}
            <div className="bg-zinc-900/30 rounded-2xl border border-zinc-800/80 shadow-sm overflow-hidden flex flex-col shrink-0">
              <div className="flex items-center justify-between p-4 border-b border-zinc-800/60">
                <div>
                  <h4 className="text-sm font-semibold text-zinc-200">
                    {t("soundEventsList")}
                  </h4>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {t("soundEventsDesc")}
                  </p>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    await resetSoundSettings();
                    showNotification(t("soundSettingsResetSuccess"));
                  }}
                  className="h-8 text-xs text-zinc-400 hover:text-zinc-200 rounded-xl"
                  title={t("resetSoundSettings")}
                >
                  <RotateCcw className="w-3.5 h-3.5 mr-1" />
                  {t("reset")}
                </Button>
              </div>

              <div className="divide-y divide-zinc-800/40">
                {SOUND_EVENTS.map((event) => {
                  const isCustom = Boolean(soundSettings.customFiles[event.type]);
                  const isPlaying = playingSfxType === event.type;
                  const isCustomPreset = soundSettings.currentPresetId === SoundPackId.Custom;

                  return (
                    <div
                      key={event.type}
                      className={`flex items-center justify-between gap-3 p-3.5 transition-colors ${
                        isPlaying
                          ? "bg-emerald-500/10"
                          : "hover:bg-zinc-800/20"
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-zinc-200 truncate">
                            {t(event.nameKey)}
                          </span>
                          <Badge
                            variant="outline"
                            className={`text-[9px] h-4 px-1.5 font-mono ${
                              isCustom
                                ? "bg-purple-500/10 text-purple-300 border-purple-500/30"
                                : "bg-zinc-800/80 text-zinc-400 border-zinc-700/60"
                            }`}
                          >
                            {isCustom ? t("customAudioSource") : t("builtInAudioSource")}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                          {t(event.descKey)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Play Preview Button */}
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handlePreviewSfx(event.type)}
                          className={`h-8 px-2.5 rounded-xl text-xs font-semibold gap-1 transition-all ${
                            isPlaying
                              ? "bg-emerald-500 text-black shadow-lg scale-105"
                              : "bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700/80 hover:text-emerald-400"
                          }`}
                        >
                          <Play className={`w-3.5 h-3.5 ${isPlaying ? "fill-black" : "fill-current text-emerald-400"}`} />
                          {t("playPreview")}
                        </Button>

                        {/* Custom Upload / Reset Controls */}
                        {(isCustomPreset || isCustom) && (
                          <>
                            <input
                              type="file"
                              accept="audio/*"
                              ref={(el) => {
                                audioFileInputRefs.current[event.type] = el;
                              }}
                              className="hidden"
                              onChange={(e) => handleCustomAudioUpload(event.type, e)}
                            />

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => audioFileInputRefs.current[event.type]?.click()}
                              className="h-8 px-2 rounded-xl text-xs border-zinc-700 hover:text-sky-300"
                              title={t("uploadAudioFile")}
                            >
                              <Upload className="w-3.5 h-3.5" />
                            </Button>

                            {isCustom && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={async () => {
                                  await removeCustomSound(event.type);
                                  showNotification(t("reset"));
                                }}
                                className="h-8 w-8 rounded-xl text-zinc-400 hover:text-red-400"
                                title={t("removeCustomAudio")}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </TabsContent>
        </Tabs>

        <div className="flex justify-end pt-3 border-t border-zinc-800/80 mt-3 shrink-0">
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
