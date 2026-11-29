import { describe, it, expect, beforeEach } from "vitest";
import { getTranslation } from "@/hooks/useI18n";
import { buildDefaultQuizPrograms } from "@/modes/quiz";
import {
  buildQuizBundleManifest,
  slugifyQuizTitle,
  stripForeignLocalMedia,
} from "@/services/quizBundle";
import { collectProgramReferencedAssetIds } from "@/services/quizMedia";
import {
  deleteQuizProgramRecord,
  ensureQuizProgramsSeeded,
  loadQuizPrograms,
  saveQuizProgram,
} from "@/services/quizStorage";
import {
  LanguageCode,
  QuizInputMode,
  QuizMediaKind,
  QuizMediaSource,
  QuizScoringMode,
  QuizSlideType,
} from "@/types/enums";

describe("quizStorage & quizBundle", () => {
  const enT = ((key: Parameters<typeof getTranslation>[1]) =>
    getTranslation(LanguageCode.En, key)) as Parameters<typeof buildDefaultQuizPrograms>[0];

  beforeEach(() => {
    localStorage.clear();
  });

  it("seeds built-in demos on first launch and supports CRUD via storage fallback", async () => {
    const seeded = await ensureQuizProgramsSeeded(() => buildDefaultQuizPrograms(enT));
    expect(seeded).toHaveLength(2);
    expect(seeded.map((p) => p.id)).toEqual([
      "builtin-quiz-buzzer-demo",
      "builtin-quiz-choice-demo",
    ]);

    const loaded = await loadQuizPrograms();
    expect(loaded).toHaveLength(2);

    const custom = {
      id: "custom-quiz-1",
      title: "Friday Trivia",
      inputMode: QuizInputMode.BuzzerRun,
      scoringMode: QuizScoringMode.Teams,
      pointsEnabled: true,
      timerEnabled: true,
      defaultPoints: 100,
      defaultPenalty: 0,
      defaultTimerSeconds: 15,
      hideOptionsUntilInputOpen: false,
      autoRevealOnCorrect: true,
      autoOpenInput: false,
      slides: [
        {
          id: "s1",
          type: QuizSlideType.Info as const,
          title: "Welcome",
        },
      ],
      createdAt: 1700000001000,
      updatedAt: 1700000001000,
    };

    await saveQuizProgram(custom);
    const afterSave = await loadQuizPrograms();
    expect(afterSave.some((p) => p.id === "custom-quiz-1")).toBe(true);

    await deleteQuizProgramRecord("custom-quiz-1");
    const afterDelete = await loadQuizPrograms();
    expect(afterDelete.some((p) => p.id === "custom-quiz-1")).toBe(false);
  });

  it("rewrites qhmedia:// URLs (including backgrounds) to relative media/ paths and retains IDs on prune collection", () => {
    const program = {
      id: "prog-1",
      title: "My Awesome Quiz!!",
      inputMode: QuizInputMode.Choice,
      scoringMode: QuizScoringMode.Teams,
      pointsEnabled: true,
      timerEnabled: true,
      defaultPoints: 100,
      defaultPenalty: 0,
      defaultTimerSeconds: 20,
      hideOptionsUntilInputOpen: false,
      autoRevealOnCorrect: false,
      autoOpenInput: true,
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      isBuiltIn: true,
      defaultBackground: {
        id: "bg0",
        kind: QuizMediaKind.Image,
        source: QuizMediaSource.Local,
        url: "qhmedia://localhost/prog-1/bg0.jpg",
        mimeType: "image/jpeg",
        fileName: "stage.jpg",
        byteSize: 4096,
      },
      slides: [
        {
          id: "q1",
          type: QuizSlideType.Question as const,
          prompt: "Listen",
          media: {
            id: "a1",
            kind: QuizMediaKind.Audio,
            source: QuizMediaSource.Local,
            url: "qhmedia://localhost/prog-1/a1.mp3",
            mimeType: "audio/mpeg",
            fileName: "song.mp3",
            byteSize: 2048,
          },
          background: {
            id: "bg1",
            kind: QuizMediaKind.Image,
            source: QuizMediaSource.Local,
            url: "qhmedia://localhost/prog-1/bg1.png",
            mimeType: "image/png",
            fileName: "slide-bg.png",
            byteSize: 1024,
          },
          options: [
            { id: "o1", label: "Yes", isCorrect: true },
            { id: "o2", label: "No", isCorrect: false },
          ],
        },
      ],
    };

    const keepIds = collectProgramReferencedAssetIds(program);
    expect(keepIds).toContain("bg0");
    expect(keepIds).toContain("a1");
    expect(keepIds).toContain("bg1");

    const manifest = buildQuizBundleManifest(program);

    expect(manifest.schemaVersion).toBe("1.0");
    expect(manifest.program.isBuiltIn).toBe(false);
    expect(manifest.program.autoOpenInput).toBe(true);
    expect(manifest.program.defaultBackground?.url).toBe("media/bg0.jpg");
    expect(manifest.program.slides[0]?.media?.url).toBe("media/a1.mp3");
    expect(manifest.program.slides[0]?.background?.url).toBe("media/bg1.png");
    expect(slugifyQuizTitle("My Awesome Quiz!!")).toBe("my-awesome-quiz");
  });

  it("strips foreign qhmedia:// references on backgrounds and slide assets not scoped to targetProgramId", () => {
    const sanitized = stripForeignLocalMedia(
      {
        id: "new-prog",
        title: "Crafted Pack",
        inputMode: QuizInputMode.Choice,
        scoringMode: QuizScoringMode.SharedScore,
        pointsEnabled: true,
        timerEnabled: true,
        defaultPoints: 100,
        defaultPenalty: 0,
        defaultTimerSeconds: 20,
        hideOptionsUntilInputOpen: false,
        autoRevealOnCorrect: false,
        autoOpenInput: false,
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
        defaultBackground: {
          id: "foreignBgProg",
          kind: QuizMediaKind.Image,
          source: QuizMediaSource.Local,
          url: "qhmedia://localhost/victim-prog/foreignBgProg.jpg",
          mimeType: "image/jpeg",
          fileName: "foreign-prog-bg.jpg",
          byteSize: 120,
        },
        slides: [
          {
            id: "q1",
            type: QuizSlideType.Question,
            prompt: "Smuggled media test",
            media: {
              id: "foreign1",
              kind: QuizMediaKind.Image,
              source: QuizMediaSource.Local,
              url: "qhmedia://localhost/victim-prog/foreign1.png",
              mimeType: "image/png",
              fileName: "foreign1.png",
              byteSize: 100,
            },
            background: {
              id: "foreignSlideBg",
              kind: QuizMediaKind.Image,
              source: QuizMediaSource.Local,
              url: "qhmedia://localhost/victim-prog/foreignSlideBg.png",
              mimeType: "image/png",
              fileName: "foreign-slide-bg.png",
              byteSize: 100,
            },
            revealMedia: {
              id: "own1",
              kind: QuizMediaKind.Audio,
              source: QuizMediaSource.Local,
              url: "qhmedia://localhost/new-prog/own1.mp3",
              mimeType: "audio/mpeg",
              fileName: "own1.mp3",
              byteSize: 200,
            },
            options: [
              {
                id: "o1",
                label: "A",
                isCorrect: true,
                image: {
                  id: "foreignOpt",
                  kind: QuizMediaKind.Image,
                  source: QuizMediaSource.Local,
                  url: "qhmedia://localhost/victim-prog/foreignOpt.png",
                  mimeType: "image/png",
                  fileName: "foreignOpt.png",
                  byteSize: 50,
                },
              },
              {
                id: "o2",
                label: "B",
                isCorrect: false,
              },
            ],
          },
        ],
      },
      "new-prog"
    );

    expect(sanitized.defaultBackground).toBeUndefined();
    const slide = sanitized.slides[0];
    expect(slide?.media).toBeUndefined();
    expect(slide?.background).toBeUndefined();
    if (slide?.type === QuizSlideType.Question) {
      expect(slide.revealMedia?.url).toBe("qhmedia://localhost/new-prog/own1.mp3");
      expect(slide.options?.[0]?.image).toBeUndefined();
    }
  });
});
