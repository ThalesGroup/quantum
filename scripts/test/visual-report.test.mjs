import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderReport } from '../lib/visual-report.mjs';

test('renderReport escapes keys and lists changed, added and removed cells', () => {
  const component = { id: 'button', status: 'compared', reason: 'spec changed', counts: { total: 3, unchanged: 0, changed: 1, added: 1, removed: 1 }, warnings: [],
    changed: [{ key: 'a<b>', diffPixels: 3, ratio: 0.1, sizeChanged: false, baseSize: { width: 1, height: 1 }, headSize: { width: 1, height: 1 }, images: { base: 'images/button/x-base.png', head: 'images/button/x-head.png', diff: 'images/button/x-diff.png' } }],
    added: ['new'], removed: ['old'], addedImages: { new: 'images/button/n-head.png' }, removedImages: { old: 'images/button/o-base.png' } };
  const html = renderReport({ generatedAt: 'now', exitCode: 1, base: { ref: 'origin/nextgen', sha: 'a'.repeat(40), why: 'closest' }, head: { branch: 'b', sha: 'c'.repeat(40), dirty: true },
    options: { viewport: { width: 1, height: 1 }, threshold: 0, tolerance: 0 }, totals: { total: 3, unchanged: 0, changed: 1, added: 1, removed: 1, pagesRemoved: 0, pagesWithoutBase: 0, pagesOnNeitherSide: 0, errors: 0 }, errors: [], components: [component] });
  assert.match(html, /a&lt;b&gt;/);
  assert.doesNotMatch(html, /a<b>/);
  for (const src of ['x-base.png', 'x-head.png', 'x-diff.png', 'n-head.png', 'o-base.png']) assert.ok(html.includes(src), src);
  assert.match(html, /Visual changes/);
});

test('renderReport says "Nothing compared" when no page had a base, not "No visual change"', () => {
  const component = { id: 'button', status: 'page-added', headCells: 3, reason: 'spec changed', counts: { total: 0, unchanged: 0, changed: 0, added: 0, removed: 0 }, warnings: [], changed: [], added: [], removed: [] };
  const base = { generatedAt: 'now', base: { ref: 'origin/nextgen', sha: 'a'.repeat(40), why: 'closest' }, head: { branch: 'b', sha: 'c'.repeat(40), dirty: false },
    options: { viewport: { width: 1, height: 1 }, threshold: 0, tolerance: 0 }, totals: { total: 0, unchanged: 0, changed: 0, added: 0, removed: 0, pagesRemoved: 0, pagesWithoutBase: 1, pagesOnNeitherSide: 0, errors: 0 }, errors: [], components: [component] };
  const html = renderReport({ ...base, exitCode: 0, nothingCompared: true });
  assert.match(html, /Nothing compared/);
  assert.match(html, /no matrix page at base/i);
  assert.doesNotMatch(html, /No visual change/);
  assert.match(renderReport({ ...base, exitCode: 0, nothingCompared: false }), /No visual change/);
});
