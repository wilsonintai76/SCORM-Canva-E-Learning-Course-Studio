import test from 'node:test';
import assert from 'node:assert/strict';
import { assemblePdfText, assemblePdfTextLines, mergeWrappedLines } from './pdfTextLayout';
import type { PdfTextFragment } from './pdfTextLayout';

function fragment(text: string, x: number, y: number, width: number, height = 20): PdfTextFragment {
  return { text, x, y, width, height };
}

test('fragments separated by a real gap become words with a single space', () => {
  const lines = assemblePdfTextLines([
    fragment('A', 79, 287, 13),
    fragment('hand tool', 99, 287, 60),
    fragment('is any tool', 165, 287, 70),
  ]);

  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, 'A hand tool is any tool');
});

test('touching fragments and leading punctuation stay glued together', () => {
  const lines = assemblePdfTextLines([
    fragment('Hand tool', 79, 342, 94),
    fragment(', any of the implements', 173, 342, 150),
  ]);

  assert.equal(lines[0].text, 'Hand tool, any of the implements');
});

test('lines are ordered top of page first and keep their bullet glyphs', () => {
  const text = assemblePdfText([
    fragment('Categories of hand tools', 79, 265, 200),
    fragment('INTRODUCTION', 73, 422, 311, 44),
    fragment('•', 61, 342, 7),
    fragment('Hand tool', 79, 342, 94),
    fragment('•', 61, 287, 7),
    fragment('A', 79, 287, 13),
    fragment('hand tool', 99, 287, 60),
  ]);

  assert.deepEqual(text.split('\n'), [
    'INTRODUCTION',
    '• Hand tool',
    '• A hand tool',
    'Categories of hand tools',
  ]);
});

test('fragments on nearly the same baseline stay on one line', () => {
  const lines = assemblePdfTextLines([
    fragment('Steel', 60, 300, 40),
    fragment('rule', 106, 299, 26),
  ]);

  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, 'Steel rule');
});

test('blank fragments are dropped and empty pages yield no notes', () => {
  assert.deepEqual(assemblePdfTextLines([]), []);
  assert.deepEqual(assemblePdfTextLines([fragment('   ', 0, 0, 10)]), []);
  assert.equal(assemblePdfText([fragment('  ', 0, 0, 10)]), '');
});

test('mergeWrappedLines re-joins PDF line wrapping but keeps headings and bullets apart', () => {
  const merged = mergeWrappedLines([
    { text: 'INTRODUCTION', y: 422, height: 44 },
    { text: '• Hand tool, any of the implements used in manual', y: 342, height: 20 },
    { text: 'operations, such as chopping, chiseling, sawing.', y: 318, height: 20 },
    { text: '• A hand tool is powered by hand rather than a motor.', y: 287, height: 20 },
    { text: 'Categories of hand tools include wrenches, striking tools,', y: 265, height: 20 },
    { text: 'struck or hammered tools, screwdrivers.', y: 241, height: 20 },
  ]);

  assert.deepEqual(
    merged.map((line) => line.text),
    [
      'INTRODUCTION',
      '• Hand tool, any of the implements used in manual operations, such as chopping, chiseling, sawing.',
      '• A hand tool is powered by hand rather than a motor.',
      'Categories of hand tools include wrenches, striking tools, struck or hammered tools, screwdrivers.',
    ]
  );
});
