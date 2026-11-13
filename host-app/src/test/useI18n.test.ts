import { describe, it, expect } from "vitest";
import { translations, getTranslation } from "@/hooks/useI18n";
import { LanguageCode } from "@/types/enums";

describe("useI18n translations", () => {
  it("has identical key sets in en and ru dictionaries", () => {
    const enKeys = Object.keys(translations.en).sort();
    const ruKeys = Object.keys(translations.ru).sort();
    expect(ruKeys).toEqual(enKeys);
  });

  it("has no empty string values in en or ru dictionaries", () => {
    for (const [key, value] of Object.entries(translations.en)) {
      expect(value.trim().length, `en.${key} should not be empty`).toBeGreaterThan(0);
    }
    for (const [key, value] of Object.entries(translations.ru)) {
      expect(value.trim().length, `ru.${key} should not be empty`).toBeGreaterThan(0);
    }
  });

  it("resolves translations for both languages", () => {
    expect(getTranslation(LanguageCode.En, "errorRetry")).toBe("Retry");
    expect(getTranslation(LanguageCode.Ru, "errorRetry")).toBe("Повторить");
  });
});

