import React, { useRef, useState } from "react";
import {
  Volume2,
  VolumeX,
  Volume1,
  Play,
  RotateCcw,
  Music,
  Upload,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TranslateFn } from "../../../hooks/useI18n";
import { useSoundEffects } from "../../../hooks/useSoundEffects";
import { SoundEffectType, SoundPackId } from "../../../types/enums";
import { SOUND_PRESETS, SOUND_EVENTS } from "../../../types/sound";

interface AudioTabProps {
  onShowNotification: (msg: string) => void;
  t: TranslateFn;
}

export function AudioTab({ onShowNotification, t }: AudioTabProps) {
  const [playingSfxType, setPlayingSfxType] = useState<SoundEffectType | null>(null);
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
      onShowNotification(t("statusSuccess"));
    }
    if (audioFileInputRefs.current[type]) {
      audioFileInputRefs.current[type]!.value = "";
    }
  };

  return (
    <div className="space-y-4">
      {/* Master Volume & Global Mute Card */}
      <div className="bg-zinc-900/30 rounded-2xl p-4 border border-zinc-800/80 flex flex-col gap-3 shadow-sm shrink-0">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold text-zinc-200">{t("masterVolume")}</h4>
            <p className="text-xs text-zinc-400 mt-0.5">{t("masterVolumeDesc")}</p>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleMute}
            className={`min-h-11 px-3.5 rounded-xl border transition-all text-xs font-semibold gap-1.5 ${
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
          <span className="text-[11px] text-zinc-500">{t("soundPresetsDesc")}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {SOUND_PRESETS.map((preset) => {
            const isSelected = soundSettings.currentPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setPreset(preset.id)}
                className={`min-h-11 p-3 rounded-2xl border text-left flex flex-col gap-1 transition-all cursor-pointer active:scale-[0.98] ${
                  isSelected
                    ? "border-emerald-500/80 bg-emerald-500/10 shadow-[0_0_20px_rgba(16,185,129,0.2)] ring-1 ring-emerald-500/40 text-emerald-200"
                    : "bg-zinc-900/50 hover:bg-zinc-800/80 border-zinc-800/80 hover:border-emerald-500/40 text-zinc-300"
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-bold">{t(preset.nameKey)}</span>
                  {isSelected && (
                    <Badge
                      variant="outline"
                      className="text-[10px] h-4 bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                    >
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
            <h4 className="text-sm font-semibold text-zinc-200">{t("soundEventsList")}</h4>
            <p className="text-xs text-zinc-400 mt-0.5">{t("soundEventsDesc")}</p>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={async () => {
              await resetSoundSettings();
              onShowNotification(t("soundSettingsResetSuccess"));
            }}
            className="min-h-11 px-3 text-xs text-zinc-400 hover:text-zinc-200 rounded-xl"
            title={t("resetSoundSettings")}
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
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
                  isPlaying ? "bg-emerald-500/10" : "hover:bg-zinc-800/20"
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
                  <p className="text-[11px] text-zinc-400 truncate mt-0.5">{t(event.descKey)}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handlePreviewSfx(event.type)}
                    className={`min-h-11 px-3 rounded-xl text-xs font-semibold gap-1.5 transition-all ${
                      isPlaying
                        ? "bg-emerald-500 text-black shadow-lg scale-105"
                        : "bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700/80 hover:text-emerald-400"
                    }`}
                  >
                    <Play
                      className={`w-3.5 h-3.5 ${
                        isPlaying ? "fill-black" : "fill-current text-emerald-400"
                      }`}
                    />
                    {t("playPreview")}
                  </Button>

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
                        className="min-h-11 min-w-11 px-3 rounded-xl text-xs border-zinc-700 hover:text-sky-300"
                        title={t("uploadAudioFile")}
                      >
                        <Upload className="w-4 h-4" />
                      </Button>

                      {isCustom && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={async () => {
                            await removeCustomSound(event.type);
                            onShowNotification(t("reset"));
                          }}
                          className="min-h-11 min-w-11 rounded-xl text-zinc-400 hover:text-red-400"
                          title={t("removeCustomAudio")}
                        >
                          <Trash2 className="w-4 h-4" />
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
    </div>
  );
}

