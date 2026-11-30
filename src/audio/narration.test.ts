import test from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from '../types/schema';
import {
  DEFAULT_NARRATION_VOICE,
  narrationScriptFor,
  parseVoiceName,
  planNarration,
  resolveNarrationVoice,
  splitNarrationText,
  voiceLabel,
} from './narration';

function makePage(id: string, title: string, notes?: string, narrationVoice?: string): Page {
  return {
    id,
    title,
    width: 960,
    height: 540,
    background: { type: 'color', value: '#000000' },
    nodes: [],
    notes,
    narrationVoice,
  };
}

test('parseVoiceName splits locale, name and multilingual flag', () => {
  assert.deepEqual(parseVoiceName('ms-MY-OsmanNeural'), {
    locale: 'ms-MY',
    name: 'Osman',
    multilingual: false,
  });
  assert.deepEqual(parseVoiceName('en-US-AndrewMultilingualNeural'), {
    locale: 'en-US',
    name: 'Andrew',
    multilingual: true,
  });
});

test('voiceLabel shows the language and gender in a human form', () => {
  assert.equal(voiceLabel('ms-MY-OsmanNeural', 'Male'), 'Osman — Malay, male');
  assert.equal(voiceLabel('zh-CN-XiaoxiaoNeural', 'Female'), 'Xiaoxiao — Chinese (Mandarin), female');
  assert.match(voiceLabel('en-US-AndrewMultilingualNeural', 'Male'), /multilingual/);
});

test('narrationScriptFor uses speaker notes and collapses whitespace', () => {
  assert.equal(narrationScriptFor(makePage('p1', 'Intro', '  Hello\n\nthere.  ')), 'Hello there.');
  assert.equal(narrationScriptFor(makePage('p2', 'Intro')), '');
});

test('resolveNarrationVoice prefers the slide, then the course default', () => {
  assert.equal(resolveNarrationVoice(makePage('p1', 'A', '', 'en-US-AriaNeural'), 'ms-MY-OsmanNeural'), 'en-US-AriaNeural');
  assert.equal(resolveNarrationVoice(makePage('p2', 'A'), 'ms-MY-OsmanNeural'), 'ms-MY-OsmanNeural');
  assert.equal(resolveNarrationVoice(makePage('p3', 'A')), DEFAULT_NARRATION_VOICE);
});

test('splitNarrationText keeps short scripts in one request', () => {
  assert.deepEqual(splitNarrationText('One sentence. Two sentences.'), ['One sentence. Two sentences.']);
  assert.deepEqual(splitNarrationText('   '), []);
});

test('splitNarrationText never exceeds the chunk limit and keeps every sentence', () => {
  const sentences = Array.from({ length: 12 }, (_, i) => `Sentence number ${i + 1} is here.`);
  const chunks = splitNarrationText(sentences.join(' '), 90);

  assert.ok(chunks.length > 1);
  for (const chunk of chunks) assert.ok(chunk.length <= 90, `chunk too long: ${chunk.length}`);
  assert.equal(chunks.join(' '), sentences.join(' '));
});

test('splitNarrationText hard-splits a single overlong sentence', () => {
  const long = Array.from({ length: 40 }, () => 'word').join(' ');
  const chunks = splitNarrationText(long, 50);

  assert.ok(chunks.length > 1);
  for (const chunk of chunks) assert.ok(chunk.length <= 50);
  assert.deepEqual(chunks.join(' ').split(' '), long.split(' '));
});

test('planNarration skips slides without notes and reports why', () => {
  const pages = [
    makePage('p1', 'Welcome', 'This is the welcome slide.'),
    makePage('p2', 'Diagram'),
    makePage('p3', 'Wrap up', 'Thanks for watching.', 'ms-MY-OsmanNeural'),
  ];

  const { plan, skipped } = planNarration(pages, 'en-US-AriaNeural');

  assert.equal(plan.length, 2);
  assert.deepEqual(plan.map((entry) => entry.pageIndex), [0, 2]);
  assert.equal(plan[0].voice, 'en-US-AriaNeural');
  assert.equal(plan[1].voice, 'ms-MY-OsmanNeural');
  assert.deepEqual(skipped, [{ pageIndex: 1, title: 'Diagram', reason: 'No speaker notes' }]);
});
