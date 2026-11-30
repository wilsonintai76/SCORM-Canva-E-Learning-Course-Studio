import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_QUIZ_INCORRECT_FEEDBACK,
  DEFAULT_QUIZ_POINTS,
  buildQuizNodeFromDraft,
  buildQuizValidationInput,
  emptyQuizSlideDraft,
  normalizeQuizOptions,
  trueFalseOptions,
  QuizSlideDraft,
} from './quizSlideBuilder';
import { validateQuizConfig } from '../utils/quizValidator';

function draft(overrides: Partial<QuizSlideDraft> = {}): QuizSlideDraft {
  return {
    ...emptyQuizSlideDraft(3),
    question: 'Which gauge measures thread pitch?',
    options: [
      { text: 'Screw thread pitch gauge', isCorrect: true },
      { text: 'Surface plate', isCorrect: false },
      { text: 'Dial test indicator', isCorrect: false },
    ],
    ...overrides,
  };
}

test('normalizeQuizOptions trims text, drops blanks and keeps one answer for single choice', () => {
  const options = normalizeQuizOptions(
    draft({
      options: [
        { text: '  Vernier caliper  ', isCorrect: true },
        { text: '   ', isCorrect: false },
        { text: 'Micrometer', isCorrect: true },
      ],
    })
  );

  assert.equal(options.length, 2);
  assert.equal(options[0].text, 'Vernier caliper');
  assert.equal(options[0].isCorrect, true);
  assert.equal(options[1].isCorrect, false);
});

test('normalizeQuizOptions keeps every marked answer for multiple-select questions', () => {
  const options = normalizeQuizOptions(
    draft({
      quizType: 'multiple',
      options: [
        { text: 'Steel rule', isCorrect: true },
        { text: 'Calipers', isCorrect: true },
        { text: 'Hammer', isCorrect: false },
      ],
    })
  );

  assert.deepEqual(
    options.map((option) => option.isCorrect),
    [true, true, false]
  );
});

test('normalizeQuizOptions forces a two-choice pair for true/false questions', () => {
  const options = normalizeQuizOptions(
    draft({ quizType: 'true-false', options: trueFalseOptions(false) })
  );

  assert.deepEqual(
    options.map((option) => [option.text, option.isCorrect]),
    [
      ['True', false],
      ['False', true],
    ]
  );
});

test('buildQuizNodeFromDraft centres the node and fills SCORM feedback defaults', () => {
  const node = buildQuizNodeFromDraft(draft({ correctFeedback: '', incorrectFeedback: '' }), {
    canvasWidth: 960,
    canvasHeight: 540,
  });

  assert.equal(node.type, 'quiz');
  assert.equal(node.width, 880);
  assert.equal(node.height, 460);
  assert.equal(node.x, 40);
  assert.equal(node.y, 40);
  assert.equal(node.points, DEFAULT_QUIZ_POINTS);
  assert.equal(node.showFeedbackImmediately, true);
  assert.equal(node.quizLogic?.onPass, 'next_slide');
  assert.equal(node.quizLogic?.incorrectFeedback, DEFAULT_QUIZ_INCORRECT_FEEDBACK);
  assert.equal(node.options.length, 3);
});

test('buildQuizNodeFromDraft shrinks to fit narrow slides and rejects bad point values', () => {
  const node = buildQuizNodeFromDraft(draft({ points: 0 }), {
    canvasWidth: 320,
    canvasHeight: 240,
    themeColor: '#0ea5e9',
  });

  assert.equal(node.width, 280);
  assert.equal(node.height, 220);
  assert.equal(node.x, 20);
  assert.equal(node.y, 10);
  assert.equal(node.points, DEFAULT_QUIZ_POINTS);
  assert.equal(node.themeColor, '#0ea5e9');
});

test('an empty draft fails the shared quiz validator until the question and answers are filled in', () => {
  assert.equal(validateQuizConfig(buildQuizValidationInput(emptyQuizSlideDraft())).isValid, false);
  assert.equal(validateQuizConfig(buildQuizValidationInput(draft())).isValid, true);
});
