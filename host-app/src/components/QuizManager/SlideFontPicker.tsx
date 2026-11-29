import { useMemo, useState } from "react";
import { Badge, Button, Field, Input } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import type { TranslationKey } from "@/hooks/useI18n";
import { cn } from "@/lib/utils";
import {
  QUIZ_FONT_CATEGORY_ORDER,
  QUIZ_FONT_META,
  QUIZ_FONT_ORDER,
  getQuizFontFamilyCss,
} from "@/modes/quiz";
import { QuizFontCategory, QuizFontFamily } from "@/types/enums";

export interface SlideFontPickerProps {
  label: string;
  value?: QuizFontFamily;
  onChange: (font: QuizFontFamily | undefined) => void;
  allowInheritDefault?: boolean;
  inheritedFont?: QuizFontFamily;
}

const FONT_LABEL_KEYS: Record<QuizFontFamily, TranslationKey> = {
  [QuizFontFamily.System]: "quizFontSystem",
  [QuizFontFamily.Inter]: "quizFontInter",
  [QuizFontFamily.Rubik]: "quizFontRubik",
  [QuizFontFamily.OpenSans]: "quizFontOpenSans",
  [QuizFontFamily.Raleway]: "quizFontRaleway",
  [QuizFontFamily.Exo2]: "quizFontExo2",
  [QuizFontFamily.GameShow]: "quizFontGameShow",
  [QuizFontFamily.Unbounded]: "quizFontUnbounded",
  [QuizFontFamily.Oswald]: "quizFontOswald",
  [QuizFontFamily.RussoOne]: "quizFontRussoOne",
  [QuizFontFamily.PressStart2P]: "quizFontPressStart2P",
  [QuizFontFamily.YesevaOne]: "quizFontYesevaOne",
  [QuizFontFamily.EditorialSerif]: "quizFontSerif",
  [QuizFontFamily.PlayfairDisplay]: "quizFontPlayfairDisplay",
  [QuizFontFamily.EBGaramond]: "quizFontEBGaramond",
  [QuizFontFamily.Cormorant]: "quizFontCormorant",
  [QuizFontFamily.Literata]: "quizFontLiterata",
  [QuizFontFamily.PubSlab]: "quizFontSlab",
  [QuizFontFamily.Vollkorn]: "quizFontVollkorn",
  [QuizFontFamily.KellySlab]: "quizFontKellySlab",
  [QuizFontFamily.PartyRounded]: "quizFontRounded",
  [QuizFontFamily.Nunito]: "quizFontNunito",
  [QuizFontFamily.Neucha]: "quizFontNeucha",
  [QuizFontFamily.Caveat]: "quizFontCaveat",
  [QuizFontFamily.Pacifico]: "quizFontPacifico",
  [QuizFontFamily.Lobster]: "quizFontLobster",
  [QuizFontFamily.TechMono]: "quizFontMono",
  [QuizFontFamily.FiraCode]: "quizFontFiraCode",
};

const CATEGORY_LABEL_KEYS: Record<QuizFontCategory, TranslationKey> = {
  [QuizFontCategory.All]: "quizFontCatAll",
  [QuizFontCategory.Sans]: "quizFontCatSans",
  [QuizFontCategory.Display]: "quizFontCatDisplay",
  [QuizFontCategory.Serif]: "quizFontCatSerif",
  [QuizFontCategory.Slab]: "quizFontCatSlab",
  [QuizFontCategory.Rounded]: "quizFontCatRounded",
  [QuizFontCategory.Handwritten]: "quizFontCatHandwritten",
  [QuizFontCategory.Mono]: "quizFontCatMono",
};

const FONT_SPECIMEN = "Aa Бб";

function FontSpecimenTile({ font }: { font: QuizFontFamily }) {
  return (
    <div className="w-full h-10 rounded-lg border border-border/60 bg-muted/40 px-2 flex items-center justify-center overflow-hidden">
      <span
        style={{ fontFamily: getQuizFontFamilyCss(font) }}
        className={cn(
          "font-bold text-foreground leading-none whitespace-nowrap",
          font === QuizFontFamily.PressStart2P ? "text-xs" : "text-base"
        )}
      >
        {FONT_SPECIMEN}
      </span>
    </div>
  );
}

