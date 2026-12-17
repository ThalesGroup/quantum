import { test } from 'node:test';
import assert from 'node:assert/strict';
import pngjs from 'pngjs';
import { chooseBase, matchCells, uniqueKeys, compareImages, imageName, componentResult, summarize } from '../lib/visual-diff.mjs';

const { PNG } = pngjs;
const png = (width, height, fill, paint = {}) => {
  const img = new PNG({ width, height });
  for (let i = 0; i < width * height; i++) img.data.set(paint[i] ?? fill, i * 4);
  return PNG.sync.write(img);
};
const WHITE = [255, 255, 255, 255];
const BLACK = [0, 0, 0, 255];

test('chooseBase: fewest commits between, the first of the list on a tie, null without candidate', () => {
  const a = { ref: 'origin/nextgen', sha: 'a', distance: 3 };
  const b = { ref: 'origin/main', sha: 'b', distance: 60 };
  assert.equal(chooseBase([a, b]), a);
  assert.equal(chooseBase([b, a]), a);
  assert.equal(chooseBase([{ ...b, distance: 3 }, a]).ref, 'origin/main');
  assert.equal(chooseBase([null, b]), b);
  assert.equal(chooseBase([null, { ref: 'x', sha: null, distance: 0 }]), null);
});

test('matchCells: common in head order, added in head only, removed in base only', () => {
  assert.deepEqual(matchCells(['a', 'b', 'c'], ['c', 'd', 'a']), { common: ['c', 'a'], added: ['d'], removed: ['b'] });
  assert.deepEqual(matchCells([], ['a']), { common: [], added: ['a'], removed: [] });
});

test('uniqueKeys numbers repeated keys after the first', () => {
  assert.deepEqual(uniqueKeys(['a', 'b', 'a', 'a']), { keys: ['a', 'b', 'a#2', 'a#3'], duplicates: ['a'] });
  assert.deepEqual(uniqueKeys(['a', 'b']), { keys: ['a', 'b'], duplicates: [] });
});

test('compareImages: identical, one pixel, tolerance, threshold, size change', () => {
  const same = compareImages(png(4, 4, WHITE), png(4, 4, WHITE));
  assert.equal(same.changed, false);
  assert.equal(same.diffPixels, 0);
  const one = compareImages(png(4, 4, WHITE), png(4, 4, WHITE, { 5: BLACK }));
  assert.equal(one.changed, true);
  assert.equal(one.diffPixels, 1);
  assert.equal(one.ratio, 1 / 16);
  assert.ok(PNG.sync.read(one.diff).width === 4);
  assert.equal(compareImages(png(4, 4, WHITE), png(4, 4, WHITE, { 5: BLACK }), { tolerance: 1 }).changed, false);
  const slight = png(2, 2, WHITE, { 0: [254, 254, 254, 255] });
  assert.equal(compareImages(png(2, 2, WHITE), slight).changed, true, 'threshold 0 sees a one-step difference');
  assert.equal(compareImages(png(2, 2, WHITE), slight, { threshold: 0.1 }).changed, false);
  // The defaults see a 1-level change of a flat fill (every pixel).
  const flat = compareImages(png(10, 10, [100, 100, 100, 255]), png(10, 10, [101, 100, 100, 255]));
  assert.equal(flat.changed, true);
  assert.equal(flat.diffPixels, 100);
  const grown = compareImages(png(2, 2, WHITE), png(3, 2, WHITE));
  assert.equal(grown.changed, true);
  assert.equal(grown.sizeChanged, true);
  assert.deepEqual([grown.baseSize, grown.headSize], [{ width: 2, height: 2 }, { width: 3, height: 2 }]);
});

test('imageName is safe, readable and unique per key', () => {
  const k1 = 'mode=dark|dir=ltr|state=hover';
  assert.match(imageName(k1), /^mode-dark-dir-ltr-state-hover-[0-9a-f]{8}$/);
  assert.notEqual(imageName('a|b'), imageName('a-b'));
  assert.ok(imageName('x'.repeat(500)).length < 110);
  assert.match(imageName('///'), /^cell-[0-9a-f]{8}$/);
});

test('componentResult counts cells and tells a page on one side only', () => {
  const r = componentResult('button', { base: { keys: ['a', 'b', 'c'] }, head: { keys: ['b', 'c', 'd'] }, changed: [{ key: 'b' }] });
  assert.equal(r.status, 'compared');
  assert.deepEqual(r.counts, { total: 3, unchanged: 1, changed: 1, added: 1, removed: 1 });
  assert.deepEqual([r.added, r.removed], [['d'], ['a']]);
  const added = componentResult('x', { base: null, head: { keys: ['a', 'b'] } });
  assert.equal(added.status, 'page-added');
  assert.equal(added.headCells, 2);
  assert.deepEqual(added.counts, { total: 0, unchanged: 0, changed: 0, added: 0, removed: 0 });
  const removed = componentResult('x', { base: { keys: ['a'] }, head: null });
  assert.equal(removed.status, 'page-removed');
  assert.deepEqual(removed.removed, ['a']);
  assert.equal(componentResult('x', { base: null, head: null }).status, 'no-page');
});

test('summarize: exit code 0 clean, 1 any difference, 2 when something could not be checked', () => {
  const ok = componentResult('a', { base: { keys: ['x'] }, head: { keys: ['x'] } });
  assert.equal(summarize([ok]).exitCode, 0);
  assert.equal(summarize([ok]).nothingCompared, false);
  assert.deepEqual(summarize([ok]).totals, { total: 1, unchanged: 1, changed: 0, added: 0, removed: 0, pagesRemoved: 0, pagesWithoutBase: 0, pagesOnNeitherSide: 0, errors: 0 });
  assert.equal(summarize([componentResult('a', { base: { keys: ['x'] }, head: { keys: ['x'] }, changed: [{ key: 'x' }] })]).exitCode, 1);
  assert.equal(summarize([componentResult('a', { base: { keys: ['x'] }, head: { keys: ['x', 'y'] } })]).exitCode, 1);
  assert.equal(summarize([ok, componentResult('a', { base: null, head: { keys: ['x'] } })]).exitCode, 0, 'no page at base: nothing to compare');
  assert.equal(summarize([ok, componentResult('a', { base: null, head: { keys: ['x'] } })]).totals.pagesWithoutBase, 1);
  const none = summarize([componentResult('a', { base: null, head: { keys: ['x'] } })]);
  assert.deepEqual([none.exitCode, none.nothingCompared], [0, true], 'every page lacks a base: exit 0, but nothing was compared');
  assert.equal(summarize([componentResult('a', { base: null, head: null })]).nothingCompared, false, 'a failure is not "nothing compared"');
  assert.equal(summarize([ok, componentResult('b', { base: { keys: ['x'] }, head: null })]).nothingCompared, false);
  assert.equal(summarize([componentResult('a', { base: { keys: ['x'] }, head: null })]).exitCode, 1);
  assert.equal(summarize([ok, componentResult('b', { base: null, head: null })]).exitCode, 2);
  assert.equal(summarize([ok], ['a: boom']).exitCode, 2);
});
