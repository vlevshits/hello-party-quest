import {
  Copy,
  Download,
  HelpCircle,
  Layers,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Trash2,
  Upload,
} from "lucide-react";
import {
  Badge,
  Button,
  ConfirmDialog,
  Input,
  ModalShell,
  Select,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import type { QuizProgram } from "@/modes/types";
import { ConfirmVariant, QuizInputMode } from "@/types/enums";
import { ProgramSettingsForm } from "./ProgramSettingsForm";
import { SlideEditorForm } from "./SlideEditorForm";
import { SlideListPanel } from "./SlideListPanel";
import { SlidePreviewStage } from "./SlidePreviewStage";
import { type QuizManagerActions, useQuizManagerState } from "./useQuizManagerState";

export type { QuizManagerActions };

export interface QuizProgramManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  programs: QuizProgram[];
  activeProgramId: string | null;
  actions: QuizManagerActions;
}

export function QuizProgramManagerModal({
  isOpen,
  onClose,
  programs,
  activeProgramId,
  actions,
}: QuizProgramManagerModalProps) {
  const t = useT();
  const state = useQuizManagerState({
    isOpen,
    programs,
    activeProgramId,
    onClose,
    actions,
  });

  const { draftProgram } = state;

  return (
    <>
      <ModalShell
        open={isOpen}
        onClose={state.handleCloseModal}
        closeLabel={t("close")}
        icon={<HelpCircle className="w-5 h-5" />}
        tone="indigo"
        size="fullscreen"
        title={t("quizProgramManagerTitle")}
        titleBadge={
          draftProgram ? (
            <Badge variant="outline" className="text-[10px] border-indigo-500/30 text-indigo-600 dark:text-indigo-400">
              {draftProgram.slides.length} {t("quizSlidesCountLabel")}
            </Badge>
          ) : undefined
        }
        feedback={{
          message: state.feedback?.text,
          tone: state.feedback?.isError ? "error" : "success",
        }}
        headerActions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!draftProgram || state.isBusy}
              onClick={() => void state.handleExportBundle()}
              className="gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{t("quizExportBundle")}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={state.isBusy}
              onClick={state.triggerImportBundle}
              className="gap-1.5"
            >
              <Upload className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{t("quizImportBundle")}</span>
            </Button>
            <Input
              ref={state.importInputRef}
              type="file"
              accept=".qhquiz,.zip"
              onChange={state.handleImportFileChange}
              className="hidden"
            />
          </>
        }
      >
        {/* Step 1: Select or manage Quiz Program */}
        <div className="flex flex-wrap items-center gap-2 mt-3 pb-3 border-b border-border/60 shrink-0">
          <Select
            wrapperClassName="flex-1 min-w-[200px]"
            aria-label={t("quizProgramsListLabel")}
            value={draftProgram?.id ?? ""}
            onChange={(e) => void state.handleSwitchDraftProgram(e.target.value)}
          >
            {programs.map((program) => (
              <option key={program.id} value={program.id}>
                {program.title} ({program.slides.length})
              </option>
            ))}
          </Select>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={state.isBusy}
            onClick={() => void state.handleCreateProgram(QuizInputMode.BuzzerRun)}
            className="gap-1.5"
          >
            <Plus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>{t("quizNewProgram")}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!draftProgram || state.isBusy}
            onClick={() => void state.handleDuplicateProgram()}
            className="gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{t("quizDuplicateProgram")}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={state.isBusy}
            onClick={() => void state.handleResetDemos()}
            className="gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t("quizResetDemos")}</span>
          </Button>

          {draftProgram && (
            <Button
              type="button"
              variant="destructive"
              size="icon"
              disabled={state.isBusy}
              onClick={() => state.setDeleteTargetId(draftProgram.id)}
              aria-label={t("quizDeleteProgram")}
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
        </div>

        {/* Step 2: Configure selected program settings & slides */}
        <Tabs
          value={state.activeTab}
          onValueChange={(val) => state.setActiveTab(val as "settings" | "slides")}
          className="flex-1 flex flex-col min-h-0 mt-3 overflow-hidden"
        >
          <TabsList className="grid grid-cols-2 self-start h-auto bg-muted/60 p-1 rounded-2xl border border-border/80 shrink-0 mb-3">
            <TabsTrigger
              value="settings"
              className="min-h-11 rounded-xl text-xs font-semibold data-[state=active]:bg-background dark:data-[state=active]:bg-zinc-800 data-[state=active]:text-foreground data-[state=active]:shadow-sm gap-1.5"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{t("quizProgramSettingsTab")}</span>
            </TabsTrigger>
            <TabsTrigger
              value="slides"
              className="min-h-11 rounded-xl text-xs font-semibold data-[state=active]:bg-background dark:data-[state=active]:bg-zinc-800 data-[state=active]:text-foreground data-[state=active]:shadow-sm gap-1.5"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{t("quizSlidesTab")}</span>
              <Badge variant="secondary" className="ml-1 text-[10px] px-1.5 py-0 h-4">
                {draftProgram?.slides.length ?? 0}
              </Badge>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="settings" className="flex-1 min-h-0 overflow-y-auto pr-1 custom-scrollbar m-0">
            {draftProgram && (
              <ProgramSettingsForm
                program={draftProgram}
                onChange={state.updateDraftFields}
                onAssetUploaded={state.registerPendingAsset}
              />
            )}
          </TabsContent>

          <TabsContent value="slides" className="flex-1 min-h-0 flex flex-col overflow-y-auto lg:overflow-hidden m-0">
            {draftProgram && (
              <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4">
                <div className="lg:w-[280px] xl:w-[300px] shrink-0 flex flex-col min-h-0 lg:overflow-y-auto pr-1 custom-scrollbar">
                  <SlideListPanel
                    slides={draftProgram.slides}
                    selectedSlideId={state.selectedSlideId}
                    defaults={{
                      inputMode: draftProgram.inputMode,
                      pointsEnabled: draftProgram.pointsEnabled,
                      timerEnabled: draftProgram.timerEnabled,
                      points: draftProgram.defaultPoints,
                      timerSeconds: draftProgram.defaultTimerSeconds,
                    }}
                    onSelectSlide={state.setSelectedSlideId}
                    onAddSlide={state.addSlide}
                    onMoveSlide={state.moveSlide}
                    onDeleteSlide={state.deleteSlide}
                  />
                </div>
                <div className="min-h-0 flex-1 lg:overflow-y-auto pr-1 custom-scrollbar">
                  <SlideEditorForm
                    programId={draftProgram.id}
                    inputMode={draftProgram.inputMode}
                    slide={state.selectedSlide}
                    slideMeta={{
                      slideIndex: Math.max(
                        0,
                        draftProgram.slides.findIndex(
                          (item) => item.id === state.selectedSlide?.id
                        )
                      ),
                      totalSlides: draftProgram.slides.length,
                    }}
                    defaults={{
                      programTitle: draftProgram.title,
                      scoringMode: draftProgram.scoringMode,
                      pointsEnabled: draftProgram.pointsEnabled,
                      timerEnabled: draftProgram.timerEnabled,
                      hideOptionsUntilInputOpen: draftProgram.hideOptionsUntilInputOpen,
                      points: draftProgram.defaultPoints,
                      penalty: draftProgram.defaultPenalty,
                      timerSeconds: draftProgram.defaultTimerSeconds,
                      defaultBackground: draftProgram.defaultBackground,
                      defaultLayout: draftProgram.defaultLayout,
                      defaultFont: draftProgram.defaultFont,
                    }}
                    onUpdateSlide={state.updateSlide}
                    onAssetUploaded={state.registerPendingAsset}
                  />
                </div>
                {state.selectedSlide && (
                  <div className="hidden xl:flex xl:w-[460px] 2xl:w-[560px] shrink-0 flex-col min-h-0 overflow-y-auto pl-1 custom-scrollbar gap-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground font-sans shrink-0">
                      {t("quizLivePreviewTitle")}
                    </span>
                    <SlidePreviewStage
                      key={`live-${state.selectedSlide.id}`}
                      slide={state.selectedSlide}
                      slideIndex={Math.max(
                        0,
                        draftProgram.slides.findIndex(
                          (item) => item.id === state.selectedSlide?.id
                        )
                      )}
                      totalSlides={draftProgram.slides.length}
                      inputMode={draftProgram.inputMode}
                      programContext={{
                        title: draftProgram.title,
                        scoringMode: draftProgram.scoringMode,
                        pointsEnabled: draftProgram.pointsEnabled,
                        timerEnabled: draftProgram.timerEnabled,
                        hideOptionsUntilInputOpen: draftProgram.hideOptionsUntilInputOpen,
                        defaultPoints: draftProgram.defaultPoints,
                        defaultTimerSeconds: draftProgram.defaultTimerSeconds,
                        defaultBackground: draftProgram.defaultBackground,
                        defaultLayout: draftProgram.defaultLayout,
                        defaultFont: draftProgram.defaultFont,
                      }}
                    />
                  </div>
                )}
              </div>
            )}
          </TabsContent>
        </Tabs>

        <div className="pt-3 mt-3 border-t border-border/60 flex items-center justify-end gap-2 shrink-0">
          <Button type="button" variant="secondary" onClick={() => void state.handleCloseModal()}>
            {t("close")}
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!draftProgram || state.isBusy}
            onClick={() => void state.handleSaveDraft()}
            className="gap-1.5"
          >
            <Save className="w-4 h-4" />
            <span>{t("quizSaveProgram")}</span>
          </Button>
        </div>
      </ModalShell>

      <ConfirmDialog
        isOpen={state.deleteTargetId !== null}
        onClose={() => state.setDeleteTargetId(null)}
        onConfirm={() => void state.handleConfirmDelete()}
        title={t("quizDeleteProgram")}
        description={t("quizDeleteProgramConfirm")}
        confirmLabel={t("quizDeleteProgram")}
        cancelLabel={t("cancel")}
        closeLabel={t("close")}
        variant={ConfirmVariant.Danger}
      />

      <ConfirmDialog
        isOpen={state.pendingDiscardAction !== null}
        onClose={() => state.setPendingDiscardAction(null)}
        onConfirm={() => void state.handleConfirmDiscard()}
        title={t("quizUnsavedChangesTitle")}
        description={t("quizUnsavedChangesDesc")}
        confirmLabel={t("quizDiscardChanges")}
        cancelLabel={t("cancel")}
        closeLabel={t("close")}
        variant={ConfirmVariant.Warning}
      />
    </>
  );
}
