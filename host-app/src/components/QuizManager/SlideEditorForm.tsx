import { useState } from "react";
import { Field, Input, RichTextEditor, SegmentedControl, Switch, Textarea } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { cn } from "@/lib/utils";
import type { QuizMediaAsset, QuizSlide } from "@/modes/types";
import { QuizFontFamily, QuizInputMode, QuizMediaKind, QuizScoringMode, QuizSlideLayout, QuizSlideType } from "@/types/enums";
import { OptionBuilder } from "./OptionBuilder";
import { OptionalTimerCard } from "./OptionalTimerCard";
import { QuizMediaPicker } from "./QuizMediaPicker";
import { SlideFontPicker } from "./SlideFontPicker";
import { SlideLayoutPicker } from "./SlideLayoutPicker";
import { SlidePreviewStage } from "./SlidePreviewStage";

export interface SlideEditorFormProps {
  programId: string;
  inputMode: QuizInputMode;
  slide: QuizSlide | null;
  slideMeta?: {
    slideIndex: number;
    totalSlides: number;
  };
  defaults?: {
    programTitle?: string;
    scoringMode?: QuizScoringMode;
    pointsEnabled?: boolean;
    timerEnabled?: boolean;
    hideOptionsUntilInputOpen?: boolean;
    points: number;
    penalty: number;
    timerSeconds: number;
    defaultBackground?: QuizMediaAsset;
    defaultLayout?: QuizSlideLayout;
    defaultFont?: QuizFontFamily;
  };
  onUpdateSlide: (slide: QuizSlide) => void;
  onAssetUploaded?: (assetId: string) => void;
}

