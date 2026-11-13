import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { I18nProvider, useI18nContext, useT } from "@/contexts/I18nContext";
import { useI18n } from "@/hooks/useI18n";
import { LanguageCode, StorageKey } from "@/types/enums";

describe("I18nContext", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("throws when useI18nContext or useI18n is called outside I18nProvider", () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    function OutsideConsumer() {
      useI18n();
      return null;
    }

    expect(() => render(<OutsideConsumer />)).toThrow(
      "useI18nContext / useI18n must be used within an I18nProvider"
    );

    consoleErrorSpy.mockRestore();
  });

  it("provides language, setLanguage, and t via I18nProvider, useT, and useI18n", () => {
    localStorage.setItem(StorageKey.Lang, LanguageCode.En);

    function Consumer() {
      const { language, setLanguage } = useI18nContext();
      const t = useT();
      return (
        <div>
          <span data-testid="lang">{language}</span>
          <span data-testid="retry">{t("errorRetry")}</span>
          <button type="button" onClick={() => setLanguage(LanguageCode.Ru)}>
            switch
          </button>
        </div>
      );
    }

    render(
      <I18nProvider>
        <Consumer />
      </I18nProvider>
    );

    expect(screen.getByTestId("lang")).toHaveTextContent(LanguageCode.En);
    expect(screen.getByTestId("retry")).toHaveTextContent("Retry");

    fireEvent.click(screen.getByRole("button", { name: "switch" }));

    expect(screen.getByTestId("lang")).toHaveTextContent(LanguageCode.Ru);
    expect(screen.getByTestId("retry")).toHaveTextContent("Повторить");
    expect(localStorage.getItem(StorageKey.Lang)).toBe(LanguageCode.Ru);
  });
});
