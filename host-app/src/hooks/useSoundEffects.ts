import { useState, useEffect, useCallback } from "react";
import { useT } from "@/contexts/I18nContext";
import { useToast } from "@/contexts/ToastContext";
import { SoundEffectType, SoundPackId } from "../types/enums";
import { SoundSettingsState } from "../types/sound";
import { soundEngine } from "../services/soundEngine";
import { useAsyncAction } from "./infra/useAsyncAction";

export function useSoundEffects() {
  const t = useT();
  const { toast } = useToast();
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
    // best-effort: browser autoplay policy may reject SFX playback
    soundEngine.playSfx(type, customUrl).catch(() => { });
  }, []);

  const { run: runPreviewSfx } = useAsyncAction(
    async (type: SoundEffectType, customUrl?: string) => {
      await soundEngine.previewSfx(type, customUrl);
    },
    {
      errorMessage: "Failed to preview sound effect:",
      onError: () => toast.error(t("errorSoundUpload")),
    }
  );

  const previewSfx = useCallback(
    (type: SoundEffectType, customUrl?: string) => {
      void runPreviewSfx(type, customUrl);
    },
    [runPreviewSfx]
  );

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

  const { run: runUploadCustomSound } = useAsyncAction(
    async (type: SoundEffectType, file: File): Promise<boolean> => {
      const reader = new FileReader();
      return await new Promise<boolean>((resolve, reject) => {
        reader.onload = async () => {
          try {
            const dataUri = reader.result as string;
            await soundEngine.setCustomFile(type, dataUri);
            resolve(true);
          } catch (err) {
            reject(err);
          }
        };
        reader.onerror = () => reject(reader.error ?? new Error("Failed to read audio file"));
        reader.readAsDataURL(file);
      });
    },
    {
      errorMessage: "Failed to upload custom audio file:",
      onError: () => toast.error(t("errorSoundUpload")),
    }
  );

  const uploadCustomSound = useCallback(
    async (type: SoundEffectType, file: File): Promise<boolean> => {
      const result = await runUploadCustomSound(type, file);
      return Boolean(result);
    },
    [runUploadCustomSound]
  );

  const { run: removeCustomSound } = useAsyncAction(
    async (type: SoundEffectType) => {
      await soundEngine.removeCustomFile(type);
    },
    {
      errorMessage: "Failed to remove custom audio file:",
      onError: () => toast.error(t("errorSoundRemove")),
    }
  );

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
