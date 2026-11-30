import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampHotspotRegion,
  createHotspotRegion,
  isHotspotAnswerCorrect,
} from './hotspot';

const regions = [
  { id: 'a', x: 0, y: 0, width: 0.2, height: 0.2, isCorrect: true },
  { id: 'b', x: 0.3, y: 0, width: 0.2, height: 0.2, isCorrect: true },
  { id: 'c', x: 0.6, y: 0, width: 0.2, height: 0.2, isCorrect: false },
];

test('clicking exactly the correct regions scores the answer', () => {
  assert.equal(isHotspotAnswerCorrect(regions, ['a', 'b']), true);
  assert.equal(isHotspotAnswerCorrect(regions, ['b', 'a']), true);
});

test('missing a correct region or adding a wrong one fails the answer', () => {
  assert.equal(isHotspotAnswerCorrect(regions, ['a']), false);
  assert.equal(isHotspotAnswerCorrect(regions, ['a', 'b', 'c']), false);
  assert.equal(isHotspotAnswerCorrect(regions, ['c']), false);
  assert.equal(isHotspotAnswerCorrect(regions, []), false);
});

test('a region set without any correct answer can never be solved', () => {
  const noCorrect = [{ id: 'a', x: 0, y: 0, width: 0.2, height: 0.2, isCorrect: false }];
  assert.equal(isHotspotAnswerCorrect(noCorrect, ['a']), false);
  assert.equal(isHotspotAnswerCorrect([], []), false);
});

test('clampHotspotRegion keeps regions inside the picture with a minimum size', () => {
  assert.deepEqual(
    clampHotspotRegion({ id: 'r', x: -0.5, y: 1.4, width: 0, height: 2, isCorrect: false }),
    { x: 0, y: 1, width: 0.02, height: 1 }
  );
  assert.deepEqual(
    clampHotspotRegion({ id: 'r', x: 0.4, y: 0.4, width: 0.3, height: 0.3, isCorrect: true }),
    { x: 0.4, y: 0.4, width: 0.3, height: 0.3 }
  );
  assert.deepEqual(
    clampHotspotRegion({ id: 'r', x: NaN, y: NaN, width: NaN, height: NaN, isCorrect: true }),
    { x: 0, y: 0, width: 0.02, height: 0.02 }
  );
});

test('createHotspotRegion seeds a unique, clickable region and marks the first as correct', () => {
  const first = createHotspotRegion(0);
  const second = createHotspotRegion(1);
  assert.notEqual(first.id, second.id);
  assert.equal(first.isCorrect, true);
  assert.equal(second.isCorrect, false);
  assert.ok(first.width >= 0.02 && first.height >= 0.02);
  assert.ok(first.x >= 0 && first.x + first.width <= 1);
});
