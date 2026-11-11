import { SoundEffectType, SoundPackId } from "./enums";
import type { TranslationKey } from "../hooks/useI18n";

export interface SoundPreset {
  id: SoundPackId;
  nameKey: TranslationKey;
  descriptionKey: TranslationKey;
  files?: Partial<Record<SoundEffectType, string>>;
}

export interface SoundSettingsState {
  currentPresetId: SoundPackId;
  masterVolume: number; // 0.0 - 1.0 (default 0.8)
  isMuted: boolean;
  customFiles: Partial<Record<SoundEffectType, string>>;
}

export interface SoundEventConfig {
  type: SoundEffectType;
  nameKey: TranslationKey;
  descKey: TranslationKey;
}

export const SOUND_PRESETS: SoundPreset[] = [
  {
    id: SoundPackId.TvQuiz,
    nameKey: "soundPresetTvQuiz",
    descriptionKey: "soundPresetTvQuizDesc",
  },
  {
    id: SoundPackId.ClassicArcade,
    nameKey: "soundPresetClassicArcade",
    descriptionKey: "soundPresetClassicArcadeDesc",
  },
  {
    id: SoundPackId.MinimalDigital,
    nameKey: "soundPresetMinimalDigital",
    descriptionKey: "soundPresetMinimalDigitalDesc",
  },
  {
    id: SoundPackId.CartoonFun,
    nameKey: "soundPresetCartoonFun",
    descriptionKey: "soundPresetCartoonFunDesc",
  },
  {
    id: SoundPackId.Custom,
    nameKey: "soundPresetCustom",
    descriptionKey: "soundPresetCustomDesc",
  },
];

export const SOUND_EVENTS: SoundEventConfig[] = [
  {
    type: SoundEffectType.Buzzer,
    nameKey: "soundEventBuzzer",
    descKey: "soundEventBuzzerDesc",
  },
  {
    type: SoundEffectType.Correct,
    nameKey: "soundEventCorrect",
    descKey: "soundEventCorrectDesc",
  },
  {
    type: SoundEffectType.Incorrect,
    nameKey: "soundEventIncorrect",
    descKey: "soundEventIncorrectDesc",
  },
  {
    type: SoundEffectType.FalseStart,
    nameKey: "soundEventFalseStart",
    descKey: "soundEventFalseStartDesc",
  },
  {
    type: SoundEffectType.RoundStart,
    nameKey: "soundEventRoundStart",
    descKey: "soundEventRoundStartDesc",
  },
  {
    type: SoundEffectType.RoundWin,
    nameKey: "soundEventRoundWin",
    descKey: "soundEventRoundWinDesc",
  },
  {
    type: SoundEffectType.Explosion,
    nameKey: "soundEventExplosion",
    descKey: "soundEventExplosionDesc",
  },
  {
    type: SoundEffectType.TimerTick,
    nameKey: "soundEventTimerTick",
    descKey: "soundEventTimerTickDesc",
  },
];
