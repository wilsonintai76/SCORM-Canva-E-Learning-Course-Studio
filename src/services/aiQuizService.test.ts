import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQuizPrompt,
  asGeneratedQuiz,
  generateAlgorithmicQuiz,
  generateQuizWithAi,
} from './aiService';
import { validateQuizConfig } from '../utils/quizValidator';

test('buildQuizPrompt correctly formats prompt with topic, context, and question types', () => {
  const singlePrompt = buildQuizPrompt({
    topic: 'Phishing Detection',
    slideContext: 'Look out for mismatched sender domains and urgent calls to action.',
    quizType: 'single',
  });
  assert.match(singlePrompt, /Phishing Detection/);
  assert.match(singlePrompt, /mismatched sender domains/);
  assert.match(singlePrompt, /single-choice question/);

  const tfPrompt = buildQuizPrompt({
    topic: 'HIPAA Security',
    quizType: 'true-false',
  });
  assert.match(tfPrompt, /True\/False question/);

  const multiPrompt = buildQuizPrompt({
    topic: 'Fire Safety',
    quizType: 'multiple',
  });
  assert.match(multiPrompt, /multiple-response question/);
});

test('asGeneratedQuiz parses and validates valid quiz JSON', () => {
  const raw = {
    question: 'What is the primary indicator of phishing?',
    quizType: 'single',
    explanation: 'Urgent requests with suspicious domains are key signs.',
    points: 25,
    options: [
      { text: 'Suspicious sender domain', isCorrect: true, feedback: 'Correct!' },
      { text: 'Legitimate domain', isCorrect: false, feedback: 'Incorrect.' },
    ],
  };

  const parsed = asGeneratedQuiz(raw);
  assert.ok(parsed);
  assert.equal(parsed?.question, raw.question);
  assert.equal(parsed?.quizType, 'single');
  assert.equal(parsed?.options.length, 2);
  assert.equal(parsed?.options[0].isCorrect, true);
});

test('asGeneratedQuiz extracts nested quiz responses and enforces at least one correct option', () => {
  const nested = {
    quiz: {
      question: 'Which passwords are secure?',
      quizType: 'multiple',
      options: [
        { text: 'Long passphrase with numbers', isCorrect: false, feedback: 'Should be correct' },
        { text: 'password123', isCorrect: false, feedback: 'Too weak' },
      ],
    },
  };

  const parsed = asGeneratedQuiz(nested);
  assert.ok(parsed);
  assert.equal(parsed?.question, 'Which passwords are secure?');
  // First option marked true because no options were true
  assert.equal(parsed?.options[0].isCorrect, true);
});

test('asGeneratedQuiz rejects invalid payloads', () => {
  assert.equal(asGeneratedQuiz(null), null);
  assert.equal(asGeneratedQuiz({}), null);
  assert.equal(asGeneratedQuiz({ question: '' }), null);
  assert.equal(asGeneratedQuiz({ question: 'Hello', options: [] }), null);
  assert.equal(asGeneratedQuiz({ question: 'Hello', options: [{ text: 'One' }] }), null);
});

test('generateAlgorithmicQuiz generates SCORM-valid quiz for each question type', () => {
  const single = generateAlgorithmicQuiz({ topic: 'Data Privacy', quizType: 'single' });
  const singleVal = validateQuizConfig(single as any);
  assert.ok(singleVal.isValid, `Single choice validation failed: ${JSON.stringify(singleVal.errors)}`);
  assert.equal(single.quizType, 'single');

  const multi = generateAlgorithmicQuiz({ topic: 'Data Privacy', quizType: 'multiple' });
  const multiVal = validateQuizConfig(multi as any);
  assert.ok(multiVal.isValid, `Multiple choice validation failed: ${JSON.stringify(multiVal.errors)}`);
  assert.equal(multi.quizType, 'multiple');

  const tf = generateAlgorithmicQuiz({ topic: 'Data Privacy', quizType: 'true-false' });
  const tfVal = validateQuizConfig(tf as any);
  assert.ok(tfVal.isValid, `True/False validation failed: ${JSON.stringify(tfVal.errors)}`);
  assert.equal(tf.quizType, 'true-false');
});

test('generateQuizWithAi returns fallback quiz when unconfigured or offline', async () => {
  const result = await generateQuizWithAi(
    { topic: 'Workplace Ergonomics', quizType: 'single' },
    { provider: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com', model: 'gemini-2.5-flash' }
  );

  assert.ok(result.usedFallback);
  assert.ok(result.quiz);
  assert.ok(result.quiz.question);
  assert.equal(result.providerLabel, 'Offline template');

  const val = validateQuizConfig(result.quiz as any);
  assert.ok(val.isValid, `Generated quiz must be SCORM valid: ${JSON.stringify(val.errors)}`);
});
