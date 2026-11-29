import { useCallback, useEffect, useMemo, useState } from "react";
import { useOptionalT } from "@/contexts/I18nContext";
import { useLatest } from "@/hooks/infra/useLatest";
import { usePersistentState } from "@/hooks/infra/usePersistentState";
import { getTranslation, type TranslateFn } from "@/i18n";
import { nullableStringCodec } from "@/lib/storage";
import type { QuizProgram } from "@/modes/types";
import {
  collectProgramReferencedAssetIds,
  deleteProgramQuizMediaDir,
  duplicateQuizMediaDir,
  generateQuizId,
  pruneQuizMedia,
  reconcileQuizMediaDirs,
} from "@/services/quizMedia";
import {
  deleteQuizProgramRecord,
  ensureQuizProgramsSeeded,
  saveAllQuizPrograms,
  saveQuizProgram,
} from "@/services/quizStorage";
import { LanguageCode, QuizInputMode, QuizScoringMode, StorageKey } from "@/types/enums";
import { buildDefaultQuizPrograms } from "./defaults";
import type { QuizProgramConfigSummary } from "./types";

const ACTIVE_PROGRAM_CODEC = nullableStringCodec();

export interface UseQuizProgramsOptions {
  onActiveInputModeChange?: (inputMode: QuizInputMode) => void;
  onActiveProgramConfigChange?: (config: QuizProgramConfigSummary) => void;
}

