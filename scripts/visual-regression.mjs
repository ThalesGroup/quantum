#!/usr/bin/env node
/**
 * Local visual regression check (`pnpm visual`): does the working tree draw any component
 * differently from the base of the branch? Run it before a pull request is marked ready for review.
 * Never in CI, and no baseline is committed: screenshots depend on the OS and its fonts, so the base
 * is built here, on this machine, and compared with the working tree.
 *
 *   pnpm visual                       the components the changes can affect, against the closest of origin/nextgen and origin/main
 *   pnpm visual --components a,b      these components
 *   pnpm visual --all                 every component
 *   pnpm visual --base <ref>          against this commit (any ref or sha)
 *   pnpm visual --skip-build          reuse apps/docs/dist as the head build (--head-dist <dir>: another build)
 *   pnpm visual --no-cache            rebuild the base even when its build is cached
 *   pnpm visual --open                open the report when done
 *   pnpm visual --clean               remove build/visual (the cached builds, the base checkout, the report)
 *   pnpm visual --threshold 0.05 --tolerance 8 --viewport 1440x900 --jobs 8
 *
 * Each component page `/components/<id>/matrix` of the docs site (apps/docs) is opened on both builds;
 * every `[data-matrix-cell]` element is screenshot and cells are matched by key. A component with no
 * matrix page at the base has nothing to compare (said, not a failure). Exit code: 0 no difference, 1
 * a cell changed, was added or removed (or a page vanished), 2 the check could not run (build failure,
 * no Chromium, a page that could not be read).
 * Output: build/visual/report/index.html and summary.json. See scripts/AGENTS.md.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PATHS } from './lib/paths.mjs';
import { changedFiles, loadContext, selectAffected } from './lib/affected-components.mjs';
import { BASE_CANDIDATES, chooseBase, compareImages, componentResult, imageName, summarize, uniqueKeys } from './lib/visual-diff.mjs';
import { serveDirectory } from './lib/static-server.mjs';
import { renderReport } from './lib/visual-report.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORK = path.join(root, 'build', 'visual');
const BASE_SRC = path.join(WORK, 'base-src');
const CACHE = path.join(WORK, 'cache');
const REPORT = path.join(WORK, 'report');
const DOCS_DIST = path.join(root, PATHS.docs, 'dist');
const DEFAULT_VIEWPORT = { width: 1280, height: 900 };
// Two captures of the same cell differ by a pixel or two on anti-aliased edges, in a few cells of the text field family (measured on 11.6k cells, 4 runs: 23 to 29 cells a run, 1 to 4 pixels each, threshold 0, pixelmatch's anti-aliasing detector on). A real change does not come and go: a cell that differs is looked at again (`--retries`) and counts only if it differs every time. That removes the noise (23 cells looked at again, 23 dismissed, in the last run; 0 changed in two runs of 14.7k cells) without a tolerance, so nothing is hidden: any color level (a 1-level change of a flat fill moves at least 1,550 pixels of a cell), any pixel (a 1px padding change at least 162, a 1px radius change 3 to 40).
const DEFAULT_THRESHOLD = 0;
const DEFAULT_TOLERANCE = 0;

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const o = { base: null, components: null, all: false, noCache: false, skipBuild: false, headDist: null, open: false, clean: false, help: false, includeAA: false, threshold: DEFAULT_THRESHOLD, tolerance: DEFAULT_TOLERANCE, retries: 2, viewport: DEFAULT_VIEWPORT, jobs: Math.min(8, Math.max(1, Math.floor(os.availableParallelism() / 2))) };
  const value = (i, flag) => {
    if (i + 1 >= argv.length) fail(`${flag} needs a value`, 2);
    return argv[i + 1];
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--base') o.base = value(i++, a);
    else if (a === '--components') o.components = value(i++, a).split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--all') o.all = true;
    else if (a === '--no-cache') o.noCache = true;
    else if (a === '--skip-build') o.skipBuild = true;
    else if (a === '--head-dist') { o.headDist = path.resolve(value(i++, a)); o.skipBuild = true; }
    else if (a === '--open') o.open = true;
    else if (a === '--clean') o.clean = true;
    else if (a === '--help' || a === '-h') o.help = true;
    else if (a === '--include-aa') o.includeAA = true;
    else if (a === '--retries') o.retries = Number(value(i++, a));
    else if (a === '--threshold') o.threshold = Number(value(i++, a));
    else if (a === '--tolerance') o.tolerance = Number(value(i++, a));
    else if (a === '--jobs') o.jobs = Number(value(i++, a));
    else if (a === '--viewport') {
      const m = value(i++, a).match(/^(\d+)x(\d+)$/);
      if (!m) fail('--viewport expects <width>x<height>, e.g. 1280x900', 2);
      o.viewport = { width: Number(m[1]), height: Number(m[2]) };
    } else fail(`Unknown argument "${a}" (pnpm visual --help)`, 2);
  }
  if (!(o.threshold >= 0 && o.threshold <= 1)) fail('--threshold is a number from 0 to 1', 2);
  if (!(o.tolerance >= 0)) fail('--tolerance is a number of pixels, 0 or more', 2);
  if (!(o.retries >= 0)) fail('--retries is a number, 0 or more', 2);
  if (!(o.jobs >= 1)) fail('--jobs is a number, 1 or more', 2);
  return o;
}

function fail(message, code = 2) {
  console.error(message);
  process.exit(code);
}

const opts = parseArgs(process.argv.slice(2));
if (opts.help) {
  console.log(`pnpm visual [options]: does the working tree draw any component differently from the base of the branch?

  --base <ref>         compare with this commit (default: the merge base of HEAD with the closer of origin/nextgen and origin/main)
  --components a,b     these components (default: those the changed files can affect)
  --all                every component
  --skip-build         reuse apps/docs/dist as the head build
  --head-dist <dir>    use this build of the docs site as the head build (implies --skip-build)
  --no-cache           rebuild the base even when its build is cached (build/visual/cache/<sha>)
  --open               open the report when done (build/visual/report/index.html)
  --clean              remove build/visual and the base checkout
  --threshold <0..1>   pixelmatch color sensitivity (default ${DEFAULT_THRESHOLD}: any color level counts)
  --tolerance <n>      pixels that may differ in a cell before it is changed (default ${DEFAULT_TOLERANCE}: any pixel; --retries removes the noise)
  --retries <n>        times a cell that differs by few pixels is looked at again before it counts as changed (default 2: a real change shows every time, anti-aliasing noise does not)
  --include-aa         also compare the pixels pixelmatch classifies as anti-aliasing (noisy: edges vary between two runs)
  --viewport <w>x<h>   browser viewport (default ${DEFAULT_VIEWPORT.width}x${DEFAULT_VIEWPORT.height})
  --jobs <n>           browser pages per side screenshotting one component's cells (default: half the CPUs, at most 8)

Exit code: 0 no difference, 1 a cell changed, was added or removed, 2 the check could not run.`);
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 }).trim();
const tryGit = (...a) => { try { return git(...a); } catch { return null; } };
const timings = {};
const stage = async (name, fn) => {
  const t0 = Date.now();
  process.stdout.write(`${name} … `);
  try {
    const out = await fn();
    const s = (Date.now() - t0) / 1000;
    timings[name] = Number(s.toFixed(1));
    console.log(`${s.toFixed(1)}s`);
    return out;
  } catch (e) {
    console.log('failed');
    throw e;
  }
};

/** Run a command, quiet unless it fails (then its output is printed). */
function run(cmd, args, cwd) {
  const env = { ...process.env };
  delete env.SITE_URL; // the site is served at the root of a local server
  delete env.SITE_BASE;
  const r = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) {
    console.log('');
    console.error(`${cmd} ${args.join(' ')}  (in ${path.relative(root, cwd) || '.'}) failed with ${r.status ?? r.signal}\n${(r.stdout + r.stderr).split('\n').slice(-40).join('\n')}`);
    throw new Error(`${cmd} ${args.join(' ')} failed`);
  }
}

