import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectRelativeMediaPaths,
  extractManifestFromPlayerHtml,
  mimeForMediaPath,
  normalizeImportedCourse,
  rewriteCourseMediaPaths,
} from './scormImport';
import type { CourseManifest } from '../types/schema';

const course = {
  id: 'course_1',
  title: 'Workshop Safety',
  description: '',
  version: '1.0.0',
  author: 'Tester',
  passingScore: 80,
  estimatedMinutes: 10,
  completionCriteria: 'all_pages_and_quiz',
  canvasWidth: 960,
  canvasHeight: 540,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  pages: [
    {
      id: 'p1',
      title: 'Intro',
      width: 960,
      height: 540,
      background: { type: 'color', value: '#ffffff' },
      nodes: [
        { id: 'n1', type: 'image', x: 0, y: 0, width: 100, height: 100, zIndex: 1, url: 'media/abc.png' },
        { id: 'n2', type: 'text', x: 0, y: 0, width: 100, height: 50, zIndex: 2, content: 'Hello' },
      ],
      audioNarration: { audioUrl: 'media/abc.mp3', duration: 4 },
    },
    {
      id: 'p2',
      title: 'Remote',
      width: 960,
      height: 540,
      background: { type: 'color', value: '#ffffff' },
      nodes: [
        {
          id: 'n3',
          type: 'image',
          x: 0,
          y: 0,
          width: 10,
          height: 10,
          zIndex: 1,
          url: 'https://example.com/x.png',
        },
      ],
    },
  ],
} as unknown as CourseManifest;

test('extractManifestFromPlayerHtml reads the embedded course JSON', () => {
  const html = [
    '<html><body>',
    '<script id="course-manifest" type="application/json">',
    JSON.stringify({ title: 'Embedded', pages: [{ id: 'p', title: 'S', nodes: [] }] }),
    '</script>',
    '</body></html>',
  ].join('\n');

  const parsed = extractManifestFromPlayerHtml(html) as { title?: string };
  assert.equal(parsed?.title, 'Embedded');
  assert.equal(extractManifestFromPlayerHtml('<html></html>'), null);
  assert.equal(extractManifestFromPlayerHtml('<script id="course-manifest">{not json</script>'), null);
});

test('collectRelativeMediaPaths finds packaged assets and skips remote or inline URLs', () => {
  assert.deepEqual(collectRelativeMediaPaths(course).sort(), ['media/abc.mp3', 'media/abc.png']);
});

test('rewriteCourseMediaPaths swaps packaged paths for stored references', () => {
  const map: Record<string, string> = {
    'media/abc.png': 'media://1111.png',
    'media/abc.mp3': 'media://2222.mp3',
  };
  const rewritten = rewriteCourseMediaPaths(course, (path) => map[path]);

  const first = rewritten.pages[0];
  assert.equal((first.nodes[0] as { url: string }).url, 'media://1111.png');
  assert.equal(first.audioNarration?.audioUrl, 'media://2222.mp3');
  assert.equal(
    (rewritten.pages[1].nodes[0] as { url: string }).url,
    'https://example.com/x.png',
    'remote URLs must be left alone'
  );
  assert.equal((first.nodes[1] as { content: string }).content, 'Hello', 'text nodes untouched');
});

test('normalizeImportedCourse keeps renderable slides and fills defaults', () => {
  const result = normalizeImportedCourse({
    title: '  ',
    pages: [
      { title: 'Welcome', nodes: [{ id: 'a', type: 'text', content: 'hi' }] },
      { nodes: [] },
      'garbage',
    ],
    completionCriteria: 'nonsense',
  });

  assert.ok(result.ok);
  if (!result.ok) return;
  assert.equal(result.course.title, '  ', 'title is taken verbatim, not invented');
  assert.equal(result.course.pages.length, 2);
  assert.equal(result.course.pages[0].width, 960);
  assert.equal(result.course.pages[1].title, 'Slide 2');
  assert.equal(result.course.completionCriteria, 'all_pages_and_quiz');
  assert.deepEqual(result.mediaPaths, []);
});

test('normalizeImportedCourse rejects files that are not courses', () => {
  assert.equal(normalizeImportedCourse(null).ok, false);
  assert.equal(normalizeImportedCourse({}).ok, false);
  assert.equal(normalizeImportedCourse({ pages: [] }).ok, false);

  const junk = normalizeImportedCourse({ pages: ['x', 1, null] });
  assert.equal(junk.ok, false);
  if (!junk.ok) assert.match(junk.error, /unreadable/);
});

test('mimeForMediaPath maps packaged extensions', () => {
  assert.equal(mimeForMediaPath('media/a.png'), 'image/png');
  assert.equal(mimeForMediaPath('media/a.jpeg'), 'image/jpeg');
  assert.equal(mimeForMediaPath('media/a.MP3'), 'audio/mpeg');
  assert.equal(mimeForMediaPath('media/a.bin'), 'application/octet-stream');
});