export function useQuizPrograms({
  onActiveInputModeChange,
  onActiveProgramConfigChange,
}: UseQuizProgramsOptions = {}) {
  const optionalT = useOptionalT();
  const t: TranslateFn = useMemo(
    () => optionalT ?? ((key) => getTranslation(LanguageCode.En, key)),
    [optionalT]
  );
  const tRef = useLatest(t);
  const onInputModeChangeRef = useLatest(onActiveInputModeChange);
  const onProgramConfigChangeRef = useLatest(onActiveProgramConfigChange);

  const [programs, setPrograms] = useState<QuizProgram[]>(() =>
    buildDefaultQuizPrograms(t)
  );
  const [isLoaded, setIsLoaded] = useState(false);
  const [activeProgramId, setActiveProgramId] = usePersistentState(
    StorageKey.QuizActiveProgramId,
    ACTIVE_PROGRAM_CODEC
  );

  const programsRef = useLatest(programs);
  const activeProgramIdRef = useLatest(activeProgramId);

  useEffect(() => {
    let mounted = true;
    ensureQuizProgramsSeeded(() => buildDefaultQuizPrograms(tRef.current))
      .then(async (loaded) => {
        if (!mounted) return;
        const resolved = loaded.length > 0 ? loaded : buildDefaultQuizPrograms(tRef.current);
        setPrograms(resolved);
        const currentSelectedId = activeProgramIdRef.current;
        if (!currentSelectedId || !resolved.some((p) => p.id === currentSelectedId)) {
          if (resolved[0]) {
            setActiveProgramId(resolved[0].id);
          }
        }
        setIsLoaded(true);
        await reconcileQuizMediaDirs(resolved.map((p) => p.id)).catch((err) => {
          console.warn("[useQuizPrograms] Failed to reconcile media dirs:", err);
        });
      })
      .catch((err) => {
        console.error("[useQuizPrograms] Failed to load quiz programs:", err);
        if (mounted) {
          setIsLoaded(true);
        }
      });
    return () => {
      mounted = false;
    };
  }, [tRef, activeProgramIdRef, setActiveProgramId]);

  const activeProgram = useMemo(() => {
    if (programs.length === 0) return null;
    return programs.find((p) => p.id === activeProgramId) ?? programs[0] ?? null;
  }, [programs, activeProgramId]);

  const activeInputMode = activeProgram?.inputMode;
  const activeScoringMode = activeProgram?.scoringMode;
  const activePointsEnabled = activeProgram?.pointsEnabled;
  useEffect(() => {
    if (activeInputMode) {
      onInputModeChangeRef.current?.(activeInputMode);
      onProgramConfigChangeRef.current?.({
        inputMode: activeInputMode,
        scoringMode: activeScoringMode ?? QuizScoringMode.Teams,
        pointsEnabled: activePointsEnabled ?? true,
      });
    }
  }, [
    activeInputMode,
    activeScoringMode,
    activePointsEnabled,
    onInputModeChangeRef,
    onProgramConfigChangeRef,
  ]);

  const selectProgram = useCallback(
    (programId: string) => {
      const target = programsRef.current.find((p) => p.id === programId);
      if (!target) return;
      setActiveProgramId(target.id);
      onInputModeChangeRef.current?.(target.inputMode);
      onProgramConfigChangeRef.current?.({
        inputMode: target.inputMode,
        scoringMode: target.scoringMode,
        pointsEnabled: target.pointsEnabled,
      });
    },
    [programsRef, setActiveProgramId, onInputModeChangeRef, onProgramConfigChangeRef]
  );

  const createProgram = useCallback(
    async (inputMode: QuizInputMode = QuizInputMode.BuzzerRun): Promise<QuizProgram> => {
      const now = Date.now();
      const newProgram: QuizProgram = {
        id: generateQuizId("quiz"),
        title: tRef.current("quizUntitledProgram"),
        inputMode,
        scoringMode: QuizScoringMode.Teams,
        pointsEnabled: true,
        timerEnabled: false,
        defaultPoints: 100,
        defaultPenalty: 0,
        defaultTimerSeconds: 20,
        hideOptionsUntilInputOpen: false,
        autoRevealOnCorrect: inputMode === QuizInputMode.BuzzerRun,
        autoOpenInput: false,
        slides: [],
        createdAt: now,
        updatedAt: now,
        isBuiltIn: false,
      };
      const next = [...programsRef.current, newProgram];
      setPrograms(next);
      setActiveProgramId(newProgram.id);
      await saveQuizProgram(newProgram);
      return newProgram;
    },
    [tRef, programsRef, setActiveProgramId]
  );

  const saveProgram = useCallback(
    async (program: QuizProgram): Promise<void> => {
      const updated: QuizProgram = {
        ...program,
        updatedAt: Date.now(),
      };
      const current = programsRef.current;
      const exists = current.some((p) => p.id === updated.id);
      const next = exists
        ? current.map((p) => (p.id === updated.id ? updated : p))
        : [...current, updated];
      setPrograms(next);
      await saveQuizProgram(updated);
      const keepIds = collectProgramReferencedAssetIds(updated);
      await pruneQuizMedia(updated.id, keepIds).catch((err) => {
        console.warn("[useQuizPrograms] Failed to prune unused media:", err);
      });
      if (activeProgramIdRef.current === updated.id) {
        onInputModeChangeRef.current?.(updated.inputMode);
        onProgramConfigChangeRef.current?.({
          inputMode: updated.inputMode,
          scoringMode: updated.scoringMode,
          pointsEnabled: updated.pointsEnabled,
        });
      }
    },
    [programsRef, activeProgramIdRef, onInputModeChangeRef, onProgramConfigChangeRef]
  );

  const duplicateProgram = useCallback(
    async (programId: string): Promise<QuizProgram | null> => {
      const source = programsRef.current.find((p) => p.id === programId);
      if (!source) return null;
      const newId = generateQuizId("quiz");
      const now = Date.now();
      const rewriteUrl = (url: string) =>
        url.startsWith(`qhmedia://localhost/${source.id}/`)
          ? url.replace(`qhmedia://localhost/${source.id}/`, `qhmedia://localhost/${newId}/`)
          : url;

      const copy: QuizProgram = {
        ...source,
        id: newId,
        title: `${source.title} (${tRef.current("quizDuplicateProgram")})`,
        isBuiltIn: false,
        createdAt: now,
        updatedAt: now,
        ...(source.defaultBackground
          ? {
              defaultBackground: {
                ...source.defaultBackground,
                url: rewriteUrl(source.defaultBackground.url),
              },
            }
          : {}),
        slides: source.slides.map((slide) => {
          const media = slide.media ? { ...slide.media, url: rewriteUrl(slide.media.url) } : undefined;
          const background = slide.background
            ? { ...slide.background, url: rewriteUrl(slide.background.url) }
            : undefined;
          if ("revealMedia" in slide || "options" in slide) {
            return {
              ...slide,
              ...(media ? { media } : {}),
              ...(background ? { background } : {}),
              ...(slide.revealMedia
                ? { revealMedia: { ...slide.revealMedia, url: rewriteUrl(slide.revealMedia.url) } }
                : {}),
              ...(slide.options
                ? {
                    options: slide.options.map((opt) => ({
                      ...opt,
                      ...(opt.image
                        ? { image: { ...opt.image, url: rewriteUrl(opt.image.url) } }
                        : {}),
                    })),
                  }
                : {}),
            };
          }
          return {
            ...slide,
            ...(media ? { media } : {}),
            ...(background ? { background } : {}),
          };
        }),
      };

      await duplicateQuizMediaDir(source.id, newId).catch((err) => {
        console.warn("[useQuizPrograms] Failed to duplicate media dir:", err);
      });
      const next = [...programsRef.current, copy];
      setPrograms(next);
      setActiveProgramId(copy.id);
      await saveQuizProgram(copy);
      return copy;
    },
    [programsRef, tRef, setActiveProgramId]
  );

  const deleteProgram = useCallback(
    async (programId: string): Promise<void> => {
      const next = programsRef.current.filter((p) => p.id !== programId);
      setPrograms(next);
      await deleteQuizProgramRecord(programId);
      await deleteProgramQuizMediaDir(programId).catch((err) => {
        console.warn("[useQuizPrograms] Failed to delete program media dir:", err);
      });
      if (activeProgramIdRef.current === programId) {
        setActiveProgramId(next[0]?.id ?? null);
      }
    },
    [programsRef, activeProgramIdRef, setActiveProgramId]
  );

  const importProgram = useCallback(
    async (program: QuizProgram): Promise<void> => {
      const existing = programsRef.current;
      const next = existing.some((p) => p.id === program.id)
        ? existing.map((p) => (p.id === program.id ? program : p))
        : [...existing, program];
      setPrograms(next);
      setActiveProgramId(program.id);
      await saveQuizProgram(program);
    },
    [programsRef, setActiveProgramId]
  );

  const resetBuiltInDemos = useCallback(async (): Promise<QuizProgram[]> => {
    const demos = buildDefaultQuizPrograms(tRef.current);
    const demoIds = new Set(demos.map((d) => d.id));
    const customPrograms = programsRef.current.filter((p) => !demoIds.has(p.id));
    const next = [...demos, ...customPrograms];
    setPrograms(next);
    await saveAllQuizPrograms(next);
    if (!activeProgramIdRef.current && demos[0]) {
      setActiveProgramId(demos[0].id);
    }
    return next;
  }, [tRef, programsRef, activeProgramIdRef, setActiveProgramId]);

  return {
    programs,
    activeProgram,
    activeProgramId: activeProgram?.id ?? activeProgramId,
    isLoaded,
    selectProgram,
    createProgram,
    saveProgram,
    duplicateProgram,
    deleteProgram,
    importProgram,
    resetBuiltInDemos,
  };
}