const buildSite = (cwd) => {
  run('pnpm', ['tokens:build'], cwd);
  run('pnpm', ['--filter', 'docs', 'build'], cwd);
};

/** The base commit: --base, or the merge base of HEAD with the closer of origin/nextgen and origin/main. */
function resolveBase() {
  if (opts.base) {
    const sha = tryGit('rev-parse', '--verify', '-q', `${opts.base}^{commit}`);
    if (!sha) fail(`No commit "${opts.base}" to compare with.`, 2);
    return { ref: opts.base, sha, why: '--base' };
  }
  const candidates = BASE_CANDIDATES.map((name) => {
    const ref = [`origin/${name}`, name].find((r) => tryGit('rev-parse', '--verify', '-q', `${r}^{commit}`));
    if (!ref) return null;
    const sha = tryGit('merge-base', 'HEAD', ref);
    return sha ? { ref, sha, distance: Number(tryGit('rev-list', '--count', `${sha}..HEAD`)) } : null;
  });
  const best = chooseBase(candidates);
  if (!best) fail('No origin/nextgen or origin/main to compare with: fetch one, or pass --base <ref>.', 2);
  const others = candidates.filter((c) => c && c !== best).map((c) => `${c.ref}: ${c.distance}`);
  return { ref: best.ref, sha: best.sha, why: `closest merge base, ${best.distance} commit(s) from HEAD${others.length ? ` (${others.join(', ')})` : ''}` };
}

