import { useState, useEffect, useCallback } from "react";
import { SoundEffectType, SoundPackId } from "../types/enums";
import { SoundSettingsState } from "../types/sound";
import { soundEngine } from "../services/soundEngine";

export function useSoundEffects() {
  const [soundSettings, setSoundSettings] = useState<SoundSettingsState>(() =>
    soundEngine.getSettings()
  );

  useEffect(() => {
    const unsubscribe = soundEngine.subscribe(() => {
      setSoundSettings(soundEngine.getSettings());
    });
    return unsubscribe;
  }, []);

  const playSfx = useCallback((type: SoundEffectType, customUrl?: string) => {
    soundEngine.playSfx(type, customUrl).catch(console.error);
  }, []);

  const previewSfx = useCallback((type: SoundEffectType, customUrl?: string) => {
    soundEngine.previewSfx(type, customUrl).catch(console.error);
  }, []);

  const playSimonTone = useCallback((boxIndex: number, durationSec?: number) => {
    soundEngine.playSimonTone(boxIndex, durationSec);
  }, []);

  const setMasterVolume = useCallback((volume: number) => {
    soundEngine.setMasterVolume(volume);
  }, []);

  const setMuted = useCallback((isMuted: boolean) => {
    soundEngine.setMuted(isMuted);
  }, []);

  const toggleMute = useCallback(() => {
    soundEngine.toggleMute();
  }, []);

  const setPreset = useCallback((presetId: SoundPackId) => {
    soundEngine.setPreset(presetId);
  }, []);

  const uploadCustomSound = useCallback(
    async (type: SoundEffectType, file: File): Promise<boolean> => {
      try {
        const reader = new FileReader();
        return await new Promise<boolean>((resolve) => {
          reader.onload = async () => {
            const dataUri = reader.result as string;
            await soundEngine.setCustomFile(type, dataUri);
            resolve(true);
          };
          reader.onerror = () => resolve(false);
          reader.readAsDataURL(file);
        });
      } catch (err) {
        console.error("Failed to upload custom audio file:", err);
        return false;
      }
    },
    []
  );

  const removeCustomSound = useCallback(async (type: SoundEffectType) => {
    await soundEngine.removeCustomFile(type);
  }, []);

  const resetSoundSettings = useCallback(async () => {
    await soundEngine.resetToDefaults();
  }, []);

  return {
    soundSettings,
    playSfx,
    previewSfx,
    playSimonTone,
    setMasterVolume,
    setMuted,
    toggleMute,
    setPreset,
    uploadCustomSound,
    removeCustomSound,
    resetSoundSettings,
  };
}
