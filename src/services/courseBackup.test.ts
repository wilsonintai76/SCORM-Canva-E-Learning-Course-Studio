import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  BACKUP_FORMAT,
  buildBackupZip,
  mediaRefsForProjects,
  mimeForBackupId,
  readBackupZip,
} from './courseBackup';
import type { CourseManifest } from '../types/schema';

function makeCourse(title: string, urls: string[]): CourseManifest {
  return {
    id: `course_${title}`,
    title,
    description: '',
    version: '1.0.0',
    author: 'Tester',
    passingScore: 80,
    estimatedMinutes: 5,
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
        nodes: urls.map((url, index) => ({
          id: `n${index}`,
          type: 'image' as const,
          x: 0,
          y: 0,
          width: 10,
          height: 10,
          zIndex: 1,
          url,
        })),
      },
    ],
  } as unknown as CourseManifest;
}

test('mediaRefsForProjects collects stored references across every project', () => {
  const refs = mediaRefsForProjects([
    { id: 'a', title: 'A', course: makeCourse('A', ['media://one.png', 'https://example.com/x.png']) },
    { id: 'b', title: 'B', course: makeCourse('B', ['media://one.png', 'media://two.mp3']) },
  ]);

  assert.deepEqual(refs.sort(), ['media://one.png', 'media://two.mp3']);
});

test('a backup round-trips projects and their media', async () => {
  const png = new Uint8Array([137, 80, 78, 71]);
  const mp3 = new Uint8Array([255, 243, 100, 196]);
  const reader = async (ref: string) =>
    ref === 'media://one.png'
      ? { bytes: png, mime: 'image/png' }
      : ref === 'media://two.mp3'
        ? { bytes: mp3, mime: 'audio/mpeg' }
        : null;

  const projects = [
    { id: 'a', title: 'Alpha', course: makeCourse('Alpha', ['media://one.png']) },
    { id: 'b', title: 'Beta', course: makeCourse('Beta', ['media://one.png', 'media://two.mp3']) },
  ];

  const zipBlob = await buildBackupZip(projects, reader);
  const restored = await readBackupZip(zipBlob);

  assert.deepEqual(restored.projects.map((p) => p.title), ['Alpha', 'Beta']);
  assert.equal(restored.projects[1].course.pages[0].nodes.length, 2);
  assert.equal(restored.media.length, 2);
  const pngFile = restored.media.find((m) => m.id === 'one.png');
  const mp3File = restored.media.find((m) => m.id === 'two.mp3');
  assert.ok(pngFile && mp3File);
  assert.deepEqual([...pngFile.bytes], [...png]);
  assert.equal(mp3File.mime, 'audio/mpeg');
  assert.deepEqual(restored.warnings, []);
});

test('a backup without media still restores the projects', async () => {
  const projects = [{ id: 'a', title: 'Alpha', course: makeCourse('Alpha', []) }];
  const restored = await readBackupZip(await buildBackupZip(projects, async () => null));

  assert.equal(restored.projects.length, 1);
  assert.deepEqual(restored.media, []);
});

test('readBackupZip rejects files that are not backups', async () => {
  const zip = new JSZip();
  zip.file('other.json', '{}');
  const notBackup = await zip.generateAsync({ type: 'blob' });
  await assert.rejects(() => readBackupZip(notBackup), /backup\.json is missing/);

  const wrongFormat = new JSZip();
  wrongFormat.file('backup.json', JSON.stringify({ format: 'something-else', projects: [] }));
  const wrongFormatBlob = await wrongFormat.generateAsync({ type: 'blob' });
  await assert.rejects(() => readBackupZip(wrongFormatBlob), /Unrecognised/);

  await assert.rejects(() => readBackupZip(new Blob([new Uint8Array([1, 2, 3])])), /readable \.zip/);
});

test('readBackupZip keeps good projects and reports the bad ones', async () => {
  const zip = new JSZip();
  zip.file(
    'backup.json',
    JSON.stringify({
      format: BACKUP_FORMAT,
      version: 1,
      createdAt: new Date().toISOString(),
      projects: [
        { id: 'a', title: 'Good', course: makeCourse('Good', []) },
        { id: 'b', title: 'Broken', course: { pages: 'nope' } },
        null,
      ],
    })
  );

  const restored = await readBackupZip(await zip.generateAsync({ type: 'blob' }));
  assert.deepEqual(restored.projects.map((p) => p.title), ['Good']);
  assert.equal(restored.warnings.length, 2);
});

test('mimeForBackupId maps stored extensions', () => {
  assert.equal(mimeForBackupId('abc.png'), 'image/png');
  assert.equal(mimeForBackupId('abc.MP3'), 'audio/mpeg');
  assert.equal(mimeForBackupId('abc.bin'), 'application/octet-stream');
});
