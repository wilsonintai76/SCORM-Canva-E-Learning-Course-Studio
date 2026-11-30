import { QuizNode, QuizOption } from '../types/schema';
import { QuizInputConfig } from '../utils/quizValidator';

export type QuizSlideType = 'single' | 'multiple' | 'true-false';

export interface QuizSlideOptionDraft {
  id?: string;
  text: string;
  isCorrect: boolean;
}

export interface QuizSlideDraft {
  question: string;
  quizType: QuizSlideType;
  options: QuizSlideOptionDraft[];
  points: number;
  correctFeedback: string;
  incorrectFeedback: string;
  explanation: string;
}

export interface QuizSlideLayout {
  canvasWidth: number;
  canvasHeight: number;
  themeColor?: string;
  margin?: number;
  maxWidth?: number;
  maxHeight?: number;
  id?: string;
}

export const DEFAULT_QUIZ_CORRECT_FEEDBACK = 'Correct — well done.';
export const DEFAULT_QUIZ_INCORRECT_FEEDBACK = 'Not quite. Review this topic and try again.';
export const DEFAULT_QUIZ_POINTS = 10;
export const MAX_QUIZ_OPTIONS = 6;

const DEFAULT_MARGIN = 40;
const MAX_QUIZ_WIDTH = 880;
const MAX_QUIZ_HEIGHT = 480;

let idSequence = 0;

function nextId(prefix: string): string {
  idSequence += 1;
  return `${prefix}_${idSequence.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function emptyQuizSlideDraft(optionCount = 3): QuizSlideDraft {
  return {
    question: '',
    quizType: 'single',
    options: Array.from({ length: Math.max(2, optionCount) }, () => ({
      text: '',
      isCorrect: false,
    })),
    points: DEFAULT_QUIZ_POINTS,
    correctFeedback: DEFAULT_QUIZ_CORRECT_FEEDBACK,
    incorrectFeedback: DEFAULT_QUIZ_INCORRECT_FEEDBACK,
    explanation: '',
  };
}

/** The fixed pair shown when the question is a true/false check. */
export function trueFalseOptions(isTrueCorrect = true): QuizSlideOptionDraft[] {
  return [
    { text: 'True', isCorrect: isTrueCorrect },
    { text: 'False', isCorrect: !isTrueCorrect },
  ];
}

/**
 * Trims the draft into storable options: blanks are dropped, single/true-false questions keep
 * exactly one correct answer, and true/false always ends up with two choices.
 */
export function normalizeQuizOptions(draft: QuizSlideDraft): QuizOption[] {
  const filled = draft.options
    .map((option) => ({ ...option, text: (option.text || '').trim() }))
    .filter((option) => option.text.length > 0)
    .map((option) => ({
      id: option.id || nextId('opt'),
      text: option.text,
      isCorrect: option.isCorrect === true,
    }));

  if (draft.quizType === 'true-false') {
    const correctIndex = filled.findIndex((option) => option.isCorrect);
    const source = filled.length >= 2 ? filled.slice(0, 2) : trueFalseOptions();
    return source.map((option, index) => ({
      id: option.id || nextId('opt'),
      text: option.text,
      isCorrect: index === (correctIndex >= 0 ? correctIndex : 0),
    }));
  }

  if (draft.quizType === 'single') {
    const firstCorrect = filled.findIndex((option) => option.isCorrect);
    return filled.map((option, index) => ({ ...option, isCorrect: index === firstCorrect }));
  }

  return filled;
}

export function buildQuizNodeFromDraft(draft: QuizSlideDraft, layout: QuizSlideLayout): QuizNode {
  const margin = layout.margin ?? DEFAULT_MARGIN;
  const canvasWidth = Number.isFinite(layout.canvasWidth) && layout.canvasWidth > 0 ? layout.canvasWidth : 960;
  const canvasHeight = Number.isFinite(layout.canvasHeight) && layout.canvasHeight > 0 ? layout.canvasHeight : 540;
  const width = Math.min(layout.maxWidth ?? MAX_QUIZ_WIDTH, Math.max(280, canvasWidth - margin * 2));
  const height = Math.min(layout.maxHeight ?? MAX_QUIZ_HEIGHT, Math.max(220, canvasHeight - margin * 2));
  const points = Number(draft.points);

  return {
    id: layout.id || nextId('quiz'),
    type: 'quiz',
    x: Math.round((canvasWidth - width) / 2),
    y: Math.round((canvasHeight - height) / 2),
    width,
    height,
    zIndex: 1,
    quizType: draft.quizType,
    question: (draft.question || '').trim(),
    options: normalizeQuizOptions(draft),
    points: Number.isFinite(points) && points > 0 ? points : DEFAULT_QUIZ_POINTS,
    showFeedbackImmediately: true,
    themeColor: layout.themeColor || '#2563eb',
    explanation: (draft.explanation || '').trim() || undefined,
    quizLogic: {
      onPass: 'next_slide',
      onFail: 'retry',
      correctFeedback: (draft.correctFeedback || '').trim() || DEFAULT_QUIZ_CORRECT_FEEDBACK,
      incorrectFeedback: (draft.incorrectFeedback || '').trim() || DEFAULT_QUIZ_INCORRECT_FEEDBACK,
    },
  };
}

/** Draft as seen by the shared quiz validator, so the modal and the LMS agree on validity. */
export function buildQuizValidationInput(draft: QuizSlideDraft): QuizInputConfig {
  return {
    question: draft.question,
    quizType: draft.quizType,
    options: normalizeQuizOptions(draft),
    points: draft.points,
    quizLogic: {
      onPass: 'next_slide',
      onFail: 'retry',
      correctFeedback: draft.correctFeedback,
      incorrectFeedback: draft.incorrectFeedback,
    },
  };
}