export function SlideEditorForm({
  programId,
  inputMode,
  slide,
  slideMeta,
  defaults,
  onUpdateSlide,
  onAssetUploaded,
}: SlideEditorFormProps) {
  const t = useT();
  const [editorTab, setEditorTab] = useState<"edit" | "preview">("edit");

  if (!slide) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground font-sans">
        {t("quizEmptySlidesHint")}
      </div>
    );
  }

  const modeSwitcher = (
    <div className="flex xl:hidden items-center justify-end pb-1">
      <SegmentedControl
        size="md"
        value={editorTab}
        onChange={(next) => setEditorTab(next as "edit" | "preview")}
        options={[
          { value: "edit", label: t("quizEditorTabEdit") },
          { value: "preview", label: t("quizEditorTabPreview") },
        ]}
      />
    </div>
  );

  const backgroundPicker = (
    <div className="space-y-1.5">
      <QuizMediaPicker
        key={`${slide.id}-bg`}
        programId={programId}
        asset={slide.background}
        allowedKinds={[QuizMediaKind.Image]}
        label={t("quizSlideBackgroundLabel")}
        onChange={(background) => onUpdateSlide({ ...slide, background })}
        onAssetUploaded={onAssetUploaded}
      />
      {!slide.background && defaults?.defaultBackground && (
        <p className="text-[11px] text-muted-foreground font-sans">
          {t("quizSlideBackgroundInheritedHint")}
        </p>
      )}
    </div>
  );

  const layoutPicker = (
    <SlideLayoutPicker
      label={t("quizSlideLayoutLabel")}
      value={slide.layout}
      onChange={(layout) => onUpdateSlide({ ...slide, layout })}
      allowInheritDefault
      inheritedLayout={defaults?.defaultLayout ?? QuizSlideLayout.ClassicTop}
    />
  );

  const fontPicker = (
    <SlideFontPicker
      label={t("quizSlideFontLabel")}
      value={slide.font}
      onChange={(font) => onUpdateSlide({ ...slide, font })}
      allowInheritDefault
      inheritedFont={defaults?.defaultFont ?? QuizFontFamily.System}
    />
  );

  const inlinePreview = editorTab === "preview" && (
    <div className="xl:hidden space-y-3">
      <SlidePreviewStage
        key={slide.id}
        slide={slide}
        slideIndex={slideMeta?.slideIndex ?? 0}
        totalSlides={slideMeta?.totalSlides ?? 1}
        inputMode={inputMode}
        programContext={
          defaults
            ? {
                title: defaults.programTitle ?? "",
                scoringMode: defaults.scoringMode ?? QuizScoringMode.Teams,
                pointsEnabled: defaults.pointsEnabled ?? true,
                timerEnabled: defaults.timerEnabled ?? true,
                hideOptionsUntilInputOpen: Boolean(
                  defaults.hideOptionsUntilInputOpen
                ),
                defaultPoints: defaults.points,
                defaultTimerSeconds: defaults.timerSeconds,
                defaultBackground: defaults.defaultBackground,
                defaultLayout: defaults.defaultLayout,
                defaultFont: defaults.defaultFont,
              }
            : undefined
        }
      />
    </div>
  );

  const options = slide.type === QuizSlideType.Question ? (slide.options ?? []) : [];

  return (
    <div className="space-y-3">
      {modeSwitcher}
      {inlinePreview}
      <div className={cn("space-y-4", editorTab === "preview" && "hidden xl:block")}>
        {slide.type === QuizSlideType.Info ? (
          <>
            <Field label={t("quizSlideTitleLabel")}>
              <Input
                value={slide.title}
                onChange={(e) => onUpdateSlide({ ...slide, title: e.target.value })}
                placeholder={t("quizSlideTitlePlaceholder")}
              />
            </Field>

            <Field label={t("quizSlideBodyLabel")}>
              <RichTextEditor
                key={`${slide.id}-body`}
                value={slide.body ?? ""}
                onChange={(body) => onUpdateSlide({ ...slide, body })}
                placeholder={t("quizSlideBodyPlaceholder")}
                ariaLabel={t("quizSlideBodyLabel")}
                minHeightClassName="min-h-[100px]"
              />
            </Field>

            <QuizMediaPicker
              key={`${slide.id}-media`}
              programId={programId}
              asset={slide.media}
              label={t("quizMediaQuestionTrack")}
              onChange={(media) => onUpdateSlide({ ...slide, media })}
              onAssetUploaded={onAssetUploaded}
            />

            {backgroundPicker}
            {layoutPicker}
            {fontPicker}
          </>
        ) : (
          <>
            <Field label={t("quizQuestionPromptLabel")}>
              <Textarea
                value={slide.prompt}
                onChange={(e) => onUpdateSlide({ ...slide, prompt: e.target.value })}
                placeholder={t("quizSlidePromptPlaceholder")}
              />
            </Field>

            <QuizMediaPicker
              key={`${slide.id}-media`}
              programId={programId}
              asset={slide.media}
              label={t("quizMediaQuestionTrack")}
              onChange={(media) => onUpdateSlide({ ...slide, media })}
              onAssetUploaded={onAssetUploaded}
            />

            {backgroundPicker}
            {layoutPicker}
            {fontPicker}

            {inputMode === QuizInputMode.BuzzerRun ? (
              <Field label={t("quizAcceptedAnswerHint")}>
                <Input
                  value={slide.acceptedAnswer ?? ""}
                  onChange={(e) =>
                    onUpdateSlide({ ...slide, acceptedAnswer: e.target.value })
                  }
                  placeholder={t("quizAcceptedAnswerPlaceholder")}
                />
              </Field>
            ) : (
              <div className="space-y-3">
                <Switch
                  variant="indigo"
                  checked={Boolean(slide.allowSingleCorrectWin)}
                  onCheckedChange={(allowSingleCorrectWin) =>
                    onUpdateSlide({ ...slide, allowSingleCorrectWin })
                  }
                  label={t("quizAllowSingleCorrectWinLabel")}
                />

                <OptionBuilder
                  programId={programId}
                  options={options}
                  onChange={(nextOptions) =>
                    onUpdateSlide({ ...slide, options: nextOptions })
                  }
                  onAssetUploaded={onAssetUploaded}
                />
              </div>
            )}

            {defaults?.pointsEnabled !== false ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label={t("quizSlidePointsLabel")}>
                  <Input
                    type="number"
                    min={0}
                    value={slide.points ?? ""}
                    onChange={(e) =>
                      onUpdateSlide({
                        ...slide,
                        points:
                          e.target.value === ""
                            ? undefined
                            : Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    placeholder={String(defaults?.points ?? 100)}
                  />
                </Field>

                <Field label={t("quizSlidePenaltyLabel")}>
                  <Input
                    type="number"
                    min={0}
                    value={slide.penaltyPoints ?? ""}
                    onChange={(e) =>
                      onUpdateSlide({
                        ...slide,
                        penaltyPoints:
                          e.target.value === ""
                            ? undefined
                            : Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    placeholder={String(defaults?.penalty ?? 0)}
                  />
                </Field>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground font-sans rounded-xl border border-dashed border-border/70 px-3 py-2">
                {t("quizPointsDisabledHint")}
              </p>
            )}

            {defaults?.timerEnabled !== false ? (
              <OptionalTimerCard
                key={slide.id}
                seconds={slide.timerSeconds ?? defaults?.timerSeconds ?? 0}
                fallbackSeconds={
                  defaults?.timerSeconds && defaults.timerSeconds > 0
                    ? defaults.timerSeconds
                    : 20
                }
                toggleLabel={t("quizSlideTimerToggleLabel")}
                stepperLabel={t("quizSlideTimerLabel")}
                onChange={(timerSeconds) => onUpdateSlide({ ...slide, timerSeconds })}
              />
            ) : (
              <p className="text-xs text-muted-foreground font-sans rounded-xl border border-dashed border-border/70 px-3 py-2">
                {t("quizTimerDisabledHint")}
              </p>
            )}

            <Field label={t("quizExplanationLabel")}>
              <RichTextEditor
                key={`${slide.id}-explanation`}
                value={slide.explanation ?? ""}
                onChange={(explanation) => onUpdateSlide({ ...slide, explanation })}
                placeholder={t("quizExplanationPlaceholder")}
                ariaLabel={t("quizExplanationLabel")}
                minHeightClassName="min-h-[92px]"
              />
            </Field>

            <QuizMediaPicker
              key={`${slide.id}-reveal`}
              programId={programId}
              asset={slide.revealMedia}
              label={t("quizMediaRevealTrack")}
              onChange={(revealMedia) => onUpdateSlide({ ...slide, revealMedia })}
              onAssetUploaded={onAssetUploaded}
            />
          </>
        )}
      </div>
    </div>
  );
}
