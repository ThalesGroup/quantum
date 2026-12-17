/**
 * The pure parts of the local visual regression check (scripts/visual-regression.mjs, `pnpm visual`):
 * which ref is the base, how the cells of a component page on both sides are matched and compared,
 * the file names of the images and the totals of a run. The browser, the builds and the git calls
 * stay in the script; every function here is unit tested.
 */
import { createHash } from 'node:crypto';
import pixelmatch from 'pixelmatch';
import pngjs from 'pngjs';

const { PNG } = pngjs;

/** The refs the base is chosen among, closest first on a tie. A ref missing on `origin` falls back to the local branch of the same name. */
export const BASE_CANDIDATES = ['nextgen', 'main'];

/**
 * The base of a branch: of the candidates ({ ref, sha, distance }, `distance` = commits between the
 * merge base and HEAD), the one with the fewest commits between, the first of the list on a tie.
 * Returns null without a candidate.
 */
export function chooseBase(candidates) {
  const usable = candidates.filter((c) => c && c.sha);
  if (usable.length === 0) return null;
  return usable.reduce((best, c) => (c.distance < best.distance ? c : best));
}

/** Cells of both sides matched by key: `common` (in the order of the head), `added` (head only), `removed` (base only). */
export function matchCells(baseKeys, headKeys) {
  const base = new Set(baseKeys);
  const head = new Set(headKeys);
  return {
    common: headKeys.filter((k) => base.has(k)),
    added: headKeys.filter((k) => !base.has(k)),
    removed: baseKeys.filter((k) => !head.has(k)),
  };
}

/**
 * Keys made unique: a key found twice on a page gets `#2`, `#3` … after its first occurrence, so
 * both sides pair the same cells while the page keeps its order. Returns { keys, duplicates }.
 */
export function uniqueKeys(keys) {
  const seen = new Map();
  const duplicates = [];
  const out = keys.map((k) => {
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    if (n === 1) return k;
    if (n === 2) duplicates.push(k);
    return `${k}#${n}`;
  });
  return { keys: out, duplicates };
}

/**
 * Compare two PNG images (Buffers). A different size is a change whatever the pixels are.
 * `threshold` is pixelmatch's color sensitivity, 0 to 1 (0: any difference of any color level counts);
 * a cell is changed when more than `tolerance` pixels differ. `includeAA` false (the default) leaves out
 * the pixels pixelmatch classifies as anti-aliasing, which vary by a level or two between two runs of the
 * same browser on the same machine; true compares them like the others.
 * Returns { changed, sizeChanged, diffPixels, ratio, width, height, baseSize, headSize, diff } with
 * `diff` a PNG Buffer (a size change draws both images on the larger canvas).
 */
export function compareImages(baseBuffer, headBuffer, { threshold = 0, tolerance = 0, includeAA = false } = {}) {
  const a = PNG.sync.read(baseBuffer);
  const b = PNG.sync.read(headBuffer);
  const sizeChanged = a.width !== b.width || a.height !== b.height;
  const width = Math.max(a.width, b.width);
  const height = Math.max(a.height, b.height);
  const pad = (img) => {
    if (img.width === width && img.height === height) return img.data;
    const out = Buffer.alloc(width * height * 4); // transparent where the smaller image has no pixel
    for (let y = 0; y < img.height; y++) img.data.copy(out, y * width * 4, y * img.width * 4, (y + 1) * img.width * 4);
    return out;
  };
  const diff = new PNG({ width, height });
  let diffPixels = pixelmatch(pad(a), pad(b), diff.data, width, height, { threshold, includeAA });
  if (sizeChanged) diffPixels = Math.max(diffPixels, 1);
  return {
    changed: sizeChanged || diffPixels > tolerance,
    sizeChanged,
    diffPixels,
    ratio: diffPixels / (width * height || 1),
    width,
    height,
    baseSize: { width: a.width, height: a.height },
    headSize: { width: b.width, height: b.height },
    diff: PNG.sync.write(diff),
  };
}

/** A file name for an image of a cell: readable, safe and unique for the key (a short hash closes a truncated or collapsed name). */
export function imageName(key) {
  const readable = key.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90) || 'cell';
  return `${readable}-${createHash('sha1').update(key).digest('hex').slice(0, 8)}`;
}

/**
 * The summary of one component from what was found on both sides.
 * `base` / `head`: { keys } or null when the page does not exist on that side; `changed`: [{ key, … }].
 * A page with no base (`page-added`: the component has no matrix page yet at the base) has nothing to
 * compare against: no cell is counted, `headCells` tells how many it has.
 */
export function componentResult(id, { base, head, changed = [] }) {
  const none = { total: 0, unchanged: 0, changed: 0, added: 0, removed: 0 };
  if (!base && !head) return { id, status: 'no-page', counts: none, changed: [], added: [], removed: [] };
  if (!base) return { id, status: 'page-added', headCells: head.keys.length, counts: none, changed: [], added: [], removed: [] };
  const { common, added, removed } = matchCells(base?.keys ?? [], head?.keys ?? []);
  const status = !head ? 'page-removed' : 'compared';
  return {
    id,
    status,
    counts: { total: common.length + added.length, unchanged: common.length - changed.length, changed: changed.length, added: added.length, removed: removed.length },
    changed,
    added,
    removed,
  };
}

/** Totals of a run and its exit code: 1 on any change, an addition, a removal or a page that vanished; 2 when something could not be checked. A component with no page at the base is not a difference. */
export function summarize(results, errors = []) {
  const totals = results.reduce((t, r) => {
    for (const k of Object.keys(t)) t[k] += r.counts[k];
    return t;
  }, { total: 0, unchanged: 0, changed: 0, added: 0, removed: 0 });
  const pages = results.filter((r) => r.status === 'page-removed').length;
  const withoutBase = results.filter((r) => r.status === 'page-added').length;
  const missing = results.filter((r) => r.status === 'no-page').length;
  const different = totals.changed + totals.added + totals.removed + pages > 0;
  const exitCode = errors.length || missing ? 2 : different ? 1 : 0;
  // Exit 0 with no cell at all on both sides (every page lacks a base) proves nothing: say so.
  const nothingCompared = exitCode === 0 && totals.total === 0;
  return { totals: { ...totals, pagesRemoved: pages, pagesWithoutBase: withoutBase, pagesOnNeitherSide: missing, errors: errors.length }, exitCode, nothingCompared };
}
