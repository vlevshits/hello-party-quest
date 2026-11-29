import type { TranslateFn } from "@/hooks/useI18n";
import type { QuizProgram } from "@/modes/types";
import { QuizInputMode, QuizScoringMode, QuizSlideType } from "@/types/enums";

export const BUILTIN_QUIZ_BUZZER_DEMO_ID = "builtin-quiz-buzzer-demo";
export const BUILTIN_QUIZ_CHOICE_DEMO_ID = "builtin-quiz-choice-demo";

export function buildDefaultQuizPrograms(t: TranslateFn): QuizProgram[] {
  const now = 1700000000000;

  return [
    {
      id: BUILTIN_QUIZ_BUZZER_DEMO_ID,
      title: t("quizDemoBuzzerTitle"),
      description: t("quizDemoBuzzerDesc"),
      inputMode: QuizInputMode.BuzzerRun,
      scoringMode: QuizScoringMode.Teams,
      pointsEnabled: true,
      timerEnabled: true,
      defaultPoints: 100,
      defaultPenalty: 0,
      defaultTimerSeconds: 20,
      hideOptionsUntilInputOpen: false,
      autoRevealOnCorrect: true,
      autoOpenInput: false,
      isBuiltIn: true,
      createdAt: now,
      updatedAt: now,
      slides: [
        {
          id: "buzzer-slide-info-1",
          type: QuizSlideType.Info,
          title: t("quizDemoBuzzerWelcomeTitle"),
          body: t("quizDemoBuzzerWelcomeBody"),
        },
        {
          id: "buzzer-slide-q-1",
          type: QuizSlideType.Question,
          prompt: t("quizDemoBuzzerQ1Prompt"),
          acceptedAnswer: t("quizDemoBuzzerQ1Answer"),
          explanation: t("quizDemoBuzzerQ1Explanation"),
          points: 100,
          timerSeconds: 15,
        },
        {
          id: "buzzer-slide-q-2",
          type: QuizSlideType.Question,
          prompt: t("quizDemoBuzzerQ2Prompt"),
          acceptedAnswer: t("quizDemoBuzzerQ2Answer"),
          explanation: t("quizDemoBuzzerQ2Explanation"),
          points: 150,
          timerSeconds: 20,
        },
        {
          id: "buzzer-slide-q-3",
          type: QuizSlideType.Question,
          prompt: t("quizDemoBuzzerQ3Prompt"),
          acceptedAnswer: t("quizDemoBuzzerQ3Answer"),
          explanation: t("quizDemoBuzzerQ3Explanation"),
          points: 200,
          timerSeconds: 20,
        },
      ],
    },
    {
      id: BUILTIN_QUIZ_CHOICE_DEMO_ID,
      title: t("quizDemoChoiceTitle"),
      description: t("quizDemoChoiceDesc"),
      inputMode: QuizInputMode.Choice,
      scoringMode: QuizScoringMode.Teams,
      pointsEnabled: true,
      timerEnabled: true,
      defaultPoints: 100,
      defaultPenalty: 0,
      defaultTimerSeconds: 25,
      hideOptionsUntilInputOpen: false,
      autoRevealOnCorrect: false,
      autoOpenInput: false,
      isBuiltIn: true,
      createdAt: now + 1,
      updatedAt: now + 1,
      slides: [
        {
          id: "choice-slide-info-1",
          type: QuizSlideType.Info,
          title: t("quizDemoChoiceWelcomeTitle"),
          body: t("quizDemoChoiceWelcomeBody"),
        },
        {
          id: "choice-slide-q-1",
          type: QuizSlideType.Question,
          prompt: t("quizDemoChoiceQ1Prompt"),
          explanation: t("quizDemoChoiceQ1Explanation"),
          points: 100,
          timerSeconds: 20,
          options: [
            { id: "c1-a", label: t("quizDemoChoiceQ1Opt1"), isCorrect: false },
            { id: "c1-b", label: t("quizDemoChoiceQ1Opt2"), isCorrect: true },
            { id: "c1-c", label: t("quizDemoChoiceQ1Opt3"), isCorrect: false },
            { id: "c1-d", label: t("quizDemoChoiceQ1Opt4"), isCorrect: false },
          ],
        },
        {
          id: "choice-slide-q-2",
          type: QuizSlideType.Question,
          prompt: t("quizDemoChoiceQ2Prompt"),
          explanation: t("quizDemoChoiceQ2Explanation"),
          points: 150,
          timerSeconds: 25,
          allowSingleCorrectWin: false,
          options: [
            { id: "c2-a", label: t("quizDemoChoiceQ2Opt1"), isCorrect: true },
            { id: "c2-b", label: t("quizDemoChoiceQ2Opt2"), isCorrect: false },
            { id: "c2-c", label: t("quizDemoChoiceQ2Opt3"), isCorrect: true },
            { id: "c2-d", label: t("quizDemoChoiceQ2Opt4"), isCorrect: false },
          ],
        },
        {
          id: "choice-slide-q-3",
          type: QuizSlideType.Question,
          prompt: t("quizDemoChoiceQ3Prompt"),
          explanation: t("quizDemoChoiceQ3Explanation"),
          points: 100,
          timerSeconds: 20,
          allowSingleCorrectWin: true,
          options: [
            { id: "c3-a", label: t("quizDemoChoiceQ3Opt1"), isCorrect: true },
            { id: "c3-b", label: t("quizDemoChoiceQ3Opt2"), isCorrect: false },
            { id: "c3-c", label: t("quizDemoChoiceQ3Opt3"), isCorrect: true },
            { id: "c3-d", label: t("quizDemoChoiceQ3Opt4"), isCorrect: false },
          ],
        },
      ],
    },
  ];
}
