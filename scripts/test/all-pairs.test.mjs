import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allPairs, uncoveredPairs } from '../lib/all-pairs.mjs';

test('allPairs covers every pair of levels', () => {
  for (const sizes of [[2, 2], [3, 3, 3], [2, 2, 2, 2, 2, 2, 2], [9, 4, 2, 2, 3], [4, 3, 2, 3, 2, 2, 2, 2, 2, 2], [1, 5, 1, 2]]) {
    const rows = allPairs(sizes);
    assert.deepEqual(uncoveredPairs(sizes, rows), [], `sizes ${sizes}`);
    for (const row of rows) row.forEach((v, i) => assert.ok(v >= 0 && v < sizes[i]));
    assert.equal(new Set(rows.map((r) => r.join(','))).size, rows.length, 'rows are unique');
  }
});

test('allPairs is far smaller than the cross product and deterministic', () => {
  const sizes = [2, 2, 2, 2, 2, 2, 2, 2, 2, 2];
  const rows = allPairs(sizes);
  assert.ok(rows.length <= 12, `${rows.length} rows`);
  assert.deepEqual(allPairs(sizes), rows);
});

test('allPairs crosses the two largest factors in full and fills free cells with the defaults', () => {
  const rows = allPairs([2, 6, 5, 2], [1, 0, 0, 1]);
  assert.ok(rows.length >= 30);
  assert.deepEqual(uncoveredPairs([2, 6, 5, 2], rows), []);
  assert.deepEqual(allPairs([3]), [[0], [1], [2]]);
  assert.deepEqual(allPairs([]), [[]]);
  assert.throws(() => allPairs([2, 0]));
});
