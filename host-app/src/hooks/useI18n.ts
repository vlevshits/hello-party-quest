import { useI18nContext } from "@/contexts/I18nContext";

export * from "@/i18n";

export function useI18n() {
  return useI18nContext();
}
