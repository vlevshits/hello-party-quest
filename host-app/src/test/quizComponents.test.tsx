import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("@/services/soundEngine", () => ({
  soundEngine: {
    playSfx: vi.fn(),
    playSimonTone: vi.fn(),
    unlock: vi.fn(),
  },
}));

import { I18nProvider } from "@/contexts/I18nContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { ConnectionProvider } from "@/contexts/ConnectionContext";
import { DevicesProvider } from "@/contexts/DevicesContext";
import { TeamsProvider } from "@/contexts/TeamsContext";
import { GameSessionProvider } from "@/contexts/GameSessionContext";
import { ShellUiProvider } from "@/contexts/ShellUiContext";
import { AdminControls as QuizAdminControls } from "@/components/modes/quiz/admin-controls";
import { ProjectorView } from "@/components/ProjectorView";
import { QuizAdjudicationPanel } from "@/components/modes/quiz/QuizAdjudicationPanel";
import { QuizMediaBar } from "@/components/modes/quiz/QuizMediaBar";
import { QuizPodiumView } from "@/components/modes/quiz/QuizPodiumView";
import { PresenterView as QuizPresenterView } from "@/components/modes/quiz/presenter-view";
import { QuizOptionGrid } from "@/components/modes/quiz/QuizOptionGrid";
import { QuizStagePanel } from "@/components/modes/quiz/QuizStagePanel";
import { QuizProgramManagerModal } from "@/components/QuizManager/quiz-program-manager-modal";
import { SlideFontPicker } from "@/components/QuizManager/SlideFontPicker";
import { SlideLayoutPicker } from "@/components/QuizManager/SlideLayoutPicker";
import { SlideListPanel } from "@/components/QuizManager/SlideListPanel";
import { SlidePreviewStage } from "@/components/QuizManager/SlidePreviewStage";
import { TeamTurnBanner } from "@/components/RoundControlCenter/TeamTurnBanner";
import { QUIZ_FONT_ORDER, buildDefaultQuizPrograms } from "@/modes/quiz";
import * as quizMediaService from "@/services/quizMedia";
import { getTranslation } from "@/hooks/useI18n";
import type { QuizSyncState } from "@/modes/types";
import {
  BoxEventStatus,
  GameFormat,
  LanguageCode,
  OperatingMode,
  QuizFontFamily,
  QuizInputMode,
  QuizMediaKind,
  QuizMediaSource,
  QuizMediaTrack,
  QuizScoringMode,
  QuizSlideLayout,
  QuizSlideType,
  QuizStatus,
} from "@/types/enums";