// ---------------------------------------------------------------------------
// Builds
// ---------------------------------------------------------------------------
/** The entry of the base checkout in `git worktree list`, or null: { prunable } (its directory is gone). Other worktrees are never touched. */
function baseWorktree() {
  const out = tryGit('worktree', 'list', '--porcelain') ?? '';
  const block = out.split('\n\n').find((b) => b.split('\n')[0] === `worktree ${BASE_SRC}`);
  return block ? { prunable: /^prunable/m.test(block) } : null;
}

/** Leave no base checkout behind: remove its worktree, prune only when its own entry is stale, delete a stray directory. */
function removeBaseWorktree() {
  const entry = baseWorktree();
  if (entry && !entry.prunable) tryGit('worktree', 'remove', '--force', BASE_SRC);
  else if (entry) tryGit('worktree', 'prune');
  fs.rmSync(BASE_SRC, { recursive: true, force: true });
}

/**
 * One run at a time per checkout: build/visual holds the base checkout, the cache and the report. The lock
 * file holds the pid; one whose process is gone is taken over.
 */
function acquireLock() {
  fs.mkdirSync(WORK, { recursive: true });
  const lock = path.join(WORK, 'lock');
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
      process.on('exit', () => { try { if (fs.readFileSync(lock, 'utf8') === String(process.pid)) fs.unlinkSync(lock); } catch { /* removed with build/visual */ } });
      return;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const pid = Number(fs.readFileSync(lock, 'utf8'));
      let alive = false;
      try { process.kill(pid, 0); alive = true; } catch (k) { alive = k.code === 'EPERM'; }
      if (alive && pid !== process.pid) fail(`Another pnpm visual run (pid ${pid}) is using ${path.relative(root, WORK)}. Wait for it, or stop it.`, 2);
      fs.unlinkSync(lock); // stale: its process is gone
    }
  }
  fail(`Could not take the lock ${path.relative(root, lock)}.`, 2);
}
/** The docs build of the base commit, cached by sha. Returns the dist directory. */
function buildBase(sha) {
  const dist = path.join(CACHE, sha, 'dist');
  if (fs.existsSync(dist) && !opts.noCache) {
    fs.utimesSync(path.join(CACHE, sha), new Date(), new Date());
    return { dist, cached: true };
  }
  fs.mkdirSync(CACHE, { recursive: true });
  if (fs.existsSync(path.join(BASE_SRC, '.git')) && baseWorktree()) {
    run('git', ['checkout', '--detach', '--force', sha], BASE_SRC);
  } else {
    removeBaseWorktree();
    run('git', ['worktree', 'add', '--detach', BASE_SRC, sha], root);
  }
  run('pnpm', ['install', '--frozen-lockfile', '--prefer-offline'], BASE_SRC);
  buildSite(BASE_SRC);
  const built = path.join(BASE_SRC, PATHS.docs, 'dist');
  const tmp = path.join(CACHE, `${sha}.tmp`);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.rmSync(path.join(CACHE, sha), { recursive: true, force: true });
  fs.cpSync(built, path.join(tmp, 'dist'), { recursive: true });
  fs.renameSync(tmp, path.join(CACHE, sha));
  // Keep the three most recent bases.
  const old = fs.readdirSync(CACHE).filter((d) => !d.endsWith('.tmp')).map((d) => [d, fs.statSync(path.join(CACHE, d)).mtimeMs]).sort((a, b) => b[1] - a[1]).slice(3);
  for (const [d] of old) fs.rmSync(path.join(CACHE, d), { recursive: true, force: true });
  return { dist, cached: false };
}

