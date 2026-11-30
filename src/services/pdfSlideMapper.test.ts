import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PDF_SLIDE_TITLE_MAX_LENGTH,
  buildPdfSlidePages,
  computeSlideImageBox,
  pdfPageTitle,
} from './pdfSlideMapper';

test('computeSlideImageBox centres a 4:3 page inside a 16:9 slide', () => {
  const box = computeSlideImageBox(1600, 1200, 1280, 720, 'fit');
  assert.deepEqual(box, { x: 160, y: 0, width: 960, height: 720, objectFit: 'contain' });
});

test('computeSlideImageBox fills the whole slide and crops when asked', () => {
  const box = computeSlideImageBox(1600, 1200, 1280, 720, 'fill');
  assert.deepEqual(box, { x: 0, y: 0, width: 1280, height: 720, objectFit: 'cover' });
});

test('computeSlideImageBox falls back to the full slide for degenerate page sizes', () => {
  assert.deepEqual(computeSlideImageBox(0, Number.NaN, 1280, 720, 'fit'), {
    x: 0,
    y: 0,
    width: 1280,
    height: 720,
    objectFit: 'contain',
  });
});

test('pdfPageTitle uses the first text line and falls back to the slide number', () => {
  assert.equal(pdfPageTitle('  Module   1\nWelcome', 3), 'Module 1 Welcome');
  assert.equal(pdfPageTitle(undefined, 3), 'Slide 3');
  assert.equal(pdfPageTitle('   ', 2), 'Slide 2');
});

test('pdfPageTitle truncates very long headings', () => {
  const title = pdfPageTitle('A'.repeat(200), 1);
  assert.equal(title.length, PDF_SLIDE_TITLE_MAX_LENGTH);
  assert.ok(title.endsWith('…'));
});

test('buildPdfSlidePages copies extracted page text into the speaker notes', () => {
  const pages = buildPdfSlidePages(
    [
      {
        pageNumber: 1,
        url: 'blob:one',
        width: 1920,
        height: 1080,
        title: 'INTRODUCTION',
        notes: 'INTRODUCTION\n• Hand tool, any of the implements.',
      },
      { pageNumber: 2, url: 'blob:two', width: 1920, height: 1080, notes: '   ' },
    ],
    { canvasWidth: 960, canvasHeight: 540 }
  );

  assert.equal(pages[0].notes, 'INTRODUCTION\n• Hand tool, any of the implements.');
  assert.equal(pages[1].notes, undefined);
});

test('buildPdfSlidePages creates one picture-only slide per PDF page', () => {
  const pages = buildPdfSlidePages(
    [
      { pageNumber: 1, url: 'blob:one', width: 1920, height: 1080, title: 'Intro' },
      { pageNumber: 2, url: 'blob:two', width: 1920, height: 800 },
    ],
    { canvasWidth: 1280, canvasHeight: 720, fit: 'fit' }
  );

  assert.equal(pages.length, 2);
  assert.equal(pages[0].title, 'Intro');
  assert.equal(pages[1].title, 'Slide 2');
  assert.notEqual(pages[0].id, pages[1].id);

  const [first, second] = pages;
  assert.equal(first.width, 1280);
  assert.equal(first.height, 720);
  assert.equal(first.nodes.length, 1);
  assert.equal(first.nodes[0].type, 'image');
  assert.equal(first.nodes[0].url, 'blob:one');
  assert.equal(first.nodes[0].alt, 'Intro');
  assert.deepEqual(
    { x: first.nodes[0].x, y: first.nodes[0].y, width: first.nodes[0].width, height: first.nodes[0].height },
    { x: 0, y: 0, width: 1280, height: 720 }
  );
  assert.equal(second.nodes[0].height, 533);
  assert.equal(second.nodes[0].y, 94);
  assert.notEqual(first.nodes[0].id, second.nodes[0].id);
});