function TestProviders({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider>
      <ToastProvider>
        <SettingsProvider>
          <ConnectionProvider>
            <DevicesProvider>
              <TeamsProvider>
                <GameSessionProvider>
                  <ShellUiProvider>{children}</ShellUiProvider>
                </GameSessionProvider>
              </TeamsProvider>
            </DevicesProvider>
          </ConnectionProvider>
        </SettingsProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

const baseQuizSync: QuizSyncState = {
  programId: "prog-1",
  programTitle: "Friday Night Trivia",
  inputMode: QuizInputMode.Choice,
  scoringMode: QuizScoringMode.Teams,
  pointsEnabled: true,
  timerEnabled: true,
  sharedScore: 0,
  status: QuizStatus.Idle,
  slideIndex: 0,
  totalSlides: 3,
  currentSlide: null,
  optionsVisible: true,
  mappedOptionBoxes: { o1: 1, o2: 2 },
  optionColors: { o1: "#ff0000", o2: "#0044ff" },
  selectedOptionIds: [],
  buzzedTeamId: null,
  lockedOutIds: [],
  timerDurationMs: 20000,
  timerRemainingMs: 20000,
  timerAnchorAt: null,
  playback: null,
  showLeaderboard: false,
  isLastSlideCorrect: null,
  podiumEntries: [
    { id: "t1", name: "Alpha", color: "#ff0000", score: 300, rank: 1 },
    { id: "t2", name: "Beta", color: "#0044ff", score: 200, rank: 2 },
  ],
};

describe("QuizPresenterView", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders Idle, InfoSlide, QuestionSlide (options visible & hidden), RevealAnswer, LeaderboardOverlay, and PodiumView", () => {
    const { rerender } = render(
      <I18nProvider>
        <QuizPresenterView quizState={baseQuizSync} />
      </I18nProvider>
    );
    expect(screen.getByText("Friday Night Trivia")).toBeInTheDocument();
    expect(screen.queryByText("3 slides")).not.toBeInTheDocument();
    expect(screen.queryByText("Choose Option (A–F)")).not.toBeInTheDocument();
    expect(screen.queryByText("First to Buzz (Verbal)")).not.toBeInTheDocument();

    rerender(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            status: QuizStatus.InfoSlide,
            currentSlide: {
              id: "info-1",
              type: QuizSlideType.Info,
              title: "Round 1 Intro",
              body: "Welcome players!",
            },
          }}
        />
      </I18nProvider>
    );
    expect(screen.getByText("Round 1 Intro")).toBeInTheDocument();
    expect(screen.getByText("Welcome players!")).toBeInTheDocument();

    const qSlide = {
      id: "q-1",
      type: QuizSlideType.Question as const,
      prompt: "What is 2 + 2?",
      acceptedAnswer: "4",
      explanation: "Basic arithmetic.",
      points: 100,
      options: [
        { id: "o1", label: "Three", isCorrect: false },
        { id: "o2", label: "Four", isCorrect: true },
      ],
    };

    rerender(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            status: QuizStatus.ShowQuestion,
            currentSlide: qSlide,
            optionsVisible: false,
          }}
        />
      </I18nProvider>
    );
    expect(screen.getByText("What is 2 + 2?")).toBeInTheDocument();
    expect(screen.getByText("Options hidden until Input Open")).toBeInTheDocument();
    expect(screen.queryByText("Four")).not.toBeInTheDocument();

    rerender(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            status: QuizStatus.RevealAnswer,
            currentSlide: qSlide,
            optionsVisible: true,
            selectedOptionIds: ["o2"],
            isLastSlideCorrect: true,
          }}
        />
      </I18nProvider>
    );
    expect(screen.getByText("Four")).toBeInTheDocument();
    expect(screen.getByText("Basic arithmetic.")).toBeInTheDocument();
    expect(screen.getByText("Correct!")).toBeInTheDocument();

    rerender(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            status: QuizStatus.LockedIn,
            currentSlide: qSlide,
            optionsVisible: true,
            selectedOptionIds: ["o2"],
          }}
        />
      </I18nProvider>
    );
    expect(screen.getByText("Answer Locked In")).toBeInTheDocument();

    rerender(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            status: QuizStatus.RevealAnswer,
            currentSlide: {
              ...qSlide,
              explanation: "<p><strong>Tip:</strong> Add <em>2 + 2</em>.</p>",
            },
            optionsVisible: true,
            selectedOptionIds: ["o2"],
            isLastSlideCorrect: true,
          }}
        />
      </I18nProvider>
    );
    expect(screen.getByText("Tip:").tagName).toBe("STRONG");
    expect(screen.getByText("2 + 2").tagName).toBe("EM");

    rerender(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            status: QuizStatus.RevealAnswer,
            currentSlide: qSlide,
            showLeaderboard: true,
          }}
        />
      </I18nProvider>
    );
    expect(screen.getByText("LEADERBOARD")).toBeInTheDocument();
    expect(screen.getByText("Alpha")).toBeInTheDocument();

    rerender(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            status: QuizStatus.Finished,
            showLeaderboard: false,
          }}
          gameFormat={GameFormat.Team}
        />
      </I18nProvider>
    );
    expect(screen.getByText("Final Podium")).toBeInTheDocument();
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(screen.getByText("Beta")).toBeInTheDocument();

    rerender(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            scoringMode: QuizScoringMode.SharedScore,
            sharedScore: 350,
            status: QuizStatus.Finished,
            showLeaderboard: true,
          }}
          gameFormat={GameFormat.Team}
        />
      </I18nProvider>
    );
    expect(screen.getByText("Final Score")).toBeInTheDocument();
    expect(screen.getByText("350 pts")).toBeInTheDocument();
    expect(screen.queryByText("LEADERBOARD")).not.toBeInTheDocument();
    expect(screen.queryByText("Final Podium")).not.toBeInTheDocument();

    rerender(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            pointsEnabled: false,
            timerEnabled: false,
            status: QuizStatus.ShowQuestion,
            currentSlide: qSlide,
          }}
        />
      </I18nProvider>
    );
    expect(screen.queryByText("100 pts")).not.toBeInTheDocument();
    expect(screen.queryByText("0:20")).not.toBeInTheDocument();

    rerender(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            pointsEnabled: false,
            timerEnabled: false,
            status: QuizStatus.Finished,
            showLeaderboard: true,
          }}
          gameFormat={GameFormat.Team}
        />
      </I18nProvider>
    );
    expect(screen.getByText("Quiz complete!")).toBeInTheDocument();
    expect(screen.getByText("Thanks for playing")).toBeInTheDocument();
    expect(screen.queryByText("LEADERBOARD")).not.toBeInTheDocument();
    expect(screen.queryByText("Final Podium")).not.toBeInTheDocument();
    expect(screen.queryByText("Final Score")).not.toBeInTheDocument();
  });

  it("switches stage media from question media to revealMedia on RevealAnswer", async () => {
    vi.spyOn(quizMediaService, "resolveQuizMediaSrc").mockImplementation(
      async (asset) => ({ src: asset?.url ?? null })
    );

    const mediaSlide = {
      id: "q-media",
      type: QuizSlideType.Question as const,
      prompt: "Identify this landmark",
      acceptedAnswer: "Eiffel Tower",
      media: {
        id: "img_q",
        kind: QuizMediaKind.Image,
        source: QuizMediaSource.Local,
        url: "qhmedia://localhost/prog-1/img_q.jpg",
        mimeType: "image/jpeg",
        fileName: "question.jpg",
        byteSize: 1024,
      },
      revealMedia: {
        id: "img_r",
        kind: QuizMediaKind.Image,
        source: QuizMediaSource.Local,
        url: "qhmedia://localhost/prog-1/img_r.jpg",
        mimeType: "image/jpeg",
        fileName: "reveal.jpg",
        byteSize: 2048,
      },
    };

    const { rerender } = render(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            inputMode: QuizInputMode.BuzzerRun,
            status: QuizStatus.ShowQuestion,
            currentSlide: mediaSlide,
            playback: {
              track: QuizMediaTrack.Question,
              assetId: "img_q",
              isPlaying: false,
              positionSec: 0,
              anchorEpochMs: 0,
              playbackRate: 1,
              commandSeq: 1,
            },
          }}
        />
      </I18nProvider>
    );

    expect(await screen.findByAltText("question.jpg")).toHaveAttribute(
      "src",
      "qhmedia://localhost/prog-1/img_q.jpg"
    );

    rerender(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            inputMode: QuizInputMode.BuzzerRun,
            status: QuizStatus.RevealAnswer,
            currentSlide: mediaSlide,
            isLastSlideCorrect: true,
            playback: {
              track: QuizMediaTrack.Reveal,
              assetId: "img_r",
              isPlaying: true,
              positionSec: 0,
              anchorEpochMs: 0,
              playbackRate: 1,
              commandSeq: 2,
            },
          }}
        />
      </I18nProvider>
    );

    expect(await screen.findByAltText("reveal.jpg")).toHaveAttribute(
      "src",
      "qhmedia://localhost/prog-1/img_r.jpg"
    );
    expect(screen.getByText("Eiffel Tower")).toBeInTheDocument();
  });
});

