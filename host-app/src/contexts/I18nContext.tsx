import React, { createContext, useCallback, useContext, useMemo } from "react";
import { enumCodec } from "@/lib/storage";
import { usePersistentState } from "@/hooks/infra/usePersistentState";
import {
  getDefaultLanguage,
  I18nContextValue,
  LANGUAGE_CODES,
  Language,
  TranslateFn,
  TranslationKey,
  translations,
} from "@/i18n";
import { LanguageCode, StorageKey } from "@/types/enums";

export type { I18nContextValue };

const I18nContext = createContext<I18nContextValue | null>(null);

const LANG_SYNC_OPTS = { sync: true };

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const langCodec = useMemo(() => enumCodec(LANGUAGE_CODES, getDefaultLanguage()), []);
  const [language, setLanguage] = usePersistentState<Language>(
    StorageKey.Lang,
    langCodec,
    LANG_SYNC_OPTS
  );

  const t = useCallback<TranslateFn>(
    (key: TranslationKey): string => {
      return translations[language][key] || translations[LanguageCode.En][key] || key;
    },
    [language]
  );

  const value = useMemo<I18nContextValue>(
    () => ({ language, setLanguage, t }),
    [language, setLanguage, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18nContext(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18nContext / useI18n must be used within an I18nProvider");
  }
  return ctx;
}

export function useT(): TranslateFn {
  return useI18nContext().t;
}

export function useOptionalT(): TranslateFn | null {
  return useContext(I18nContext)?.t ?? null;
}
