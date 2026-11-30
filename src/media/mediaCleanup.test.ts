import test from 'node:test';
import assert from 'node:assert/strict';
import { findOrphanedMediaIds, formatBytes, mediaIdFromRef } from './mediaCleanup';

test('mediaIdFromRef understands stored references only', () => {
  assert.equal(mediaIdFromRef('media://abc123.png'), 'abc123.png');
  assert.equal(mediaIdFromRef('blob:http://localhost/xyz'), null);
  assert.equal(mediaIdFromRef('data:image/png;base64,AAAA'), null);
  assert.equal(mediaIdFromRef('https://example.com/a.png'), null);
  assert.equal(mediaIdFromRef('media/abc.png'), null);
  assert.equal(mediaIdFromRef('media://'), null);
  assert.equal(mediaIdFromRef(undefined), null);
});

test('findOrphanedMediaIds keeps everything a course still references', () => {
  const stored = ['a.png', 'b.mp3', 'c.png'];
  const used = ['media://a.png', 'media://b.mp3'];

  assert.deepEqual(findOrphanedMediaIds(stored, used), ['c.png']);
});

test('findOrphanedMediaIds treats render-time and remote urls as non-owners', () => {
  const stored = ['a.png'];
  // A hydrated course holds blob URLs, which must not look like usage of the stored file.
  assert.deepEqual(findOrphanedMediaIds(stored, ['blob:http://x/1', 'https://cdn/x.png']), ['a.png']);
});

test('findOrphanedMediaIds returns nothing when every file is used', () => {
  assert.deepEqual(findOrphanedMediaIds(['a.png', 'b.mp3'], ['media://a.png', 'media://b.mp3']), []);
  assert.deepEqual(findOrphanedMediaIds([], ['media://a.png']), []);
});

test('formatBytes reads naturally at each scale', () => {
  assert.equal(formatBytes(0), '0 KB');
  assert.equal(formatBytes(2048), '2 KB');
  assert.equal(formatBytes(12.2 * 1024 * 1024), '12.2 MB');
});