// ---------------------------------------------------------------------------
// Screenshots
// ---------------------------------------------------------------------------
const pagePath = (id) => `/components/${id}/matrix`;
const CELL = '[data-matrix-cell]';
const RETRY_MAX_PIXELS = 64; // a cell that differs by more is not noise: no second look
const CELLS_PER_PAGE = 150; // a page only gets a shard of the cells when it has this many to screenshot

/** Open a component page and wait for it to be drawn. Returns null when the site has no such page. */
async function openPage(context, siteUrl, id) {
  const page = await context.newPage();
  try {
    const response = await page.goto(siteUrl + pagePath(id), { waitUntil: 'networkidle', timeout: 120_000 });
    if (!response || response.status() === 404) { await page.close(); return null; }
    if (response.status() >= 400) throw new Error(`${pagePath(id)}: HTTP ${response.status()}`);
    await page.evaluate(() => document.fonts.ready);
    return page;
  } catch (e) {
    await page.close();
    throw e;
  }
}

/**
 * Cells with painted content outside their own box, which a screenshot of the cell cannot compare:
 * [{ index, count, sample }]. Only what is drawn counts: an element with no area, `display: none`,
 * `visibility: hidden`, `content-visibility`, the closed part of a <details> is skipped, and an
 * element is measured through the clipping (`overflow` other than visible) of its ancestors up to the cell.
 * Shadows, outlines and other ink that has no box are not measured.
 */
function findOutsideContent(page) {
  return page.evaluate((selector) => {
    const SLACK = 1; // px: sub-pixel layout
    const out = [];
    const cells = [...document.querySelectorAll(selector)];
    cells.forEach((cell, index) => {
      const box = cell.getBoundingClientRect();
      let count = 0;
      let sample = null;
      for (const el of cell.querySelectorAll('*')) {
        if (!el.checkVisibility({ checkVisibilityCSS: true, contentVisibilityAuto: true })) continue;
        let r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        // Closed <details>: only its <summary> is rendered.
        let closed = false;
        for (let a = el, child = null; a && a !== cell; child = a, a = a.parentElement) {
          if (a.localName === 'details' && !a.open && !(child && child.localName === 'summary')) { closed = true; break; }
        }
        if (closed) continue;
        // What an ancestor that clips (up to the cell, the cell included) does not show is not drawn.
        let left = r.left, top = r.top, right = r.right, bottom = r.bottom;
        for (let a = el.parentElement; a; a = a === cell ? null : a.parentElement) {
          const cs = getComputedStyle(a);
          if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible' || cs.contentVisibility === 'hidden') {
            const c = a.getBoundingClientRect();
            if (cs.overflowX !== 'visible') { left = Math.max(left, c.left); right = Math.min(right, c.right); }
            if (cs.overflowY !== 'visible') { top = Math.max(top, c.top); bottom = Math.min(bottom, c.bottom); }
          }
        }
        if (right <= left || bottom <= top) continue;
        const beyond = Math.max(box.left - left, box.top - top, right - box.right, bottom - box.bottom);
        if (beyond > SLACK) {
          count++;
          sample ??= `<${el.localName}${el.classList.length ? `.${el.classList[0]}` : ''}> ${Math.round(beyond)}px outside`;
        }
      }
      if (count) out.push({ index, count, sample });
    });
    return out;
  }, CELL);
}

