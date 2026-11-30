import test from 'node:test';
import assert from 'node:assert/strict';
import { copyTitle, describeProject, formatRelativeTime, makeProjectId, sortProjects } from './projectMeta';

const project = (id: string, updatedAt: string, slideCount = 3) => ({
  id,
  title: `Course ${id}`,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt,
  slideCount,
  bytes: 100,
});

test('sortProjects lists the most recently edited course first', () => {
  const sorted = sortProjects([
    project('a', '2026-01-01T10:00:00.000Z'),
    project('b', '2026-03-01T10:00:00.000Z'),
    project('c', '2026-02-01T10:00:00.000Z'),
  ]);
  assert.deepEqual(
    sorted.map((entry) => entry.id),
    ['b', 'c', 'a']
  );
});

test('formatRelativeTime reads naturally at each scale', () => {
  const now = Date.parse('2026-06-01T12:00:00.000Z');
  assert.equal(formatRelativeTime('2026-06-01T11:59:40.000Z', now), 'just now');
  assert.equal(formatRelativeTime('2026-06-01T11:30:00.000Z', now), '30 min ago');
  assert.equal(formatRelativeTime('2026-06-01T08:00:00.000Z', now), '4 h ago');
  assert.equal(formatRelativeTime('2026-05-29T12:00:00.000Z', now), '3 d ago');
  assert.equal(formatRelativeTime('not a date', now), 'unknown');
});

test('describeProject combines slide count and freshness', () => {
  assert.match(describeProject(project('a', '2026-06-01T11:00:00.000Z', 7)), /^7 slides · /);
  assert.ok(describeProject(project('b', '2026-06-01T12:00:00.000Z', 1)).startsWith('1 slide ·'));
});

test('makeProjectId produces unique, file-safe identifiers', () => {
  const ids = new Set(Array.from({ length: 50 }, () => makeProjectId()));
  assert.equal(ids.size, 50, 'ids must not collide');
  for (const id of ids) assert.match(id, /^prj_[a-z0-9]+_[a-z0-9]+$/);
  assert.ok([...ids].every((id) => id.length <= 64));
});

test('copyTitle keeps duplicates distinguishable and handles blank titles', () => {
  assert.equal(copyTitle('Workshop Safety'), 'Workshop Safety (copy)');
  assert.equal(copyTitle('   '), 'Untitled course (copy)');
  assert.notEqual(copyTitle('A'), copyTitle('A (copy)'));
});
