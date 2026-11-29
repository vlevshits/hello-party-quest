import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/contexts/I18nContext";
import { useAsyncAction } from "@/hooks/infra/useAsyncAction";
import { useLatest } from "@/hooks/infra/useLatest";
import { useTransientMessage } from "@/hooks/infra/useTransientMessage";
import type { QuizProgram, QuizSlide } from "@/modes/types";
import { exportQuizBundle, importQuizBundle } from "@/services/quizBundle";
import { deleteQuizMedia, generateQuizId } from "@/services/quizMedia";
import { isTauriRuntime } from "@/services/serialReceiver";
import { QuizInputMode, QuizSlideType } from "@/types/enums";

export type PendingDiscardAction =
  | { type: "close" }
  | { type: "switch"; programId: string }
  | null;

export interface QuizManagerActions {
  onSelectProgram: (programId: string) => void;
  onCreateProgram: (inputMode?: QuizInputMode) => Promise<QuizProgram>;
  onSaveProgram: (program: QuizProgram) => Promise<void>;
  onDuplicateProgram: (programId: string) => Promise<QuizProgram | null>;
  onDeleteProgram: (programId: string) => Promise<void>;
  onImportProgram: (program: QuizProgram) => Promise<void>;
  onResetDemos: () => Promise<QuizProgram[]>;
}

export interface UseQuizManagerStateOptions {
  isOpen: boolean;
  programs: QuizProgram[];
  activeProgramId: string | null;
  onClose: () => void;
  actions: QuizManagerActions;
}