/**
 * Screenshot the cells of an open page at `indices`, one PNG each (null: a cell with no area), scrolled to the
 * middle of the viewport. `settle`: wait for a frame after the scroll (a second look at a cell).
 */
async function shoot(page, indices, settle = false) {
  const handles = await page.$$(CELL);
  const view = page.viewportSize();
  const out = new Map();
  for (const i of indices) {
    if (!handles[i]) throw new Error(`cell ${i} is gone: the page changed while it was read`);
    await handles[i].evaluate((e, wait) => {
      e.scrollIntoView({ block: 'center', inline: 'center' });
      return wait ? new Promise((resolve) => requestAnimationFrame(() => resolve())) : undefined;
    }, settle);
    const box = await handles[i].boundingBox();
    if (!box || box.width === 0 || box.height === 0) { out.set(i, null); continue; }
    // Whole pixels, so the picture does not depend on where the fraction of the position falls.
    const x = Math.floor(box.x);
    const y = Math.floor(box.y);
    const clip = { x, y, width: Math.ceil(box.x + box.width) - x, height: Math.ceil(box.y + box.height) - y };
    const inView = clip.x >= 0 && clip.y >= 0 && clip.x + clip.width <= view.width && clip.y + clip.height <= view.height;
    const options = { animations: 'disabled', caret: 'hide', scale: 'css', type: 'png' };
    out.set(i, inView ? await page.screenshot({ clip, ...options }) : await handles[i].screenshot(options));
  }
  return out;
}

const strided = (n, first, step) => Array.from({ length: Math.ceil(Math.max(0, n - first) / step) }, (_, j) => first + j * step);

/** A second look at some cells (`wanted`: keys) of a component page: fresh pages, fresh scrolls. Returns Map(key -> PNG Buffer | null). */
async function recapture(context, siteUrl, id, keys, wanted) {
  const indices = keys.map((k, i) => (wanted.has(k) ? i : -1)).filter((i) => i >= 0);
  const shards = Math.max(1, Math.min(opts.jobs, Math.ceil(indices.length / CELLS_PER_PAGE)));
  const pages = [];
  try {
    for (let k = 0; k < shards; k++) {
      const page = await openPage(context, siteUrl, id);
      if (!page) throw new Error(`${pagePath(id)} disappeared while it was read`);
      pages.push(page);
    }
    const parts = await Promise.all(pages.map((page, k) => shoot(page, indices.filter((_, j) => j % shards === k), true)));
    return new Map(parts.flatMap((part) => [...part].map(([i, buffer]) => [keys[i], buffer])));
  } finally {
    await Promise.all(pages.map((page) => page.close()));
  }
}

/**
 * Every cell of a component page on one side: { keys, shots: Map(key -> PNG Buffer | null), warnings },
 * or null when the site has no such page. The cells are shared among up to `opts.jobs` pages.
 */
async function capture(context, siteUrl, id) {
  const first = await openPage(context, siteUrl, id);
  if (!first) return null;
  const pages = [first];
  const warnings = [];
  try {
    const failedFonts = await first.evaluate(() => [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family));
    if (failedFonts.length) warnings.push(`fonts failed to load (network?): ${[...new Set(failedFonts)].join(', ')}`);
    if (!(await first.$(`main[data-matrix-page="${id}"]`))) warnings.push(`no main[data-matrix-page="${id}"] on the page`);
    const raw = await first.$$eval(CELL, (els) => els.map((e) => e.getAttribute('data-matrix-cell') ?? ''));
    const { keys, duplicates } = uniqueKeys(raw);
    if (duplicates.length) warnings.push(`${duplicates.length} cell key(s) appear more than once: ${duplicates.slice(0, 3).join(', ')}${duplicates.length > 3 ? ', …' : ''}`);
    if (raw.some((k) => !k)) warnings.push('a cell has an empty key');
    if (raw.length === 0) warnings.push(`no ${CELL} on the page`);
    const outside = await findOutsideContent(first);
    if (outside.length) {
      const first3 = outside.slice(0, 3).map((o) => `${keys[o.index]} (${o.sample}${o.count > 1 ? `, +${o.count - 1} more element(s)` : ''})`).join('; ');
      warnings.push(`${outside.length} cell(s) paint content outside the cell box; that content is not compared: ${first3}${outside.length > 3 ? '; …' : ''}`);
    }
    const shards = Math.max(1, Math.min(opts.jobs, Math.ceil(raw.length / CELLS_PER_PAGE)));
    for (let k = 1; k < shards; k++) {
      const page = await openPage(context, siteUrl, id);
      if (!page) throw new Error(`${pagePath(id)} disappeared while it was read`);
      pages.push(page);
    }
    const parts = await Promise.all(pages.map((page, k) => shoot(page, strided(keys.length, k, shards))));
    const shots = new Map();
    for (const part of parts) for (const [i, buffer] of part) shots.set(keys[i], buffer);
    if (shots.size !== keys.length) throw new Error(`${pagePath(id)}: ${shots.size} of ${keys.length} cells screenshot (the page changed while it was read?)`);
    return { keys, shots, warnings };
  } finally {
    await Promise.all(pages.map((page) => page.close()));
  }
}

