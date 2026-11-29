import { describe, it, expect } from "vitest";
import {
  isSafeBundleMediaPath,
  isSafeQhMediaUrl,
  isSafeQuizMediaUrl,
  validateQuizManifest,
  validateQuizProgram,
  validateQuizProgramsList,
} from "@/lib/jsonValidators";
import { QUIZ_FONT_META, QUIZ_FONT_ORDER } from "@/modes/quiz";
import { sanitizeRichText, stripRichText } from "@/lib/richText";
import {
  QuizFontFamily,
  QuizInputMode,
  QuizMediaKind,
  QuizMediaSource,
  QuizScoringMode,
  QuizSlideLayout,
  QuizSlideType,
} from "@/types/enums";

describe("Quiz URL & manifest.json validators", () => {
  it("allows strictly local qhmedia:// / bundle media/ URLs and rejects https or unsafe schemes", () => {
    expect(isSafeQuizMediaUrl("qhmedia://localhost/prog-1/clip.mp4", QuizMediaSource.Local)).toBe(true);
    expect(isSafeQuizMediaUrl("media/clip.mp4", QuizMediaSource.Local, true)).toBe(true);
    expect(isSafeQuizMediaUrl("media/clip.mp4", QuizMediaSource.Local, false)).toBe(false);
    expect(isSafeQuizMediaUrl("https://cdn.example.com/clip.mp4", QuizMediaSource.Local)).toBe(false);
    expect(isSafeQuizMediaUrl("https://cdn.example.com/clip.mp4", "https" as QuizMediaSource)).toBe(false);
    expect(isSafeQuizMediaUrl("http://cdn.example.com/clip.mp4")).toBe(false);
    expect(isSafeQuizMediaUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeQuizMediaUrl("file:///etc/passwd")).toBe(false);
    expect(isSafeQuizMediaUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeQuizMediaUrl("not-a-url")).toBe(false);
  });

  it("validates qhmedia://localhost/ and media/ paths without path traversal", () => {
    expect(isSafeQhMediaUrl("qhmedia://localhost/prog-1/asset_1.mp4")).toBe(true);
    expect(isSafeQhMediaUrl("qhmedia://localhost/../secret/asset.mp4")).toBe(false);
    expect(isSafeQhMediaUrl("qhmedia://prog-1/asset.mp4")).toBe(false);

    expect(isSafeBundleMediaPath("media/asset_1.mp3")).toBe(true);
    expect(isSafeBundleMediaPath("media/../evil.mp3")).toBe(false);
    expect(isSafeBundleMediaPath("/media/asset_1.mp3")).toBe(false);
  });

  it("validates well-formed manifest.json and rejects invalid schemas or unsafe URLs", () => {
    const validManifest = {
      schemaVersion: "1.0",
      exportedAt: 1700000000000,
      program: {
        id: "prog-1",
        title: "Party Pack",
        inputMode: QuizInputMode.Choice,
        scoringMode: QuizScoringMode.SharedScore,
        defaultPoints: 100,
        defaultPenalty: 0,
        defaultTimerSeconds: 20,
        hideOptionsUntilInputOpen: false,
        autoRevealOnCorrect: false,
        autoOpenInput: true,
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
        slides: [
          {
            id: "s-info",
            type: QuizSlideType.Info,
            title: "Intro",
            media: {
              id: "asset_1",
              kind: QuizMediaKind.Image,
              source: QuizMediaSource.Local,
              url: "media/asset_1.png",
              mimeType: "image/png",
              fileName: "intro.png",
              byteSize: 1024,
            },
          },
          {
            id: "s-q1",
            type: QuizSlideType.Question,
            prompt: "Pick one",
            revealMedia: {
              id: "asset_2",
              kind: QuizMediaKind.Audio,
              source: QuizMediaSource.Local,
              url: "media/asset_2.mp3",
              mimeType: "audio/mpeg",
              fileName: "reveal.mp3",
              byteSize: 512,
            },
            options: [
              { id: "o1", label: "One", isCorrect: true },
              { id: "o2", label: "Two", isCorrect: false },
            ],
          },
        ],
      },
    };

    expect(validateQuizManifest(validManifest)).not.toBeNull();
    expect(validateQuizManifest({ ...validManifest, schemaVersion: "2.0" })).toBeNull();

    const unsafeUrlManifest = {
      ...validManifest,
      program: {
        ...validManifest.program,
        slides: [
          {
            id: "s-info",
            type: QuizSlideType.Info,
            title: "Evil",
            media: {
              id: "asset_evil",
              kind: QuizMediaKind.Image,
              source: QuizMediaSource.Local,
              url: "javascript:alert(1)",
              mimeType: "image/png",
              fileName: "evil.png",
              byteSize: 10,
            },
          },
        ],
      },
    };
    expect(validateQuizManifest(unsafeUrlManifest)).toBeNull();

    const httpsUrlManifest = {
      ...validManifest,
      program: {
        ...validManifest.program,
        slides: [
          {
            id: "s-info",
            type: QuizSlideType.Info,
            title: "Remote HTTPS rejected",
            media: {
              id: "asset_https",
              kind: QuizMediaKind.Image,
              source: "https",
              url: "https://media.example.com/remote.png",
              mimeType: "image/png",
              fileName: "remote.png",
              byteSize: 10,
            },
          },
        ],
      },
    };
    expect(validateQuizManifest(httpsUrlManifest)).toBeNull();

    const tooFewChoiceOptions = {
      ...validManifest,
      program: {
        ...validManifest.program,
        slides: [
          {
            id: "s-bad",
            type: QuizSlideType.Question,
            prompt: "Only 1 option",
            options: [{ id: "o1", label: "Solo", isCorrect: true }],
          },
        ],
      },
    };
    expect(validateQuizManifest(tooFewChoiceOptions)).toBeNull();
  });

  it("sanitizes formatted rich text and strips unsafe tags/attributes", () => {
    const clean = sanitizeRichText(
      '<p>Hello <b>world</b> <script>alert(1)</script><span onclick="evil()" style="color:red"><em>team</em></span></p><ul><li>One</li></ul>'
    );
    expect(clean).toBe("<p>Hello <strong>world</strong> <em>team</em></p><ul><li>One</li></ul>");
    expect(stripRichText(clean)).toBe("Hello world team One");
  });

  it("migrates legacy quiz programs lacking pointsEnabled / timerEnabled defaults", () => {
    const timedLegacy = validateQuizProgram({
      id: "legacy-1",
      title: "Legacy Timed",
      inputMode: QuizInputMode.BuzzerRun,
      defaultTimerSeconds: 25,
      slides: [],
    });
    expect(timedLegacy?.pointsEnabled).toBe(true);
    expect(timedLegacy?.timerEnabled).toBe(true);

    const untimedLegacy = validateQuizProgram({
      id: "legacy-2",
      title: "Legacy Untimed",
      inputMode: QuizInputMode.Choice,
      defaultTimerSeconds: 0,
      slides: [],
    });
    expect(untimedLegacy?.pointsEnabled).toBe(true);
    expect(untimedLegacy?.timerEnabled).toBe(false);

    const disabledExplicit = validateQuizProgram({
      id: "explicit-off",
      title: "No Points / No Timer",
      inputMode: QuizInputMode.BuzzerRun,
      pointsEnabled: false,
      timerEnabled: false,
      defaultTimerSeconds: 20,
      slides: [],
    });
    expect(disabledExplicit?.pointsEnabled).toBe(false);
    expect(disabledExplicit?.timerEnabled).toBe(false);
    expect(disabledExplicit?.defaultTimerSeconds).toBe(20);
  });

  it("validates program defaultBackground and per-slide background strictly as images", () => {
    const validWithBackgrounds = validateQuizProgram({
      id: "bg-prog",
      title: "Visual Deck",
      inputMode: QuizInputMode.BuzzerRun,
      defaultBackground: {
        id: "bg_prog",
        kind: QuizMediaKind.Image,
        source: QuizMediaSource.Local,
        url: "qhmedia://localhost/bg-prog/bg_prog.jpg",
        mimeType: "image/jpeg",
        fileName: "stage.jpg",
        byteSize: 2048,
      },
      slides: [
        {
          id: "info-1",
          type: QuizSlideType.Info,
          title: "Welcome",
          background: {
            id: "bg_info",
            kind: QuizMediaKind.Image,
            source: QuizMediaSource.Local,
            url: "qhmedia://localhost/bg-prog/bg_info.png",
            mimeType: "image/png",
            fileName: "info-bg.png",
            byteSize: 1024,
          },
        },
        {
          id: "q-1",
          type: QuizSlideType.Question,
          prompt: "Question 1",
          background: {
            id: "bg_q",
            kind: QuizMediaKind.Image,
            source: QuizMediaSource.Local,
            url: "qhmedia://localhost/bg-prog/bg_q.png",
            mimeType: "image/png",
            fileName: "q-bg.png",
            byteSize: 1024,
          },
        },
      ],
    });
    expect(validWithBackgrounds?.defaultBackground?.id).toBe("bg_prog");
    expect(validWithBackgrounds?.slides[0]?.background?.id).toBe("bg_info");
    expect(validWithBackgrounds?.slides[1]?.background?.id).toBe("bg_q");

    const invalidDefaultKind = validateQuizProgram({
      id: "bad-prog-bg",
      title: "Bad Program Bg",
      inputMode: QuizInputMode.BuzzerRun,
      defaultBackground: {
        id: "aud_bg",
        kind: QuizMediaKind.Audio,
        source: QuizMediaSource.Local,
        url: "qhmedia://localhost/bad-prog-bg/aud_bg.mp3",
        mimeType: "audio/mpeg",
        fileName: "song.mp3",
        byteSize: 1024,
      },
      slides: [],
    });
    expect(invalidDefaultKind).toBeNull();

    const invalidSlideKind = validateQuizProgram({
      id: "bad-slide-bg",
      title: "Bad Slide Bg",
      inputMode: QuizInputMode.BuzzerRun,
      slides: [
        {
          id: "q-bad",
          type: QuizSlideType.Question,
          prompt: "Video background rejected",
          background: {
            id: "vid_bg",
            kind: QuizMediaKind.Video,
            source: QuizMediaSource.Local,
            url: "qhmedia://localhost/bad-slide-bg/vid_bg.mp4",
            mimeType: "video/mp4",
            fileName: "loop.mp4",
            byteSize: 1024,
          },
        },
      ],
    });
    expect(invalidSlideKind).toBeNull();
  });

  it("validates all 6 QuizSlideLayout presets on defaultLayout and slides and rejects bogus values", () => {
    const allLayouts = Object.values(QuizSlideLayout);
    expect(allLayouts).toHaveLength(6);

    for (const layout of allLayouts) {
      const parsed = validateQuizProgram({
        id: `layout-${layout}`,
        title: `Layout ${layout}`,
        inputMode: QuizInputMode.Choice,
        defaultLayout: layout,
        slides: [
          {
            id: "s-info",
            type: QuizSlideType.Info,
            title: "Info",
            layout,
          },
          {
            id: "s-q",
            type: QuizSlideType.Question,
            prompt: "Question",
            layout,
            options: [
              { id: "o1", label: "One", isCorrect: true },
              { id: "o2", label: "Two", isCorrect: false },
            ],
          },
        ],
      });
      expect(parsed?.defaultLayout).toBe(layout);
      expect(parsed?.slides[0]?.layout).toBe(layout);
      expect(parsed?.slides[1]?.layout).toBe(layout);
    }

    const omittedLayout = validateQuizProgram({
      id: "layout-none",
      title: "Default Layout Omitted",
      inputMode: QuizInputMode.BuzzerRun,
      slides: [{ id: "s1", type: QuizSlideType.Info, title: "Hello" }],
    });
    expect(omittedLayout?.defaultLayout).toBeUndefined();
    expect("defaultLayout" in (omittedLayout ?? {})).toBe(false);
    expect(omittedLayout?.slides[0]?.layout).toBeUndefined();

    expect(
      validateQuizProgram({
        id: "bad-default-layout",
        title: "Bad Program Layout",
        inputMode: QuizInputMode.BuzzerRun,
        defaultLayout: "diagonal_chaos",
        slides: [],
      })
    ).toBeNull();

    expect(
      validateQuizProgram({
        id: "bad-slide-layout",
        title: "Bad Slide Layout",
        inputMode: QuizInputMode.BuzzerRun,
        slides: [
          {
            id: "s-bad",
            type: QuizSlideType.Info,
            title: "Bad",
            layout: "unsupported_preset",
          },
        ],
      })
    ).toBeNull();
  });

  it("validates all 28 QuizFontFamily presets on defaultFont and slides and rejects bogus values", () => {
    const allFonts = Object.values(QuizFontFamily);
    expect(allFonts).toHaveLength(28);
    expect(QUIZ_FONT_ORDER).toHaveLength(28);
    expect(new Set(QUIZ_FONT_ORDER).size).toBe(28);
    expect(Object.keys(QUIZ_FONT_META)).toHaveLength(28);

    for (const font of allFonts) {
      const parsed = validateQuizProgram({
        id: `font-${font}`,
        title: `Font ${font}`,
        inputMode: QuizInputMode.Choice,
        defaultFont: font,
        slides: [
          {
            id: "s-info",
            type: QuizSlideType.Info,
            title: "Info",
            font,
          },
          {
            id: "s-q",
            type: QuizSlideType.Question,
            prompt: "Question",
            font,
            options: [
              { id: "o1", label: "One", isCorrect: true },
              { id: "o2", label: "Two", isCorrect: false },
            ],
          },
        ],
      });
      expect(parsed?.defaultFont).toBe(font);
      expect(parsed?.slides[0]?.font).toBe(font);
      expect(parsed?.slides[1]?.font).toBe(font);
    }

    const importedList = validateQuizProgramsList([
      {
        id: "prog-new-fonts",
        title: "New Fonts Pack",
        inputMode: QuizInputMode.BuzzerRun,
        defaultFont: QuizFontFamily.PressStart2P,
        slides: [
          {
            id: "s-caveat",
            type: QuizSlideType.Question,
            prompt: "Handwritten prompt",
            font: QuizFontFamily.Caveat,
          },
        ],
      },
    ]);
    expect(importedList).toHaveLength(1);
    expect(importedList?.[0]?.defaultFont).toBe(QuizFontFamily.PressStart2P);
    expect(importedList?.[0]?.slides[0]?.font).toBe(QuizFontFamily.Caveat);

    const omittedFont = validateQuizProgram({
      id: "font-none",
      title: "Default Font Omitted",
      inputMode: QuizInputMode.BuzzerRun,
      slides: [{ id: "s1", type: QuizSlideType.Info, title: "Hello" }],
    });
    expect(omittedFont?.defaultFont).toBeUndefined();
    expect("defaultFont" in (omittedFont ?? {})).toBe(false);
    expect(omittedFont?.slides[0]?.font).toBeUndefined();
    expect("font" in (omittedFont?.slides[0] ?? {})).toBe(false);

    expect(
      validateQuizProgram({
        id: "bad-default-font",
        title: "Bad Program Font",
        inputMode: QuizInputMode.BuzzerRun,
        defaultFont: "comic_papyrus",
        slides: [],
      })
    ).toBeNull();

    expect(
      validateQuizProgram({
        id: "bad-slide-font",
        title: "Bad Slide Font",
        inputMode: QuizInputMode.BuzzerRun,
        slides: [
          {
            id: "s-bad",
            type: QuizSlideType.Question,
            prompt: "Bad font",
            font: "unsupported_font",
          },
        ],
      })
    ).toBeNull();
  });
});