export function useQuizManagerState({
  isOpen,
  programs,
  activeProgramId,
  onClose,
  actions,
}: UseQuizManagerStateOptions) {
  const {
    onSelectProgram,
    onCreateProgram,
    onSaveProgram,
    onDuplicateProgram,
    onDeleteProgram,
    onImportProgram,
    onResetDemos,
  } = actions;
  const t = useT();
  const [activeTab, setActiveTab] = useState<"settings" | "slides">("settings");
  const [draftProgram, setDraftProgram] = useState<QuizProgram | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState("");
  const [selectedSlideId, setSelectedSlideId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [pendingDiscardAction, setPendingDiscardAction] =
    useState<PendingDiscardAction>(null);
  const savedSnapshotSyncRef = useRef("");
  const pendingAssetsRef = useRef<string[]>([]);
  const importInputRef = useRef<HTMLInputElement>(null);

  const { message: feedback, show: showFeedback } = useTransientMessage<{
    text: string;
    isError: boolean;
  }>(3500);
  const tRef = useLatest(t);
  const programsRef = useLatest(programs);
  const draftRef = useLatest(draftProgram);
  const onSelectRef = useLatest(onSelectProgram);
  const onSaveRef = useLatest(onSaveProgram);
  const onCloseRef = useLatest(onClose);

  const isDirty =
    draftProgram !== null && JSON.stringify(draftProgram) !== savedSnapshot;

  const hasUnsavedDraftChanges = useCallback(
    () =>
      draftRef.current !== null &&
      JSON.stringify(draftRef.current) !== savedSnapshotSyncRef.current,
    [draftRef]
  );

  const loadDraftFromProgram = useCallback((program: QuizProgram | null) => {
    pendingAssetsRef.current = [];
    setPendingDiscardAction(null);
    if (!program) {
      savedSnapshotSyncRef.current = "";
      setSavedSnapshot("");
      setDraftProgram(null);
      setSelectedSlideId(null);
      return;
    }
    const cloned = structuredClone(program);
    const serialized = JSON.stringify(cloned);
    savedSnapshotSyncRef.current = serialized;
    setSavedSnapshot(serialized);
    setDraftProgram(cloned);
    setSelectedSlideId(cloned.slides[0]?.id ?? null);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const initial =
      programsRef.current.find((p) => p.id === activeProgramId) ??
      programsRef.current[0] ??
      null;
    loadDraftFromProgram(initial);
  }, [isOpen, activeProgramId, programsRef, loadDraftFromProgram]);

  const cleanupPendingUploads = useCallback(async (programId: string | undefined) => {
    const ids = pendingAssetsRef.current;
    pendingAssetsRef.current = [];
    if (!programId || ids.length === 0) return;
    for (const assetId of ids) {
      await deleteQuizMedia(programId, assetId).catch((err) => {
        console.warn("[QuizManager] Failed to clean up unconfirmed upload:", err);
      });
    }
  }, []);

  const handleCloseModal = useCallback(async () => {
    if (hasUnsavedDraftChanges()) {
      setPendingDiscardAction({ type: "close" });
      return;
    }
    await cleanupPendingUploads(draftRef.current?.id);
    onCloseRef.current();
  }, [cleanupPendingUploads, draftRef, hasUnsavedDraftChanges, onCloseRef]);

  const handleSwitchDraftProgram = useCallback(
    async (programId: string) => {
      if (programId === draftRef.current?.id) return;
      if (hasUnsavedDraftChanges()) {
        setPendingDiscardAction({ type: "switch", programId });
        return;
      }
      await cleanupPendingUploads(draftRef.current?.id);
      const target = programsRef.current.find((p) => p.id === programId) ?? null;
      loadDraftFromProgram(target);
      if (target) {
        onSelectRef.current(target.id);
      }
    },
    [
      cleanupPendingUploads,
      draftRef,
      hasUnsavedDraftChanges,
      programsRef,
      loadDraftFromProgram,
      onSelectRef,
    ]
  );

  const handleConfirmDiscard = useCallback(async () => {
    const action = pendingDiscardAction;
    setPendingDiscardAction(null);
    if (!action) return;
    await cleanupPendingUploads(draftRef.current?.id);
    if (action.type === "close") {
      onCloseRef.current();
      return;
    }
    const target = programsRef.current.find((p) => p.id === action.programId) ?? null;
    loadDraftFromProgram(target);
    if (target) {
      onSelectRef.current(target.id);
    }
  }, [
    pendingDiscardAction,
    cleanupPendingUploads,
    draftRef,
    onCloseRef,
    programsRef,
    loadDraftFromProgram,
    onSelectRef,
  ]);

  const registerPendingAsset = useCallback((assetId: string) => {
    if (!pendingAssetsRef.current.includes(assetId)) {
      pendingAssetsRef.current.push(assetId);
    }
  }, []);

  const { run: handleSaveDraft, isPending: isSaving } = useAsyncAction(
    async () => {
      const current = draftRef.current;
      if (!current) return;
      pendingAssetsRef.current = [];
      await onSaveRef.current(current);
      const serialized = JSON.stringify(current);
      savedSnapshotSyncRef.current = serialized;
      setSavedSnapshot(serialized);
      showFeedback({ text: tRef.current("quizProgramSaved"), isError: false });
    },
    {
      errorMessage: "Failed to save quiz program:",
      onError: () =>
        showFeedback({ text: tRef.current("errorGeneric"), isError: true }),
    }
  );

  const { run: handleCreateProgram, isPending: isCreating } = useAsyncAction(
    async (inputMode: QuizInputMode = QuizInputMode.BuzzerRun) => {
      await cleanupPendingUploads(draftRef.current?.id);
      const created = await onCreateProgram(inputMode);
      loadDraftFromProgram(created);
      setActiveTab("settings");
    },
    {
      errorMessage: "Failed to create quiz program:",
      onError: () =>
        showFeedback({ text: tRef.current("errorGeneric"), isError: true }),
    }
  );

  const { run: handleDuplicateProgram, isPending: isDuplicating } = useAsyncAction(
    async () => {
      const currentId = draftRef.current?.id;
      if (!currentId) return;
      const duplicated = await onDuplicateProgram(currentId);
      if (duplicated) {
        loadDraftFromProgram(duplicated);
      }
    },
    {
      errorMessage: "Failed to duplicate quiz program:",
      onError: () =>
        showFeedback({ text: tRef.current("errorGeneric"), isError: true }),
    }
  );

  const { run: handleConfirmDelete, isPending: isDeleting } = useAsyncAction(
    async () => {
      if (!deleteTargetId) return;
      const deletingId = deleteTargetId;
      setDeleteTargetId(null);
      pendingAssetsRef.current = [];
      await onDeleteProgram(deletingId);
      const remaining = programsRef.current.filter((p) => p.id !== deletingId);
      loadDraftFromProgram(remaining[0] ?? null);
      showFeedback({ text: tRef.current("quizProgramDeleted"), isError: false });
    },
    {
      errorMessage: "Failed to delete quiz program:",
      onError: () =>
        showFeedback({ text: tRef.current("errorGeneric"), isError: true }),
    }
  );

  const { run: handleExportBundle, isPending: isExporting } = useAsyncAction(
    async () => {
      const current = draftRef.current;
      if (!current) return;
      const saved = await exportQuizBundle(current);
      if (saved) {
        showFeedback({ text: tRef.current("quizExportSuccess"), isError: false });
      }
    },
    {
      errorMessage: "Failed to export .qhquiz bundle:",
      onError: () =>
        showFeedback({ text: tRef.current("quizExportFailed"), isError: true }),
    }
  );

  const { run: handleImportBundle, isPending: isImporting } = useAsyncAction(
    async (file?: File) => {
      const imported = await importQuizBundle(file);
      if (!imported) return;
      await onImportProgram(imported);
      loadDraftFromProgram(imported);
      showFeedback({ text: tRef.current("quizImportSuccess"), isError: false });
    },
    {
      errorMessage: "Failed to import .qhquiz bundle:",
      onError: () =>
        showFeedback({ text: tRef.current("quizImportFailed"), isError: true }),
    }
  );

  const { run: handleResetDemos, isPending: isResettingDemos } = useAsyncAction(
    async () => {
      const restored = await onResetDemos();
      const currentId = draftRef.current?.id;
      const refreshed =
        (currentId ? restored.find((p) => p.id === currentId) : undefined) ??
        restored[0] ??
        null;
      loadDraftFromProgram(refreshed);
      showFeedback({ text: tRef.current("quizDemosRestored"), isError: false });
    },
    {
      errorMessage: "Failed to restore demo quizzes:",
      onError: () =>
        showFeedback({ text: tRef.current("errorGeneric"), isError: true }),
    }
  );

  const triggerImportBundle = useCallback(() => {
    if (isTauriRuntime()) {
      void handleImportBundle();
    } else {
      importInputRef.current?.click();
    }
  }, [handleImportBundle]);

  const handleImportFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      void handleImportBundle(file);
    },
    [handleImportBundle]
  );

  const updateDraftFields = useCallback((partial: Partial<QuizProgram>) => {
    setDraftProgram((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...partial };
      if (
        partial.inputMode === QuizInputMode.Choice &&
        prev.inputMode !== QuizInputMode.Choice
      ) {
        next.slides = prev.slides.map((slide) => {
          if (slide.type !== QuizSlideType.Question) return slide;
          if (slide.options && slide.options.length >= 2) return slide;
          return {
            ...slide,
            options: [
              { id: generateQuizId("opt"), label: "A", isCorrect: true },
              { id: generateQuizId("opt"), label: "B", isCorrect: false },
            ],
          };
        });
      }
      return next;
    });
  }, []);

  const addSlide = useCallback((type: QuizSlideType) => {
    const newId = generateQuizId("slide");
    setDraftProgram((prev) => {
      if (!prev) return prev;
      const newSlide: QuizSlide =
        type === QuizSlideType.Info
          ? {
              id: newId,
              type: QuizSlideType.Info,
              title: tRef.current("quizUntitledSlide"),
              body: "",
            }
          : {
              id: newId,
              type: QuizSlideType.Question,
              prompt: tRef.current("quizUntitledSlide"),
              ...(prev.inputMode === QuizInputMode.Choice
                ? {
                    options: [
                      { id: generateQuizId("opt"), label: "A", isCorrect: true },
                      { id: generateQuizId("opt"), label: "B", isCorrect: false },
                    ],
                  }
                : {}),
            };
      return { ...prev, slides: [...prev.slides, newSlide] };
    });
    setSelectedSlideId(newId);
    setActiveTab("slides");
  }, [tRef]);

  const updateSlide = useCallback((updatedSlide: QuizSlide) => {
    setDraftProgram((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        slides: prev.slides.map((s) => (s.id === updatedSlide.id ? updatedSlide : s)),
      };
    });
  }, []);

  const moveSlide = useCallback((slideId: string, direction: "up" | "down") => {
    setDraftProgram((prev) => {
      if (!prev) return prev;
      const idx = prev.slides.findIndex((s) => s.id === slideId);
      if (idx < 0) return prev;
      const swapIdx = direction === "up" ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= prev.slides.length) return prev;
      const copy = [...prev.slides];
      const currentItem = copy[idx];
      const swapItem = copy[swapIdx];
      if (!currentItem || !swapItem) return prev;
      copy[idx] = swapItem;
      copy[swapIdx] = currentItem;
      return { ...prev, slides: copy };
    });
  }, []);

  const deleteSlide = useCallback((slideId: string) => {
    setDraftProgram((prev) => {
      if (!prev) return prev;
      const nextSlides = prev.slides.filter((s) => s.id !== slideId);
      return { ...prev, slides: nextSlides };
    });
    setSelectedSlideId((prevId) => {
      if (prevId !== slideId) return prevId;
      const remaining = draftRef.current?.slides.filter((s) => s.id !== slideId) ?? [];
      return remaining[0]?.id ?? null;
    });
  }, [draftRef]);

  const selectedSlide =
    draftProgram?.slides.find((s) => s.id === selectedSlideId) ??
    draftProgram?.slides[0] ??
    null;

  return {
    activeTab,
    setActiveTab,
    draftProgram,
    selectedSlide,
    selectedSlideId: selectedSlide?.id ?? null,
    setSelectedSlideId,
    deleteTargetId,
    setDeleteTargetId,
    isDirty,
    pendingDiscardAction,
    setPendingDiscardAction,
    importInputRef,
    feedback,
    isBusy:
      isSaving ||
      isCreating ||
      isDuplicating ||
      isDeleting ||
      isExporting ||
      isImporting ||
      isResettingDemos,
    handleCloseModal,
    handleSwitchDraftProgram,
    handleConfirmDiscard,
    registerPendingAsset,
    handleSaveDraft,
    handleCreateProgram,
    handleDuplicateProgram,
    handleConfirmDelete,
    handleExportBundle,
    triggerImportBundle,
    handleImportFileChange,
    handleResetDemos,
    updateDraftFields,
    addSlide,
    updateSlide,
    moveSlide,
    deleteSlide,
  };
}