/**
 * Compare one component's two sides, write the images of what differs, return its result.
 * A cell that differs by few pixels (at most RETRY_MAX_PIXELS) is looked at again, on both sides, up to
 * `opts.retries` times: Chromium's anti-aliasing varies by a pixel or two between two captures of the same
 * cell, a real change does not, so the cell is changed only if it differs every time. `again(keys)` gives
 * { base, head }: the Maps of the new screenshots of those cells.
 */
async function compareComponent(id, reason, base, head, reportDir, again) {
  const dir = path.join(reportDir, 'images', id);
  const write = (key, kind, buffer) => {
    if (!buffer) return null;
    fs.mkdirSync(dir, { recursive: true });
    const file = `${imageName(key)}-${kind}.png`;
    fs.writeFileSync(path.join(dir, file), buffer);
    return `images/${id}/${file}`;
  };
  const baseShots = base?.shots ?? new Map();
  const headShots = head?.shots ?? new Map();
  const status = componentResult(id, { base, head }).status;
  const compareKeys = status === 'compared' ? [...headShots.keys()].filter((k) => baseShots.has(k)) : [];

  /** { a, b, cmp } of a cell, or null when both sides are the same (or both empty). An empty cell against a drawn one is a change. */
  const look = (a, b) => {
    if (!a && !b) return null;
    if (!a || !b) return { a, b, cmp: { changed: true, diffPixels: 1, ratio: 1, sizeChanged: true, baseSize: { width: 0, height: 0 }, headSize: { width: 0, height: 0 }, diff: null } };
    if (a.equals(b)) return null;
    const cmp = compareImages(a, b, { threshold: opts.threshold, tolerance: opts.tolerance, includeAA: opts.includeAA });
    return cmp.changed ? { a, b, cmp } : null;
  };
  let found = new Map();
  for (const key of compareKeys) {
    const x = look(baseShots.get(key), headShots.get(key));
    if (x) found.set(key, { ...x, looks: 1 });
  }
  let dismissed = 0;
  let attempted = 0;
  if (again) {
    for (let attempt = 1; attempt <= opts.retries; attempt++) {
      const doubtful = new Set([...found].filter(([, x]) => x.cmp.diffPixels <= RETRY_MAX_PIXELS).map(([key]) => key));
      if (doubtful.size === 0) break;
      if (attempt === 1) attempted = doubtful.size;
      const second = await again(doubtful);
      for (const key of doubtful) {
        const x = look(second.base.get(key), second.head.get(key));
        if (x) found.set(key, { ...x, looks: attempt + 1 });
        else { found.delete(key); dismissed++; }
      }
    }
  }
  const changed = [...found].map(([key, { a, b, cmp, looks }]) => ({
    key, diffPixels: cmp.diffPixels, ratio: Number(cmp.ratio.toFixed(6)), sizeChanged: cmp.sizeChanged, baseSize: cmp.baseSize, headSize: cmp.headSize, looks,
    images: { base: write(key, 'base', a), head: write(key, 'head', b), diff: write(key, 'diff', cmp.diff) },
  }));
  const final = componentResult(id, { base, head, changed });
  const addedImages = {};
  const removedImages = {};
  for (const key of final.added) addedImages[key] = write(key, 'head', headShots.get(key));
  for (const key of final.removed) removedImages[key] = write(key, 'base', baseShots.get(key));
  return { ...final, reason, retry: { attempted, dismissedAsNoise: dismissed }, addedImages, removedImages, warnings: [...(base?.warnings ?? []).map((w) => `base: ${w}`), ...(head?.warnings ?? []).map((w) => `head: ${w}`)] };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  if (opts.clean) {
    acquireLock();
    removeBaseWorktree();
    fs.rmSync(WORK, { recursive: true, force: true });
    console.log(`Removed ${path.relative(root, WORK)}.`);
    return 0;
  }

  acquireLock();
  const base = resolveBase();
  const head = { branch: tryGit('rev-parse', '--abbrev-ref', 'HEAD') ?? 'HEAD', sha: tryGit('rev-parse', 'HEAD') ?? '', dirty: Boolean(tryGit('status', '--porcelain')) };
  console.log(`Base: ${base.ref} @ ${base.sha.slice(0, 10)} (${base.why})`);
  console.log(`Head: ${head.branch} @ ${head.sha.slice(0, 10)}${head.dirty ? ' + working tree' : ''}`);

  // Which components -------------------------------------------------------
  const ctx = loadContext(root, (file) => tryGit('show', `${base.sha}:${file}`));
  let affected;
  if (opts.components) {
    const unknown = opts.components.filter((c) => !ctx.ids.includes(c));
    if (unknown.length) fail(`Unknown component(s): ${unknown.join(', ')}. Known: ${ctx.ids.join(', ')}`, 2);
    affected = new Map(opts.components.map((c) => [c, '--components']));
  } else if (opts.all) {
    affected = new Map(ctx.ids.map((c) => [c, '--all']));
  } else {
    const changed = changedFiles(root, base.sha);
    ({ affected } = selectAffected(changed, ctx));
    console.log(`${changed.length} file(s) changed since the base.`);
  }
  if (affected.size === 0) {
    console.log('No change can alter how a component is drawn: nothing to compare.');
    return 0;
  }
  console.log(`\nComponents to compare (${affected.size}):`);
  const width = Math.max(...[...affected.keys()].map((k) => k.length));
  for (const [id, why] of affected) console.log(`  ${id.padEnd(width)}  ${why}`);
  console.log('');

  // Chromium ---------------------------------------------------------------
  let chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    fail('Playwright is not installed: run pnpm install.', 2);
  }
  if (!fs.existsSync(chromium.executablePath())) fail('Chromium for Playwright is not installed. Run:\n  pnpm exec playwright install chromium', 2);

  // Builds -----------------------------------------------------------------
  const headDist = opts.headDist ?? DOCS_DIST;
  if (opts.skipBuild) {
    if (!fs.existsSync(headDist)) fail(`--skip-build needs a built site: ${path.relative(root, headDist)} does not exist.`, 2);
    console.log(`Head build: reusing ${path.relative(root, headDist)}`);
  } else {
    await stage('Head build', () => buildSite(root));
  }
  // The head build is served from a copy, taken now: another build of the site (a dev session, another agent) may rewrite apps/docs/dist meanwhile.
  const headCopy = path.join(WORK, 'head-dist');
  fs.rmSync(headCopy, { recursive: true, force: true });
  fs.cpSync(headDist, headCopy, { recursive: true });
  const baseBuild = fs.existsSync(path.join(CACHE, base.sha, 'dist')) && !opts.noCache
    ? (console.log(`Base build: cached (${base.sha.slice(0, 10)})`), buildBase(base.sha))
    : await stage('Base build', () => buildBase(base.sha));

  // Screenshots ------------------------------------------------------------
  const servers = [await serveDirectory(baseBuild.dist), await serveDirectory(headCopy)];
  const [baseServer, headServer] = servers;
  const browser = await chromium.launch();
  const contextOptions = { viewport: opts.viewport, deviceScaleFactor: 1, reducedMotion: 'reduce', colorScheme: 'light', locale: 'en-US', timezoneId: 'UTC', serviceWorkers: 'block' };
  const baseContext = await browser.newContext(contextOptions);
  const headContext = await browser.newContext(contextOptions);
  fs.rmSync(REPORT, { recursive: true, force: true });
  fs.mkdirSync(REPORT, { recursive: true });

  const results = [];
  const errors = [];
  try {
    await stage('Screenshots', async () => {
      for (const [id, reason] of affected) {
        const t0 = Date.now();
        try {
          const [b, h] = await Promise.all([capture(baseContext, baseServer.url, id), capture(headContext, headServer.url, id)]);
          const again = b && h ? async (wanted) => {
            const [rb, rh] = await Promise.all([recapture(baseContext, baseServer.url, id, b.keys, wanted), recapture(headContext, headServer.url, id, h.keys, wanted)]);
            return { base: rb, head: rh };
          } : null;
          const r = await compareComponent(id, reason, b, h, REPORT, again);
          results.push(r);
          const c = r.counts;
          const differs = c.changed + c.added + c.removed > 0 || r.status === 'page-removed' || r.status === 'no-page';
          const line = {
            compared: differs ? `${c.changed} changed, ${c.added} added, ${c.removed} removed, ${c.unchanged} unchanged` : `${c.unchanged} cell(s) identical`,
            'page-added': `no matrix page at base: nothing to compare (${r.headCells} cell(s) at head)`,
            'page-removed': 'matrix page only in base',
            'no-page': 'no matrix page on either side',
          }[r.status];
          console.log(`\n  ${differs ? '✗' : r.status === 'page-added' ? '-' : '✓'} ${id}: ${line} [${((Date.now() - t0) / 1000).toFixed(1)}s]`);
          for (const w of r.warnings) console.log(`      warning: ${w.length > 400 ? `${w.slice(0, 400)}…` : w}`);
        } catch (e) {
          errors.push(`${id}: ${e.message}`);
          console.log(`\n  ! ${id}: ${e.message}`);
        }
      }
    });
  } finally {
    await browser.close();
    await Promise.all(servers.map((s) => s.close()));
  }

  // Report -----------------------------------------------------------------
  results.sort((a, b) => (a.id < b.id ? -1 : 1));
  const { totals, exitCode, nothingCompared } = summarize(results, errors);
  const summary = {
    generatedAt: new Date().toISOString(),
    base, head, exitCode, nothingCompared, totals, errors,
    options: { retries: opts.retries, includeAA: opts.includeAA, threshold: opts.threshold, tolerance: opts.tolerance, viewport: opts.viewport, jobs: opts.jobs },
    timings,
    components: results,
  };
  fs.writeFileSync(path.join(REPORT, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
  fs.writeFileSync(path.join(REPORT, 'index.html'), renderReport(summary));

  console.log(`\n${totals.unchanged} unchanged, ${totals.changed} changed, ${totals.added} added, ${totals.removed} removed cell(s) in ${results.length} component(s)`
    + `${totals.pagesRemoved ? `, ${totals.pagesRemoved} matrix page(s) removed` : ''}${totals.pagesWithoutBase ? `, ${totals.pagesWithoutBase} component(s) with no matrix page at base (nothing to compare)` : ''}${totals.pagesOnNeitherSide ? `, ${totals.pagesOnNeitherSide} component(s) without a matrix page` : ''}${errors.length ? `, ${errors.length} error(s)` : ''}.`);
  if (nothingCompared) console.log(`Nothing compared: ${totals.pagesWithoutBase} component(s) have no matrix page at the base (${base.ref} @ ${base.sha.slice(0, 10)}), so there is nothing to compare them with. Exit 0 says nothing about their rendering: run it again once the base has the page.`);
  const reportFile = path.join(REPORT, 'index.html');
  console.log(`Report: ${reportFile}`);
  if (opts.open) {
    const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
    spawn(opener, [reportFile], { detached: true, stdio: 'ignore', shell: process.platform === 'win32' }).unref();
  }
  return exitCode;
}

main().then((code) => process.exit(code), (e) => {
  console.error(e?.message ?? e);
  process.exit(2);
});