describe("QuizAdminControls & QuizProgramManagerModal", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("drives 0-box stage progression and opens QuizProgramManagerModal", async () => {
    render(
      <TestProviders>
        <QuizAdminControls boxes={[]} isMasterPaused={false} />
      </TestProviders>
    );

    await waitFor(() => {
      expect(screen.getByText("Start Quiz")).toBeInTheDocument();
    });

    // Start Quiz -> InfoSlide -> Next Slide -> ShowQuestion -> Open Input -> Reveal Answer
    fireEvent.click(screen.getByText("Start Quiz"));
    expect(screen.getByText("Info Slide")).toBeInTheDocument();
    expect(screen.getByText("Welcome to Quiz Night!")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Next Slide"));
    expect(screen.getByText("Question Shown")).toBeInTheDocument();
    expect(screen.getByText("Which planet in our solar system is known as the Red Planet?")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Open Input"));
    expect(screen.getByText("Input Open")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Reveal Answer"));
    expect(screen.getByText("Answer Revealed")).toBeInTheDocument();

    // Open Program Manager modal
    fireEvent.click(screen.getByText("Manage Quiz Programs"));
    await waitFor(() => {
      expect(screen.getByText("Quiz Program Manager")).toBeInTheDocument();
    });
    expect(screen.getByText("Export .qhquiz")).toBeInTheDocument();
    expect(screen.getByText("Import .qhquiz")).toBeInTheDocument();
  });

  it("renders QuizProgramManagerModal tabs and slide list cleanly", () => {
    const enT = ((key: Parameters<typeof getTranslation>[1]) =>
      getTranslation(LanguageCode.En, key)) as Parameters<typeof buildDefaultQuizPrograms>[0];
    const demos = buildDefaultQuizPrograms(enT);

    render(
      <I18nProvider>
        <ToastProvider>
          <QuizProgramManagerModal
            isOpen
            onClose={vi.fn()}
            programs={demos}
            activeProgramId={demos[0]?.id ?? null}
            actions={{
              onSelectProgram: vi.fn(),
              onCreateProgram: vi.fn().mockResolvedValue(demos[0]),
              onSaveProgram: vi.fn().mockResolvedValue(undefined),
              onDuplicateProgram: vi.fn().mockResolvedValue(null),
              onDeleteProgram: vi.fn().mockResolvedValue(undefined),
              onImportProgram: vi.fn().mockResolvedValue(undefined),
              onResetDemos: vi.fn().mockResolvedValue(demos),
            }}
          />
        </ToastProvider>
      </I18nProvider>
    );

    expect(screen.getByText("Quiz Program Manager")).toBeInTheDocument();
    expect(screen.getByText("Program Settings")).toBeInTheDocument();
    expect(screen.getByText("Slides")).toBeInTheDocument();
    expect(screen.getByText("Answer Format")).toBeInTheDocument();
    expect(screen.getByText("First to Buzz (Verbal)")).toBeInTheDocument();
    expect(screen.getByText("Choose Option (A–F)")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Description" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bold" })).toBeInTheDocument();
    expect(screen.getByLabelText("Auto-open Input on Question")).toBeInTheDocument();
    expect(screen.getByLabelText("Enable points & scoring")).toBeInTheDocument();
    expect(screen.getByLabelText("Enable countdown timer")).toBeInTheDocument();

    // Hide options switch is only visible in Choice mode, not BuzzerRun
    expect(screen.queryByLabelText("Hide options until Open Input")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Choose Option (A–F)"));
    expect(screen.getByLabelText("Hide options until Open Input")).toBeInTheDocument();
    fireEvent.click(screen.getByText("First to Buzz (Verbal)"));

    // Toggling off pointsEnabled & timerEnabled hides scoring/timer controls in Program Settings, SlideListPanel & Slide Editor
    fireEvent.click(screen.getByLabelText("Enable points & scoring"));
    expect(screen.queryByText("Scoring Mode")).not.toBeInTheDocument();
    expect(screen.queryByText("Default Points")).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Enable countdown timer"));
    expect(screen.queryByText("Default Timer (sec)")).not.toBeInTheDocument();

    const slidesTab = screen.getByRole("tab", { name: /Slides/i });
    fireEvent.mouseDown(slidesTab);
    fireEvent.click(slidesTab);
    expect(screen.queryByText("100 pts")).not.toBeInTheDocument();
    expect(screen.queryByText("15s")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Which planet in our solar system is known as the Red Planet?"));
    expect(screen.getByText("Points are disabled for this program.")).toBeInTheDocument();
    expect(screen.getByText("Timer is disabled for this program.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Enable Slide Timer")).not.toBeInTheDocument();

    // Re-enable both switches and verify Slide Editor controls return
    const settingsTab = screen.getByRole("tab", { name: /Program Settings/i });
    fireEvent.mouseDown(settingsTab);
    fireEvent.click(settingsTab);
    fireEvent.click(screen.getByLabelText("Enable points & scoring"));
    fireEvent.click(screen.getByLabelText("Enable countdown timer"));
    expect(screen.getByText("Default Timer (sec)")).toBeInTheDocument();

    fireEvent.mouseDown(slidesTab);
    fireEvent.click(slidesTab);
    const q1Cards = screen.getAllByText("Which planet in our solar system is known as the Red Planet?");
    expect(q1Cards.length).toBeGreaterThan(0);
    expect(screen.getByText("Accepted Answer: Mars")).toBeInTheDocument();
    expect(screen.getAllByText("100 pts").length).toBeGreaterThan(0);

    // Select a Question slide and verify slide-level labels, background picker, local-only media, live preview, and timer toggle
    fireEvent.click(q1Cards[0]!);
    expect(screen.getByLabelText("Enable Slide Timer")).toBeInTheDocument();
    expect(screen.getByText("Timer (sec)")).toBeInTheDocument();
    expect(screen.queryByText("Default Timer (sec)")).not.toBeInTheDocument();
    expect(screen.getByText("Slide Background Image")).toBeInTheDocument();
    expect(screen.getAllByText("Upload Local File").length).toBeGreaterThan(0);
    expect(screen.queryByText("Attach HTTPS URL")).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText("https://example.com/media.mp4")).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Enable Slide Timer"));
    expect(screen.getByText("No Timer")).toBeInTheDocument();

    // Live Preview pane updates in real time as Question Prompt edits happen
    expect(screen.getByText("Live Slide Preview")).toBeInTheDocument();
    const promptTextarea = screen.getByPlaceholderText("Enter the question text...");
    fireEvent.change(promptTextarea, { target: { value: "Updated Live Question?" } });
    expect(screen.getAllByText("Updated Live Question?").length).toBeGreaterThan(0);

    // Switch to In-Game Preview and inspect Question Shown / Answer Revealed stages
    fireEvent.click(screen.getByText("In-Game Preview"));
    expect(screen.getAllByText("Preview Stage").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Slide 2").length).toBeGreaterThan(0);
    const revealButtons = screen.getAllByText("Answer Revealed");
    fireEvent.click(revealButtons[0]!);
    expect(screen.getAllByText("Mars").length).toBeGreaterThan(0);
  });

  it("auto-opens input on question slides when autoOpenInput is enabled", async () => {
    render(
      <TestProviders>
        <QuizAdminControls boxes={[]} isMasterPaused={false} />
      </TestProviders>
    );

    await waitFor(() => {
      expect(screen.getByText("Start Quiz")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Manage Quiz Programs"));
    await waitFor(() => {
      expect(screen.getByLabelText("Auto-open Input on Question")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText("Auto-open Input on Question"));
    fireEvent.click(screen.getByText("Save Program"));
    await waitFor(() => {
      expect(screen.getByText("Quiz program saved.")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("Close", { selector: "button" }));
    await waitFor(() => {
      expect(screen.queryByText("Quiz Program Manager")).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Start Quiz"));
    expect(screen.getByText("Info Slide")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Next Slide"));
    expect(screen.getByText("Input Open")).toBeInTheDocument();
  });

  it("freezes active countdown timer during MasterPause and resumes when cleared", async () => {
    const { rerender } = render(
      <TestProviders>
        <QuizAdminControls boxes={[]} isMasterPaused={false} />
      </TestProviders>
    );

    await waitFor(() => {
      expect(screen.getByText("Start Quiz")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Start Quiz"));
    fireEvent.click(screen.getByText("Next Slide"));
    fireEvent.click(screen.getByText("Open Input"));
    expect(screen.getByText("Pause Timer")).toBeInTheDocument();

    rerender(
      <TestProviders>
        <QuizAdminControls boxes={[]} isMasterPaused />
      </TestProviders>
    );

    await waitFor(() => {
      expect(screen.getByText("Resume Timer")).toBeInTheDocument();
    });

    rerender(
      <TestProviders>
        <QuizAdminControls boxes={[]} isMasterPaused={false} />
      </TestProviders>
    );

    await waitFor(() => {
      expect(screen.getByText("Pause Timer")).toBeInTheDocument();
    });
  });

  it("supports SharedScore mode on program level without leaderboard or Add Player", async () => {
    render(
      <TestProviders>
        <QuizAdminControls boxes={[]} isMasterPaused={false} />
      </TestProviders>
    );

    await waitFor(() => {
      expect(screen.getByText("Start Quiz")).toBeInTheDocument();
    });

    expect(screen.getByText("Project Leaderboard")).toBeInTheDocument();
    expect(screen.getByText("Standings")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Manage Quiz Programs"));
    await waitFor(() => {
      expect(screen.getByText("Single Team (Shared Score)")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Single Team (Shared Score)"));
    fireEvent.click(screen.getByText("Save Program"));
    await waitFor(() => {
      expect(screen.getByText("Quiz program saved.")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("Close", { selector: "button" }));

    await waitFor(() => {
      expect(screen.queryByText("Project Leaderboard")).not.toBeInTheDocument();
    });
    expect(screen.queryByText("Standings")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Start Quiz"));
    fireEvent.click(screen.getByText("Next Slide"));
    expect(screen.getByText("Shared Quiz Score")).toBeInTheDocument();
    expect(screen.queryByText("Add Player")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("100"));
    expect(screen.getByText("100 pts")).toBeInTheDocument();
  });

  it("guards Reset Quiz, Delete Slide, and dirty modal close with confirmation dialogs", () => {
    const onResetQuiz = vi.fn();
    const enT = ((key: Parameters<typeof getTranslation>[1]) =>
      getTranslation(LanguageCode.En, key)) as Parameters<typeof buildDefaultQuizPrograms>[0];
    const demos = buildDefaultQuizPrograms(enT);

    render(
      <I18nProvider>
        <QuizStagePanel
          status={QuizStatus.ShowQuestion}
          inputMode={QuizInputMode.BuzzerRun}
          slides={demos[0]!.slides}
          slideIndex={1}
          isInsufficientBoxes={false}
          isMultiSelectChoice={false}
          actions={{
            onStartQuiz: vi.fn(),
            onOpenInput: vi.fn(),
            onRevealAnswer: vi.fn(),
            onNextSlide: vi.fn(),
            onPrevSlide: vi.fn(),
            onGoToSlide: vi.fn(),
            onResetQuiz,
          }}
        />
      </I18nProvider>
    );

    fireEvent.click(screen.getByText("Reset Quiz"));
    expect(onResetQuiz).not.toHaveBeenCalled();
    expect(screen.getByText("Reset Quiz?")).toBeInTheDocument();
    const resetButtons = screen.getAllByText("Reset Quiz");
    fireEvent.click(resetButtons[resetButtons.length - 1]!);
    expect(onResetQuiz).toHaveBeenCalledTimes(1);

    const onDeleteSlide = vi.fn();
    render(
      <I18nProvider>
        <SlideListPanel
          slides={demos[0]!.slides}
          selectedSlideId={demos[0]!.slides[0]!.id}
          onSelectSlide={vi.fn()}
          onAddSlide={vi.fn()}
          onMoveSlide={vi.fn()}
          onDeleteSlide={onDeleteSlide}
        />
      </I18nProvider>
    );

    const deleteButtons = screen.getAllByRole("button", { name: "Delete slide" });
    fireEvent.click(deleteButtons[0]!);
    expect(onDeleteSlide).not.toHaveBeenCalled();
    expect(screen.getByText("Remove this slide from the program?")).toBeInTheDocument();
    const confirmDeleteButtons = screen.getAllByRole("button", { name: "Delete slide" });
    fireEvent.click(confirmDeleteButtons[confirmDeleteButtons.length - 1]!);
    expect(onDeleteSlide).toHaveBeenCalledWith(demos[0]!.slides[0]!.id);
  });

  it("prompts on unsaved changes when closing QuizProgramManagerModal with dirty draft", () => {
    const onClose = vi.fn();
    const enT = ((key: Parameters<typeof getTranslation>[1]) =>
      getTranslation(LanguageCode.En, key)) as Parameters<typeof buildDefaultQuizPrograms>[0];
    const demos = buildDefaultQuizPrograms(enT);

    render(
      <I18nProvider>
        <ToastProvider>
          <QuizProgramManagerModal
            isOpen
            onClose={onClose}
            programs={demos}
            activeProgramId={demos[0]?.id ?? null}
            actions={{
              onSelectProgram: vi.fn(),
              onCreateProgram: vi.fn().mockResolvedValue(demos[0]),
              onSaveProgram: vi.fn().mockResolvedValue(undefined),
              onDuplicateProgram: vi.fn().mockResolvedValue(null),
              onDeleteProgram: vi.fn().mockResolvedValue(undefined),
              onImportProgram: vi.fn().mockResolvedValue(undefined),
              onResetDemos: vi.fn().mockResolvedValue(demos),
            }}
          />
        </ToastProvider>
      </I18nProvider>
    );

    fireEvent.click(screen.getByLabelText("Enable points & scoring"));
    fireEvent.click(screen.getByText("Close", { selector: "button" }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText("Unsaved Changes")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Discard Changes"));
    return waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it("aligns QuizMediaBar mute label with aria-label and resets playback onEnded", async () => {
    localStorage.clear();
    vi.spyOn(quizMediaService, "resolveQuizMediaSrc").mockImplementation(
      async (asset) => ({ src: asset?.url ?? null })
    );
    const onPause = vi.fn();
    render(
      <I18nProvider>
        <QuizMediaBar
          slide={{
            id: "q-audio",
            type: QuizSlideType.Question,
            prompt: "Audio clue",
            media: {
              id: "aud_1",
              kind: QuizMediaKind.Audio,
              source: QuizMediaSource.Local,
              url: "qhmedia://localhost/prog-1/aud_1.mp3",
              mimeType: "audio/mpeg",
              fileName: "clip.mp3",
              byteSize: 1024,
            },
          }}
          playback={{
            track: QuizMediaTrack.Question,
            assetId: "aud_1",
            isPlaying: true,
            positionSec: 0,
            anchorEpochMs: Date.now(),
            playbackRate: 1,
            commandSeq: 1,
          }}
          onPlay={vi.fn()}
          onPause={onPause}
          onSeek={vi.fn()}
          onReplay={vi.fn()}
          onSwitchTrack={vi.fn()}
        />
      </I18nProvider>
    );

    const muteBtn = screen.getByRole("button", { name: "Unmute Preview" });
    expect(muteBtn).toHaveTextContent("Unmute Preview");
    expect(muteBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(muteBtn);
    const unmutedBtn = screen.getByRole("button", { name: "Mute Preview" });
    expect(unmutedBtn).toHaveTextContent("Mute Preview");
    expect(unmutedBtn).toHaveAttribute("aria-pressed", "false");

    const range = screen.getByRole("slider", { name: "Media Preview" });
    expect(range).toBeDisabled();

    await waitFor(() => {
      expect(document.querySelector("audio")).not.toBeNull();
    });
    const audioEl = document.querySelector("audio");
    fireEvent.ended(audioEl!);
    expect(onPause).toHaveBeenCalled();
  });

  it("applies default presentation background and per-slide override via local files in QuizProgramManagerModal and ProjectorView", async () => {
    vi.spyOn(quizMediaService, "resolveQuizMediaSrc").mockImplementation(
      async (asset) => ({ src: asset?.url ?? null })
    );
    vi.spyOn(quizMediaService, "uploadQuizMediaFile").mockResolvedValueOnce({
      id: "bg_default",
      kind: QuizMediaKind.Image,
      source: QuizMediaSource.Local,
      url: "qhmedia://localhost/builtin-quiz-buzzer-demo/bg_default.jpg",
      mimeType: "image/jpeg",
      fileName: "default-stage.jpg",
      byteSize: 2048,
    });

    const enT = ((key: Parameters<typeof getTranslation>[1]) =>
      getTranslation(LanguageCode.En, key)) as Parameters<typeof buildDefaultQuizPrograms>[0];
    const demos = buildDefaultQuizPrograms(enT);

    render(
      <I18nProvider>
        <ToastProvider>
          <QuizProgramManagerModal
            isOpen
            onClose={vi.fn()}
            programs={demos}
            activeProgramId={demos[0]?.id ?? null}
            actions={{
              onSelectProgram: vi.fn(),
              onCreateProgram: vi.fn().mockResolvedValue(demos[0]),
              onSaveProgram: vi.fn().mockResolvedValue(undefined),
              onDuplicateProgram: vi.fn().mockResolvedValue(null),
              onDeleteProgram: vi.fn().mockResolvedValue(undefined),
              onImportProgram: vi.fn().mockResolvedValue(undefined),
              onResetDemos: vi.fn().mockResolvedValue(demos),
            }}
          />
        </ToastProvider>
      </I18nProvider>
    );

    expect(screen.getByText("Default Presentation Background")).toBeInTheDocument();
    expect(screen.queryByText("Attach HTTPS URL")).not.toBeInTheDocument();
    const fileInput = document.querySelector('input[type="file"][accept="image/*"]') as HTMLInputElement;
    expect(fileInput).not.toBeNull();
    const localFile = new File(["img"], "default-stage.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [localFile] } });

    await waitFor(() => {
      expect(screen.getByText("default-stage.jpg")).toBeInTheDocument();
    });

    const slidesTab = screen.getByRole("tab", { name: /Slides/i });
    fireEvent.mouseDown(slidesTab);
    fireEvent.click(slidesTab);
    expect(screen.getByText("Using default presentation background")).toBeInTheDocument();

    // Test ProjectorView renders per-program / per-slide backgroundAsset ahead of global bgImage
    const { container } = render(
      <I18nProvider>
        <ProjectorView
          display={{ bgImage: "https://cdn.example.com/global-bg.jpg", showHeader: false, showFooter: false }}
          snapshot={{
            mode: OperatingMode.Quiz,
            boxes: [],
            isConnected: true,
            isConnecting: false,
            gameState: {
              v: 2,
              quiz: {
                ...baseQuizSync,
                backgroundAsset: {
                  id: "slide_bg_1",
                  kind: QuizMediaKind.Image,
                  source: QuizMediaSource.Local,
                  url: "qhmedia://localhost/prog-1/slide_bg_1.jpg",
                  mimeType: "image/jpeg",
                  fileName: "slide-override.jpg",
                  byteSize: 1024,
                },
              },
            },
          }}
        />
      </I18nProvider>
    );

    await waitFor(() => {
      const rootEl = container.firstChild as HTMLElement;
      expect(rootEl.style.backgroundImage).toContain(
        "qhmedia://localhost/prog-1/slide_bg_1.jpg"
      );
    });
  });

  it("gates Start Quiz in BuzzerRun when connected boxes are unmapped and unlocks after Auto-Assign 1:1", async () => {
    const boxes = [
      {
        id: 1,
        name: "Box #1",
        color: "#ff0000",
        isLocked: false,
        lastEvent: BoxEventStatus.Idle,
        lastEventTime: "",
      },
      {
        id: 2,
        name: "Box #2",
        color: "#0044ff",
        isLocked: false,
        lastEvent: BoxEventStatus.Idle,
        lastEventTime: "",
      },
    ];

    render(
      <TestProviders>
        <QuizAdminControls boxes={boxes} isMasterPaused={false} />
      </TestProviders>
    );

    await waitFor(() => {
      expect(
        screen.getByText(
          "Map teams to button boxes below (or use Auto-Assign 1:1) before starting Buzzer mode."
        )
      ).toBeInTheDocument();
    });

    const startBtn = screen.getByRole("button", { name: "Start Quiz" });
    expect(startBtn).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Auto-Assign 1:1" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Start Quiz" })).not.toBeDisabled();
    });
    expect(
      screen.queryByText(
        "Map teams to button boxes below (or use Auto-Assign 1:1) before starting Buzzer mode."
      )
    ).not.toBeInTheDocument();
  });

  it("removes custom Score Target Team in QuizAdjudicationPanel and hides Auto-advance / Leaderboard in TeamTurnBanner", () => {
    render(
      <TestProviders>
        <TeamTurnBanner
          onOpenLeaderboard={vi.fn()}
          hideAutoAdvance
          hideLeaderboardButton
        />
        <QuizAdjudicationPanel
          state={{
            inputMode: QuizInputMode.Choice,
            scoringMode: QuizScoringMode.Teams,
            pointsEnabled: true,
            sharedScore: 0,
            status: QuizStatus.InputOpen,
            slide: {
              id: "q-c",
              type: QuizSlideType.Question,
              prompt: "Choice Q",
              options: [
                { id: "o1", label: "Opt A", isCorrect: true },
                { id: "o2", label: "Opt B", isCorrect: false },
              ],
            },
            boxes: [],
            buzzedTeamId: null,
            lockedOutIds: [],
            selectedOptionIds: [],
            mappedOptionBoxes: {},
            optionColors: { o1: "#ff0000", o2: "#0044ff" },
            sessionTeams: [
              { id: "t1", name: "Red", color: "#ff0000", score: 100, isLockedOut: false },
              { id: "t2", name: "Blue", color: "#0044ff", score: 50, isLockedOut: false },
            ],
            activeTeamTurnId: "t1",
            isSlideAdjudicated: false,
          }}
          actions={{
            onCorrect: vi.fn(),
            onIncorrect: vi.fn(),
            onReopenInput: vi.fn(),
            onBuzz: vi.fn(),
            onPickOption: vi.fn(),
            onAdjustScore: vi.fn(),
            onOpenTeams: vi.fn(),
          }}
        />
      </TestProviders>
    );

    expect(screen.queryByText("Score Target Team")).not.toBeInTheDocument();
    expect(screen.getByText("Now Playing")).toBeInTheDocument();
    expect(screen.queryByText("Auto-advance turns")).not.toBeInTheDocument();
    expect(screen.queryByText("Stage Leaderboard")).not.toBeInTheDocument();
  });

  it("orders tied podium entries by slot index rather than rank value", () => {
    const { container } = render(
      <I18nProvider>
        <QuizPodiumView
          programTitle="Tie Quiz"
          entries={[
            { id: "t1", name: "Alpha", color: "#ff0000", score: 200, rank: 1 },
            { id: "t2", name: "Beta", color: "#0044ff", score: 200, rank: 1 },
            { id: "t3", name: "Gamma", color: "#00ff22", score: 100, rank: 3 },
          ]}
        />
      </I18nProvider>
    );

    const grid = container.querySelector(".md\\:grid-cols-3");
    expect(grid).not.toBeNull();
    const cards = Array.from(grid!.children);
    expect(cards[0]?.className).toContain("md:order-2");
    expect(cards[1]?.className).toContain("md:order-1");
    expect(cards[2]?.className).toContain("md:order-3");
    expect(screen.getAllByText("#1")).toHaveLength(2);
  });

  it("renders SlideLayoutPicker presets and Default inherit toggle", () => {
    const onChange = vi.fn();
    render(
      <I18nProvider>
        <SlideLayoutPicker
          label="Slide Layout"
          value={undefined}
          onChange={onChange}
          allowInheritDefault
          inheritedLayout={QuizSlideLayout.SplitLeft}
        />
      </I18nProvider>
    );

    const defaultBtn = screen.getByRole("button", { name: "Default" });
    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");

    const topRowBtn = screen.getByRole("button", { name: "Top + 1 Row" });
    expect(topRowBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(topRowBtn);
    expect(onChange).toHaveBeenCalledWith(QuizSlideLayout.TopSingleRow);

    const mediaHeroBtn = screen.getByRole("button", { name: "Media Hero" });
    fireEvent.click(mediaHeroBtn);
    expect(onChange).toHaveBeenCalledWith(QuizSlideLayout.MediaHero);

    fireEvent.click(defaultBtn);
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it("renders QuizOptionGrid & PresenterView across TopSingleRow, SplitLeft, SplitMediaLeft, StackedList, and MediaHero", async () => {
    vi.spyOn(quizMediaService, "resolveQuizMediaSrc").mockImplementation(
      async (asset) => ({ src: asset?.url ?? null })
    );

    const fourOptions = [
      { id: "o1", label: "Red", isCorrect: true },
      { id: "o2", label: "Green", isCorrect: false },
      { id: "o3", label: "Blue", isCorrect: false },
      { id: "o4", label: "Yellow", isCorrect: false },
    ];
    const sampleMedia = {
      id: "img_layout",
      kind: QuizMediaKind.Image,
      source: QuizMediaSource.Local,
      url: "qhmedia://localhost/prog-1/img_layout.jpg",
      mimeType: "image/jpeg",
      fileName: "stage-photo.jpg",
      byteSize: 1024,
    };

    const { container: topRowContainer } = render(
      <I18nProvider>
        <QuizOptionGrid
          options={fourOptions}
          optionsVisible
          status={QuizStatus.InputOpen}
          optionColors={{ o1: "#ff0000", o2: "#00ff00", o3: "#0000ff", o4: "#ffff00" }}
          mappedOptionBoxes={{}}
          selectedOptionIds={[]}
          layout={QuizSlideLayout.TopSingleRow}
        />
      </I18nProvider>
    );
    const topRowGrid = topRowContainer.firstChild as HTMLElement;
    expect(topRowGrid.className).toContain("md:grid-cols-4");
    expect((topRowGrid.firstChild as HTMLElement).className).toContain("flex-col");

    const { container: stackedContainer } = render(
      <I18nProvider>
        <QuizOptionGrid
          options={fourOptions}
          optionsVisible
          status={QuizStatus.InputOpen}
          optionColors={{}}
          mappedOptionBoxes={{}}
          selectedOptionIds={[]}
          layout={QuizSlideLayout.StackedList}
        />
      </I18nProvider>
    );
    expect((stackedContainer.firstChild as HTMLElement).className).toContain("max-w-3xl");

    const { container: presenterContainer, rerender } = render(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            status: QuizStatus.InputOpen,
            slideLayout: QuizSlideLayout.SplitLeft,
            currentSlide: {
              id: "q-split",
              type: QuizSlideType.Question,
              prompt: "Split Question",
              media: sampleMedia,
              options: fourOptions,
            },
          }}
        />
      </I18nProvider>
    );
    expect(
      presenterContainer.querySelector(`[data-slide-layout="${QuizSlideLayout.SplitLeft}"]`)
    ).not.toBeNull();
    expect(await screen.findByAltText("stage-photo.jpg")).toBeInTheDocument();

    rerender(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            status: QuizStatus.InputOpen,
            slideLayout: QuizSlideLayout.SplitMediaLeft,
            currentSlide: {
              id: "q-media-left",
              type: QuizSlideType.Question,
              prompt: "Media Left Question",
              media: sampleMedia,
              options: fourOptions,
            },
          }}
        />
      </I18nProvider>
    );
    expect(
      presenterContainer.querySelector(`[data-slide-layout="${QuizSlideLayout.SplitMediaLeft}"]`)
    ).not.toBeNull();
    expect(await screen.findByAltText("stage-photo.jpg")).toBeInTheDocument();

    rerender(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            status: QuizStatus.InputOpen,
            slideLayout: QuizSlideLayout.MediaHero,
            currentSlide: {
              id: "q-hero",
              type: QuizSlideType.Question,
              prompt: "Hero Question",
              media: sampleMedia,
              options: fourOptions,
            },
          }}
        />
      </I18nProvider>
    );
    expect(
      presenterContainer.querySelector(`[data-slide-layout="${QuizSlideLayout.MediaHero}"]`)
    ).not.toBeNull();
    const heroImg = await screen.findByAltText("stage-photo.jpg");
    expect(heroImg.className).toContain("max-h-[min(48vh,430px)]");

    rerender(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            status: QuizStatus.InfoSlide,
            slideLayout: QuizSlideLayout.StackedList,
            currentSlide: {
              id: "info-stacked",
              type: QuizSlideType.Info,
              title: "Stacked Info",
              body: "Details",
            },
          }}
        />
      </I18nProvider>
    );
    expect(
      presenterContainer.querySelector(`[data-slide-layout="${QuizSlideLayout.StackedList}"]`)
    ).not.toBeNull();
  });

  it("renders SlidePreviewStage in a strict 4:3 frame with a 1280x960 scaled virtual canvas", () => {
    render(
      <I18nProvider>
        <SlidePreviewStage
          slide={{
            id: "q-preview",
            type: QuizSlideType.Question,
            prompt: "Scaled 4:3 Prompt",
            options: [
              { id: "o1", label: "Red", isCorrect: true },
              { id: "o2", label: "Blue", isCorrect: false },
            ],
          }}
          slideIndex={0}
          totalSlides={1}
          inputMode={QuizInputMode.Choice}
          programContext={{
            title: "Preview Deck",
            scoringMode: QuizScoringMode.Teams,
            pointsEnabled: true,
            timerEnabled: true,
            hideOptionsUntilInputOpen: false,
            defaultPoints: 100,
            defaultTimerSeconds: 20,
            defaultLayout: QuizSlideLayout.TopSingleRow,
          }}
        />
      </I18nProvider>
    );

    const frame = screen.getByTestId("quiz-preview-stage");
    expect(frame.className).toContain("aspect-[4/3]");

    const canvas = frame.querySelector('[style*="width: 1280px"]') as HTMLElement | null;
    expect(canvas).not.toBeNull();
    expect(canvas?.style.height).toBe("960px");
    expect(canvas?.style.transform).toContain("scale(");
    expect(
      frame.querySelector(`[data-slide-layout="${QuizSlideLayout.TopSingleRow}"]`)
    ).not.toBeNull();
  });

  it("renders SlideFontPicker 28-font gallery, category filters, search + empty state, and Default inherit toggle", () => {
    expect(QUIZ_FONT_ORDER).toHaveLength(28);
    expect(new Set(QUIZ_FONT_ORDER).size).toBe(28);

    const onChange = vi.fn();
    render(
      <I18nProvider>
        <SlideFontPicker
          label="Slide Font"
          value={undefined}
          onChange={onChange}
          allowInheritDefault
          inheritedFont={QuizFontFamily.EditorialSerif}
        />
      </I18nProvider>
    );

    const defaultBtn = screen.getByRole("button", { name: "Default" });
    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");
    const defaultSpecimen = defaultBtn.querySelector("span[style]");
    expect(defaultSpecimen).not.toBeNull();
    expect((defaultSpecimen as HTMLElement).style.fontFamily).toContain("Lora Variable");

    // Active summary pill renders inherited font name
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Default · Classic Serif")).toBeInTheDocument();

    // Category filter: Display
    const displayFilter = screen.getByRole("button", { name: "Display" });
    fireEvent.click(displayFilter);
    expect(displayFilter).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: "Default" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Game Show" })).toBeInTheDocument();
    const pixelBtn = screen.getByRole("button", { name: "Press Start 2P" });
    expect(pixelBtn.querySelector("span[style]")?.className).toContain("text-xs");
    expect(screen.queryByRole("button", { name: "Caveat" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Game Show" }));
    expect(onChange).toHaveBeenCalledWith(QuizFontFamily.GameShow);

    // Category filter: Handwritten
    fireEvent.click(screen.getByRole("button", { name: "Handwritten" }));
    expect(screen.getByRole("button", { name: "Caveat" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pacifico" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lobster" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tech Mono" })).not.toBeInTheDocument();

    // Category filter: Mono
    fireEvent.click(screen.getByRole("button", { name: "Mono" }));
    expect(screen.getByRole("button", { name: "Fira Code" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tech Mono" }));
    expect(onChange).toHaveBeenCalledWith(QuizFontFamily.TechMono);

    // Return to All and test search filtering + empty state
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getByRole("button", { name: "Default" })).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText("Search fonts...");
    fireEvent.change(searchInput, { target: { value: "pixel" } });
    expect(screen.getByRole("button", { name: "Press Start 2P" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Default" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Caveat" })).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "zzzznonexistent" } });
    expect(screen.getByText("No fonts match your filter.")).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Default" }));
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it("applies QuizFontFamily on PresenterView root without child font-sans overrides and propagates via SlidePreviewStage", () => {
    const { container, rerender } = render(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            status: QuizStatus.InfoSlide,
            slideFont: QuizFontFamily.PartyRounded,
            currentSlide: {
              id: "info-font",
              type: QuizSlideType.Info,
              title: "Rounded Welcome",
              body: "Enjoy the party quiz!",
            },
          }}
        />
      </I18nProvider>
    );

    const fontRoot = container.querySelector(
      `[data-slide-font="${QuizFontFamily.PartyRounded}"]`
    ) as HTMLElement | null;
    expect(fontRoot).not.toBeNull();
    expect(fontRoot?.style.fontFamily).toContain("Comfortaa Variable");
    expect(fontRoot?.querySelector(".font-sans")).toBeNull();

    rerender(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            status: QuizStatus.RevealAnswer,
            slideFont: QuizFontFamily.GameShow,
            optionsVisible: false,
            isLastSlideCorrect: true,
            currentSlide: {
              id: "q-font",
              type: QuizSlideType.Question,
              prompt: "Game Show Question?",
              acceptedAnswer: "Answer A",
              explanation: "Because reasons.",
              points: 100,
              options: [
                { id: "o1", label: "Opt A", isCorrect: true },
                { id: "o2", label: "Opt B", isCorrect: false },
              ],
            },
          }}
        />
      </I18nProvider>
    );

    const qRoot = container.querySelector(
      `[data-slide-font="${QuizFontFamily.GameShow}"]`
    ) as HTMLElement | null;
    expect(qRoot).not.toBeNull();
    expect(qRoot?.style.fontFamily).toContain("Montserrat Variable");
    expect(qRoot?.querySelector(".font-sans")).toBeNull();
    expect(screen.getByText("0:20").className).toContain("font-mono");
    expect(screen.getByText("100 pts").className).toContain("font-mono");

    rerender(
      <I18nProvider>
        <QuizPresenterView
          quizState={{
            ...baseQuizSync,
            status: QuizStatus.Finished,
            slideFont: QuizFontFamily.EditorialSerif,
          }}
        />
      </I18nProvider>
    );
    const podiumRoot = container.querySelector(
      `[data-slide-font="${QuizFontFamily.EditorialSerif}"]`
    ) as HTMLElement | null;
    expect(podiumRoot).not.toBeNull();
    expect(podiumRoot?.style.fontFamily).toContain("Lora Variable");
    expect(podiumRoot?.querySelector(".font-sans")).toBeNull();

    const { rerender: rerenderPreview } = render(
      <I18nProvider>
        <SlidePreviewStage
          slide={{
            id: "q-preview-font",
            type: QuizSlideType.Question,
            prompt: "Inherited Font Prompt",
            options: [
              { id: "o1", label: "Red", isCorrect: true },
              { id: "o2", label: "Blue", isCorrect: false },
            ],
          }}
          slideIndex={0}
          totalSlides={1}
          inputMode={QuizInputMode.Choice}
          programContext={{
            title: "Preview Deck",
            scoringMode: QuizScoringMode.Teams,
            pointsEnabled: true,
            timerEnabled: true,
            hideOptionsUntilInputOpen: false,
            defaultPoints: 100,
            defaultTimerSeconds: 20,
            defaultFont: QuizFontFamily.PubSlab,
          }}
        />
      </I18nProvider>
    );

    const stage = screen.getAllByTestId("quiz-preview-stage")[0]!;
    expect(
      stage.querySelector(`[data-slide-font="${QuizFontFamily.PubSlab}"]`)
    ).not.toBeNull();

    rerenderPreview(
      <I18nProvider>
        <SlidePreviewStage
          slide={{
            id: "q-preview-font",
            type: QuizSlideType.Question,
            prompt: "Override Font Prompt",
            font: QuizFontFamily.TechMono,
            options: [
              { id: "o1", label: "Red", isCorrect: true },
              { id: "o2", label: "Blue", isCorrect: false },
            ],
          }}
          slideIndex={0}
          totalSlides={1}
          inputMode={QuizInputMode.Choice}
          programContext={{
            title: "Preview Deck",
            scoringMode: QuizScoringMode.Teams,
            pointsEnabled: true,
            timerEnabled: true,
            hideOptionsUntilInputOpen: false,
            defaultPoints: 100,
            defaultTimerSeconds: 20,
            defaultFont: QuizFontFamily.PubSlab,
          }}
        />
      </I18nProvider>
    );

    expect(
      stage.querySelector(`[data-slide-font="${QuizFontFamily.TechMono}"]`)
    ).not.toBeNull();
  });
});
