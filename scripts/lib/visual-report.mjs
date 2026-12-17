/**
 * The HTML report of `pnpm visual` (build/visual/report/index.html): a development artifact, plain
 * HTML with a few lines of inline CSS, no framework. Pure: `renderReport(summary)` gives the page,
 * images are referenced by the relative paths the summary holds.
 */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CSS = `
:root { color-scheme: light dark; --line: #8886; --bad: #c0392b; --good: #1e8449; --warn: #b9770e; }
body { font: 14px/1.45 system-ui, sans-serif; margin: 0; padding: 24px; max-width: 1400px; margin-inline: auto; }
h1 { font-size: 22px; margin: 0 0 4px; } h2 { font-size: 17px; margin: 0; } h3 { font-size: 14px; margin: 18px 0 6px; }
code { font: 12px ui-monospace, monospace; word-break: break-all; }
.meta { color: #888; margin: 0 0 16px; } .meta code { color: inherit; }
.totals { display: flex; gap: 8px; flex-wrap: wrap; margin: 12px 0 24px; }
.pill { border: 1px solid var(--line); border-radius: 99px; padding: 2px 10px; }
.bad { color: var(--bad); border-color: var(--bad); } .good { color: var(--good); } .warn { color: var(--warn); border-color: var(--warn); }
details { border: 1px solid var(--line); border-radius: 8px; margin: 10px 0; padding: 8px 12px; }
summary { cursor: pointer; display: flex; gap: 12px; align-items: baseline; flex-wrap: wrap; }
.reason { color: #888; font-size: 12px; }
.cell { border-top: 1px solid var(--line); padding: 10px 0; }
.cell > code { display: block; margin-bottom: 6px; }
.images { display: flex; gap: 12px; flex-wrap: wrap; align-items: flex-start; }
figure { margin: 0; } figcaption { font-size: 11px; color: #888; margin-bottom: 2px; }
figure img { display: block; max-width: 100%; background: repeating-conic-gradient(#8883 0 25%, #0000 0 50%) 0 0 / 12px 12px; border: 1px solid var(--line); }
ul.keys { margin: 4px 0; padding-inline-start: 20px; } ul.keys li { margin: 1px 0; }
`;

const figure = (label, src) => (src ? `<figure><figcaption>${esc(label)}</figcaption><a href="${esc(src)}"><img src="${esc(src)}" alt="${esc(label)}" loading="lazy"></a></figure>` : '');
const pill = (n, label, cls) => `<span class="pill ${n ? cls : ''}">${n} ${label}</span>`;

function component(c) {
  const { counts } = c;
  const state = {
    compared: counts.changed + counts.added + counts.removed ? '<span class="bad">differs</span>' : '<span class="good">identical</span>',
    'page-added': `<span class="warn">no matrix page at base: nothing to compare (${c.headCells} cells at head)</span>`,
    'page-removed': '<span class="bad">matrix page only in base</span>',
    'no-page': '<span class="warn">no page on either side</span>',
  }[c.status];
  const open = c.status === 'page-removed' || c.status === 'no-page' || c.warnings?.length || counts.changed + counts.added + counts.removed ? ' open' : '';
  const changed = c.changed.map((x) => `<div class="cell"><code>${esc(x.key)}</code>
  <div>${esc(x.diffPixels)} px differ (${(x.ratio * 100).toFixed(2)}%)${x.sizeChanged ? `, size ${x.baseSize.width}×${x.baseSize.height} → ${x.headSize.width}×${x.headSize.height}` : ''}</div>
  <div class="images">${figure('base', x.images.base)}${figure('head', x.images.head)}${figure('diff', x.images.diff)}</div></div>`).join('\n');
  const list = (title, items, images, which) => (items.length ? `<h3>${title} (${items.length})</h3><ul class="keys">${items.map((k) => `<li><code>${esc(k)}</code></li>`).join('')}</ul>${images ? `<div class="images">${items.filter((k) => images[k]).map((k) => figure(k, images[k])).join('')}</div>` : ''}` : '');
  return `<details${open}><summary><h2>${esc(c.id)}</h2>${state}
  <span>${counts.unchanged} unchanged · ${counts.changed} changed · ${counts.added} added · ${counts.removed} removed</span><span class="reason">${esc(c.reason ?? '')}${c.retry?.dismissedAsNoise ? ` · ${c.retry.dismissedAsNoise} cell(s) differed once and not on a second look (noise)` : ''}</span></summary>
  ${c.changed.length ? `<h3>Changed (${c.changed.length})</h3>${changed}` : ''}
  ${list('Added in head', c.added, c.addedImages)}
  ${list('Removed from base', c.removed, c.removedImages)}
  ${c.warnings?.length ? `<h3>Warnings</h3><ul class="keys">${c.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
</details>`;
}

/** The report page for a run summary (summary.json). */
export function renderReport(summary) {
  const t = summary.totals;
  const verdict = summary.nothingCompared ? '<span class="warn">Nothing compared</span>' : summary.exitCode === 0 ? '<span class="good">No visual change</span>' : summary.exitCode === 1 ? '<span class="bad">Visual changes</span>' : '<span class="warn">Not everything could be checked</span>';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Visual regression report</title><style>${CSS}</style></head><body>
<h1>Visual regression: ${verdict}</h1>
<p class="meta">base <code>${esc(summary.base.ref)}</code> @ <code>${esc(summary.base.sha.slice(0, 10))}</code> (${esc(summary.base.why)}) · head <code>${esc(summary.head.branch)}</code> @ <code>${esc(summary.head.sha.slice(0, 10))}</code>${summary.head.dirty ? ' + working tree' : ''} · ${esc(summary.generatedAt)}<br>
viewport ${summary.options.viewport.width}×${summary.options.viewport.height} · threshold ${summary.options.threshold} · tolerance ${summary.options.tolerance} px</p>
<div class="totals">${pill(t.changed, 'changed', 'bad')}${pill(t.added, 'added', 'bad')}${pill(t.removed, 'removed', 'bad')}${pill(t.pagesRemoved, 'pages removed', 'bad')}${pill(t.pagesWithoutBase, 'without a page at base', 'warn')}${pill(t.pagesOnNeitherSide, 'pages on neither side', 'warn')}${pill(t.errors, 'errors', 'warn')}<span class="pill">${t.unchanged} unchanged</span></div>
${summary.nothingCompared ? `<p class="warn">No component has a matrix page at the base, so there was nothing to compare them with (${t.pagesWithoutBase} component(s)). The exit code is 0 but it says nothing about their rendering.</p>` : ''}
${summary.errors.length ? `<h3>Errors</h3><ul class="keys">${summary.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
${summary.components.map(component).join('\n')}
</body></html>
`;
}