export function SlideFontPicker({
  label,
  value,
  onChange,
  allowInheritDefault = false,
  inheritedFont = QuizFontFamily.System,
}: SlideFontPickerProps) {
  const t = useT();
  const [activeCategory, setActiveCategory] = useState<QuizFontCategory>(
    QuizFontCategory.All
  );
  const [searchQuery, setSearchQuery] = useState("");

  const effectiveSelected = allowInheritDefault
    ? value
    : value ?? QuizFontFamily.System;

  const activeOrInheritedFont =
    value ?? (allowInheritDefault ? inheritedFont : QuizFontFamily.System);

  const activeDisplayName =
    allowInheritDefault && value === undefined
      ? `${t("quizFontInheritDefault")} · ${t(FONT_LABEL_KEYS[activeOrInheritedFont])}`
      : t(FONT_LABEL_KEYS[activeOrInheritedFont]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredFonts = useMemo(() => {
    return QUIZ_FONT_ORDER.filter((preset) => {
      const meta = QUIZ_FONT_META[preset];
      if (
        activeCategory !== QuizFontCategory.All &&
        meta.category !== activeCategory
      ) {
        return false;
      }
      if (!normalizedQuery) return true;
      const presetLabel = t(FONT_LABEL_KEYS[preset]).toLowerCase();
      return (
        presetLabel.includes(normalizedQuery) ||
        meta.searchKeywords.toLowerCase().includes(normalizedQuery) ||
        preset.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [activeCategory, normalizedQuery, t]);

  const showInheritCard =
    allowInheritDefault &&
    activeCategory === QuizFontCategory.All &&
    !normalizedQuery;

  return (
    <Field label={label}>
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-2.5 py-1.5 min-h-11 shrink-0">
            <Badge
              variant="outline"
              className="text-[10px] uppercase tracking-wider border-indigo-500/40 text-indigo-600 dark:text-indigo-400"
            >
              {t("quizFontActiveBadge")}
            </Badge>
            <span
              style={{ fontFamily: getQuizFontFamilyCss(activeOrInheritedFont) }}
              className="text-sm font-bold text-foreground truncate max-w-[180px]"
            >
              {activeDisplayName}
            </span>
          </div>

          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("quizFontSearchPlaceholder")}
            aria-label={t("quizFontSearchPlaceholder")}
            className="sm:flex-1 sm:min-w-[160px]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUIZ_FONT_CATEGORY_ORDER.map((category) => {
            const catLabel = t(CATEGORY_LABEL_KEYS[category]);
            const isCatActive = activeCategory === category;
            return (
              <Button
                key={category}
                type="button"
                variant="outline"
                size="sm"
                aria-pressed={isCatActive}
                onClick={() => setActiveCategory(category)}
                className={cn(
                  "min-h-11 px-3 text-xs",
                  isCatActive
                    ? "border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500/50 text-foreground"
                    : "border-border/80 bg-card/60 text-muted-foreground"
                )}
              >
                {catLabel}
              </Button>
            );
          })}
        </div>

        <div className="max-h-64 overflow-y-auto pr-1 custom-scrollbar grid grid-cols-2 sm:grid-cols-3 gap-2">
          {showInheritCard && (
            <Button
              type="button"
              variant="outline"
              aria-pressed={effectiveSelected === undefined}
              aria-label={t("quizFontInheritDefault")}
              onClick={() => onChange(undefined)}
              className={cn(
                "h-auto min-h-11 p-2 flex-col items-stretch justify-start gap-1.5 whitespace-normal text-left",
                effectiveSelected === undefined
                  ? "border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500/50 text-foreground"
                  : "border-border/80 bg-card/60 text-muted-foreground"
              )}
            >
              <FontSpecimenTile font={inheritedFont} />
              <span className="text-[11px] font-semibold leading-tight text-center">
                {t("quizFontInheritDefault")}
              </span>
            </Button>
          )}

          {filteredFonts.map((preset) => {
            const presetLabel = t(FONT_LABEL_KEYS[preset]);
            const isSelected = effectiveSelected === preset;
            return (
              <Button
                key={preset}
                type="button"
                variant="outline"
                data-font-id={preset}
                aria-pressed={isSelected}
                aria-label={presetLabel}
                onClick={() => onChange(preset)}
                className={cn(
                  "h-auto min-h-11 p-2 flex-col items-stretch justify-start gap-1.5 whitespace-normal text-left",
                  isSelected
                    ? "border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500/50 text-foreground"
                    : "border-border/80 bg-card/60 text-muted-foreground"
                )}
              >
                <FontSpecimenTile font={preset} />
                <span className="text-[11px] font-semibold leading-tight text-center">
                  {presetLabel}
                </span>
              </Button>
            );
          })}

          {!showInheritCard && filteredFonts.length === 0 && (
            <p className="col-span-full py-6 text-center text-xs text-muted-foreground">
              {t("quizFontNoMatches")}
            </p>
          )}
        </div>
      </div>
    </Field>
  );
}
