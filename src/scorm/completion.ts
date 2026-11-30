export type ScormLessonStatus = 'incomplete' | 'completed' | 'passed' | 'failed';

export type CompletionCriteria = 'all_pages' | 'quiz_passed' | 'all_pages_and_quiz';

export interface CompletionInput {
  criteria?: CompletionCriteria | string;
  /** 0–100, as reported in cmi.core.score.raw. */
  percentageScore: number;
  passingScore: number;
  /** True once every page of the course has been shown to the learner. */
  visitedAllPages: boolean;
  /** False for courses without any quiz node, where pass/fail does not apply. */
  hasQuizzes: boolean;
  /** True when the learner reached the end of the course. */
  isFinished: boolean;
}

/**
 * SCORM 1.2 has a single `cmi.core.lesson_status` field, so completion and pass/fail have to be
 * folded into one value: Moodle reads `completed`/`passed`/`failed` as a finished attempt.
 *
 * Kept dependency-free so the packaged player can embed the same implementation via `toString()`.
 */
export function resolveLessonStatus(input: CompletionInput): ScormLessonStatus {
  const criteria = input.criteria || 'all_pages_and_quiz';
  const passingScore = Number.isFinite(input.passingScore) ? input.passingScore : 80;
  const pct = Number.isFinite(input.percentageScore) ? input.percentageScore : 0;
  const passed = pct >= passingScore;
  const quizSatisfied = !input.hasQuizzes || passed;
  const finished = Boolean(input.isFinished);

  let completionSatisfied = false;
  if (criteria === 'all_pages') {
    completionSatisfied = Boolean(input.visitedAllPages);
  } else if (criteria === 'quiz_passed') {
    completionSatisfied = quizSatisfied && finished;
  } else {
    completionSatisfied = Boolean(input.visitedAllPages) && quizSatisfied;
  }

  if (!completionSatisfied) {
    // A course with a pass mark that the learner finished but failed is a failed attempt;
    // anything else means the learner is still in progress.
    if (finished && input.hasQuizzes && !passed) return 'failed';
    return 'incomplete';
  }

  if (input.hasQuizzes) return passed ? 'passed' : 'failed';
  return 'completed';
}
