import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLessonStatus } from './completion';

const base = {
  criteria: 'all_pages_and_quiz' as const,
  percentageScore: 0,
  passingScore: 80,
  visitedAllPages: false,
  hasQuizzes: true,
  isFinished: false,
};

test('a learner still working through the course is incomplete', () => {
  assert.equal(resolveLessonStatus(base), 'incomplete');
});

test('passing the quiz on the last page reports passed', () => {
  assert.equal(
    resolveLessonStatus({ ...base, visitedAllPages: true, isFinished: true, percentageScore: 90 }),
    'passed'
  );
});

test('an all-pages course with quizzes reports failed when the score misses the pass mark', () => {
  assert.equal(
    resolveLessonStatus({ ...base, visitedAllPages: true, isFinished: true, percentageScore: 40 }),
    'failed'
  );
});

test('quiz_passed ignores page visits but needs a passing score to complete', () => {
  assert.equal(
    resolveLessonStatus({
      ...base,
      criteria: 'quiz_passed',
      visitedAllPages: false,
      isFinished: true,
      percentageScore: 95,
    }),
    'passed'
  );
  assert.equal(
    resolveLessonStatus({
      ...base,
      criteria: 'quiz_passed',
      visitedAllPages: true,
      isFinished: true,
      percentageScore: 20,
    }),
    'failed'
  );
});

test('all_pages completes as soon as every page is seen, even with a low score', () => {
  assert.equal(
    resolveLessonStatus({
      ...base,
      criteria: 'all_pages',
      visitedAllPages: true,
      isFinished: true,
      percentageScore: 10,
    }),
    'failed'
  );
  assert.equal(
    resolveLessonStatus({
      ...base,
      criteria: 'all_pages',
      visitedAllPages: true,
      isFinished: false,
      percentageScore: 10,
    }),
    'failed'
  );
});

test('courses without quizzes report completed instead of passed', () => {
  assert.equal(
    resolveLessonStatus({
      ...base,
      hasQuizzes: false,
      visitedAllPages: true,
      isFinished: true,
    }),
    'completed'
  );
  assert.equal(resolveLessonStatus({ ...base, hasQuizzes: false, visitedAllPages: false }), 'incomplete');
});

test('failing mid-course does not fail the attempt early', () => {
  assert.equal(resolveLessonStatus({ ...base, isFinished: false, percentageScore: 0 }), 'incomplete');
  assert.equal(
    resolveLessonStatus({ ...base, criteria: 'all_pages', visitedAllPages: false, isFinished: false }),
    'incomplete'
  );
});

test('missing or malformed configuration falls back to safe defaults', () => {
  assert.equal(
    resolveLessonStatus({
      ...base,
      criteria: undefined,
      passingScore: Number.NaN,
      percentageScore: Number.NaN,
      visitedAllPages: true,
      isFinished: true,
    }),
    'failed'
  );
});
