import { LanguageCode, StorageKey } from "@/types/enums";
import { enumCodec, readStorage } from "@/lib/storage";
import { enCommon } from "./en/common";
import { enSettings } from "./en/settings";
import { enTeams } from "./en/teams";
import { enModes } from "./en/modes";
import { enProjector } from "./en/projector";
import { enTrivia } from "./en/trivia";
import { enQuiz } from "./en/quiz";
import { ruCommon } from "./ru/common";
import { ruSettings } from "./ru/settings";
import { ruTeams } from "./ru/teams";
import { ruModes } from "./ru/modes";
import { ruProjector } from "./ru/projector";
import { ruTrivia } from "./ru/trivia";
import { ruQuiz } from "./ru/quiz";

export type Language = `${LanguageCode}`;

export const translations = {
  en: {
    ...enCommon,
    ...enSettings,
    ...enTeams,
    ...enModes,
    ...enProjector,
    ...enTrivia,
    ...enQuiz,
  },
  ru: {
    ...ruCommon,
    ...ruSettings,
    ...ruTeams,
    ...ruModes,
    ...ruProjector,
    ...ruTrivia,
    ...ruQuiz,
  },
};

export type TranslationKey = keyof typeof translations.en;
export type TranslateFn = (key: TranslationKey) => string;

export interface I18nContextValue {
  language: Language;
  setLanguage: (value: Language | ((prev: Language) => Language)) => void;
  t: TranslateFn;
}

export function getTranslation(lang: Language, key: TranslationKey): string {
  return translations[lang][key] || translations.en[key] || key;
}

export const LANGUAGE_CODES: readonly Language[] = [LanguageCode.En, LanguageCode.Ru];

export function getDefaultLanguage(): Language {
  if (typeof navigator === "undefined") return LanguageCode.En;
  return navigator.language.startsWith(LanguageCode.Ru) ? LanguageCode.Ru : LanguageCode.En;
}

export function getCurrentLanguage(): Language {
  return enumCodec(LANGUAGE_CODES, getDefaultLanguage()).parse(readStorage(StorageKey.Lang));
}
