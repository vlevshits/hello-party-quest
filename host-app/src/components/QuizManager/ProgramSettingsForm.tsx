import { Field, Input, RichTextEditor, SegmentedControl, Stepper, Switch } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import type { QuizProgram } from "@/modes/types";
import { QuizInputMode, QuizMediaKind, QuizScoringMode, QuizSlideLayout } from "@/types/enums";
import { QuizMediaPicker } from "./QuizMediaPicker";
import { SlideFontPicker } from "./SlideFontPicker";
import { SlideLayoutPicker } from "./SlideLayoutPicker";

export interface ProgramSettingsFormProps {
  program: QuizProgram;
  onChange: (partial: Partial<QuizProgram>) => void;
  onAssetUploaded?: (assetId: string) => void;
}

export function ProgramSettingsForm({
  program,
  onChange,
  onAssetUploaded,
}: ProgramSettingsFormProps) {
  const t = useT();
  const pointsEnabled = program.pointsEnabled ?? true;
  const timerEnabled = program.timerEnabled ?? program.defaultTimerSeconds > 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      <div className="space-y-4">
        <Field label={t("quizProgramTitleLabel")}>
          <Input
            value={program.title}
            onChange={(e) => onChange({ title: e.target.value })}
            placeholder={t("quizProgramTitlePlaceholder")}
          />
        </Field>

        <Field label={t("quizProgramDescLabel")}>
          <RichTextEditor
            key={`${program.id}-desc`}
            value={program.description ?? ""}
            onChange={(description) => onChange({ description })}
            placeholder={t("quizProgramDescPlaceholder")}
            ariaLabel={t("quizProgramDescLabel")}
            minHeightClassName="min-h-[140px]"
          />
        </Field>

        <div className="space-y-1.5">
          <QuizMediaPicker
            key={`${program.id}-default-bg`}
            programId={program.id}
            asset={program.defaultBackground}
            allowedKinds={[QuizMediaKind.Image]}
            label={t("quizDefaultBackgroundLabel")}
            onChange={(defaultBackground) => onChange({ defaultBackground })}
            onAssetUploaded={onAssetUploaded}
          />
          <p className="text-[11px] text-muted-foreground font-sans">
            {t("quizDefaultBackgroundHint")}
          </p>
        </div>

        <SlideLayoutPicker
          label={t("quizDefaultLayoutLabel")}
          value={program.defaultLayout ?? QuizSlideLayout.ClassicTop}
          onChange={(defaultLayout) => onChange({ defaultLayout })}
        />

        <SlideFontPicker
          label={t("quizDefaultFontLabel")}
          value={program.defaultFont}
          onChange={(defaultFont) => onChange({ defaultFont })}
        />
      </div>

      <div className="space-y-4">
        <Field label={t("quizInputModeLabel")}>
          <SegmentedControl
            size="md"
            value={program.inputMode}
            onChange={(inputMode) => onChange({ inputMode })}
            options={[
              { value: QuizInputMode.BuzzerRun, label: t("quizInputBuzzerRun") },
              { value: QuizInputMode.Choice, label: t("quizInputChoice") },
            ]}
          />
        </Field>

        <div className="rounded-2xl border border-border/80 bg-muted/20 p-3 space-y-3">
          <Switch
            variant="indigo"
            checked={pointsEnabled}
            onCheckedChange={(nextPointsEnabled) =>
              onChange({ pointsEnabled: nextPointsEnabled })
            }
            label={t("quizEnablePointsLabel")}
          />

          {pointsEnabled && (
            <div className="space-y-3 pt-1">
              <Field label={t("quizScoringModeLabel")}>
                <SegmentedControl
                  size="md"
                  value={program.scoringMode}
                  onChange={(scoringMode) => onChange({ scoringMode })}
                  options={[
                    { value: QuizScoringMode.Teams, label: t("quizScoringTeams") },
                    { value: QuizScoringMode.SharedScore, label: t("quizScoringShared") },
                  ]}
                />
              </Field>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Stepper
                  label={t("quizDefaultPointsLabel")}
                  value={program.defaultPoints}
                  min={0}
                  max={10000}
                  step={25}
                  variant="indigo"
                  onChange={(defaultPoints) => onChange({ defaultPoints })}
                />
                <Stepper
                  label={t("quizDefaultPenaltyLabel")}
                  value={program.defaultPenalty}
                  min={0}
                  max={5000}
                  step={25}
                  variant="red"
                  onChange={(defaultPenalty) => onChange({ defaultPenalty })}
                />
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-border/80 bg-muted/20 p-3 space-y-3">
          <Switch
            variant="indigo"
            checked={timerEnabled}
            onCheckedChange={(nextTimerEnabled) =>
              onChange({
                timerEnabled: nextTimerEnabled,
                ...(nextTimerEnabled && program.defaultTimerSeconds <= 0
                  ? { defaultTimerSeconds: 20 }
                  : {}),
              })
            }
            label={t("quizEnableTimerLabel")}
          />

          {timerEnabled && (
            <Stepper
              label={t("quizDefaultTimerLabel")}
              value={program.defaultTimerSeconds > 0 ? program.defaultTimerSeconds : 20}
              min={1}
              max={300}
              step={5}
              unit={t("quizSecondsShort")}
              variant="indigo"
              onChange={(defaultTimerSeconds) => onChange({ defaultTimerSeconds })}
            />
          )}
        </div>

        <div className="rounded-2xl border border-border/80 bg-muted/20 p-3 flex flex-col items-start gap-1">
          <Switch
            variant="indigo"
            checked={program.autoOpenInput}
            onCheckedChange={(autoOpenInput) =>
              onChange({ autoOpenInput })
            }
            label={t("quizAutoOpenInputLabel")}
          />
          {program.inputMode === QuizInputMode.Choice && (
            <Switch
              variant="indigo"
              checked={program.hideOptionsUntilInputOpen}
              onCheckedChange={(hideOptionsUntilInputOpen) =>
                onChange({ hideOptionsUntilInputOpen })
              }
              label={t("quizHideOptionsLabel")}
            />
          )}
          <Switch
            variant="indigo"
            checked={program.autoRevealOnCorrect}
            onCheckedChange={(autoRevealOnCorrect) =>
              onChange({ autoRevealOnCorrect })
            }
            label={t("quizAutoRevealLabel")}
          />
        </div>
      </div>
    </div>
  );
}
