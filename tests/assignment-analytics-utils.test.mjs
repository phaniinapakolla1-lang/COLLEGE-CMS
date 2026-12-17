import assert from 'node:assert/strict';
import test from 'node:test';

import {
  chunkValues,
  normalizeRows,
  uniqueNonEmptyStrings,
} from '../src/lib/assignmentAnalyticsUtils.ts';

test('normalizes array, single-object, null and malformed API responses', () => {
  const object = { id: 'section-1' };
  assert.deepEqual(normalizeRows([object]), [object]);
  assert.deepEqual(normalizeRows(object), [object]);
  assert.deepEqual(normalizeRows(null), []);
  assert.deepEqual(normalizeRows(undefined), []);
  assert.deepEqual(normalizeRows('not-an-array'), []);
});

test('chunks arrays and single-object responses without relying on slice', () => {
  assert.deepEqual(chunkValues([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunkValues({ id: 'one' }, 150), [[{ id: 'one' }]]);
  assert.deepEqual(chunkValues(null, 150), []);
  assert.deepEqual(chunkValues([1, 2], 0), [[1, 2]]);
});

test('keeps only unique non-empty string IDs', () => {
  assert.deepEqual(uniqueNonEmptyStrings([
    'a', 'b', 'a', '', '  ', null, undefined, 42,
  ]), ['a', 'b']);
});
