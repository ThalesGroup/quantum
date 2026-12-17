import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changedTokenPaths, componentsUsingPaths, usedByMap, selectAffected, tokenGraph, importSpecifiers, siteDependencies, withoutUnchanged, changedFiles } from '../lib/affected-components.mjs';
import { indexTiers, tierFromTrees, modeFromTrees, platformFromTrees } from '../lib/dtcg.mjs';
import { loadContext } from '../lib/affected-components.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const tree = (o) => JSON.stringify(o);
const tok = (value, type = 'color') => ({ $type: type, $value: value });

const index = indexTiers({}, [
  tierFromTrees('raw', [{ blue: { 500: tok('#00f'), 600: tok('#00a') } }]),
  tierFromTrees('semantic', [{ text: { brand: tok('{blue.500}'), plain: tok('#111') }, border: { brand: tok('{text.brand}') } }]),
  tierFromTrees('component', [
    { button: { label: { color: tok('{text.brand}') } } },
    { badge: { container: { border: tok('{border.brand}') } } },
    { divider: { line: { color: tok('{text.plain}') } } },
  ]),
]);

const ids = ['badge', 'button', 'divider', 'dropdown', 'icon-button'];
const usedBy = usedByMap(
  [{ id: 'dropdown', anatomy: [{ id: 'trigger', component: 'button' }, { id: 'menu' }] }, { id: 'button', anatomy: [] }],
  { dropdown: ['button'] },
  [{ component: 'icon-button', of: 'button' }],
);
const ctx = (tokenPaths = () => []) => ({ ids, usedBy, tokenPaths, componentsUsing: (paths) => componentsUsingPaths(index.all, paths) });

test('changedTokenPaths: value, type, added and removed paths; descriptions alone change nothing', () => {
  const before = tree({ a: tok('#111'), b: tok('1px', 'dimension'), c: tok('#333') });
  const after = tree({ a: { ...tok('#111'), $description: 'prose' }, b: tok('2px', 'dimension'), d: tok('#444') });
  assert.deepEqual(changedTokenPaths(before, after), ['b', 'c', 'd']);
  assert.deepEqual(changedTokenPaths(null, tree({ a: tok('#111') })), ['a']);
  assert.deepEqual(changedTokenPaths(tree({ a: tok('#111') }), null), ['a']);
  assert.equal(changedTokenPaths('{', after), null);
});

test('componentsUsingPaths follows aliases through the tiers', () => {
  assert.deepEqual(componentsUsingPaths(index.all, ['blue.500']), ['badge', 'button']);
  assert.deepEqual(componentsUsingPaths(index.all, ['blue.600']), []);
  assert.deepEqual(componentsUsingPaths(index.all, ['text.plain']), ['divider']);
  assert.deepEqual(componentsUsingPaths(index.all, ['border.brand']), ['badge']);
});

test('usedByMap: anatomy parts, template imports and mirrors', () => {
  assert.deepEqual([...usedBy.get('button').keys()].sort(), ['dropdown', 'icon-button']);
  assert.equal(usedBy.get('button').get('dropdown'), 'has button as a part');
  assert.equal(usedBy.get('button').get('icon-button'), 'renders the same as button');
  assert.equal(usedBy.get('dropdown'), undefined);
});

test('a component artifact selects the component, and what draws it', () => {
  const { affected } = selectAffected(['packages/components/src/components/button/button.css'], ctx());
  assert.deepEqual([...affected.keys()], ['button', 'dropdown', 'icon-button']);
  assert.equal(affected.get('button'), 'web CSS or template changed (button.css)');
  assert.equal(affected.get('dropdown'), 'has button as a part, which changed');
  assert.equal(affected.get('icon-button'), 'renders the same as button, which changed');
  assert.deepEqual([...selectAffected(['packages/components/specs/components/badge.spec.json'], ctx()).affected], [['badge', 'spec changed']]);
  assert.deepEqual([...selectAffected(['packages/tokens/src/components/divider.tokens.json'], ctx()).affected], [['divider', 'component tokens changed']]);
});

test('a removed component is still selected, so its page shows as removed', () => {
  const { affected } = selectAffected(['packages/components/specs/components/gone.spec.json'], ctx());
  assert.deepEqual([...affected.keys()], ['gone']);
});

test('a semantic or raw token selects the components aliasing it, by the paths that changed', () => {
  const seen = [];
  const c = ctx((file) => { seen.push(file); return file.includes('raw') ? ['blue.500'] : ['text.plain']; });
  const raw = selectAffected(['packages/tokens/src/raw/colors-base.tokens.json'], c).affected;
  assert.deepEqual([...raw.keys()], ['badge', 'button', 'dropdown', 'icon-button']); // button's dependents follow
  assert.equal(raw.get('dropdown'), 'has button as a part, which changed');
  assert.match(raw.get('badge'), /alias blue\.500, changed in packages\/tokens\/src\/raw\/colors-base\.tokens\.json/);
  assert.deepEqual([...selectAffected(['packages/tokens/src/semantic/dimension.tokens.json'], c).affected.keys()], ['divider']);
  assert.deepEqual([...selectAffected(['packages/tokens/src/modes/dark/colors-mapped.tokens.json', 'packages/tokens/src/additions/semantic/color.tokens.json'], c).affected.keys()], ['divider']);
  assert.deepEqual([...selectAffected(['packages/tokens/src/platforms/web/x.tokens.json'], c).affected.keys()], ['divider']);
});

test('a token file whose paths did not change (descriptions only) selects nothing', () => {
  assert.equal(selectAffected(['packages/tokens/src/semantic/dimension.tokens.json'], ctx()).affected.size, 0);
});

test('platform overlays other than web never render on the web', () => {
  const { affected, ignored } = selectAffected(['packages/tokens/src/platforms/ios/dimension.tokens.json'], ctx(() => ['text.plain']));
  assert.equal(affected.size, 0);
  assert.deepEqual(ignored, ['packages/tokens/src/platforms/ios/dimension.tokens.json']);
});

test('foundations, shared web files, token build and the docs site select every component', () => {
  for (const file of ['packages/components/src/foundations/code.css', 'packages/components/src/fonts.css', 'packages/components/src/index.css', 'packages/components/src/lib/template-utils.mjs', 'packages/tokens/tokens.config.json', 'scripts/lib/dtcg.mjs', 'apps/docs/src/pages/components/[id]/matrix.astro', 'apps/docs/src/styles/site.css', 'apps/docs/astro.config.mjs', 'packages/tokens/src/unknown/x.json']) {
    assert.deepEqual([...selectAffected([file], ctx()).affected.keys()], ids, file);
  }
});

test('a direct reason wins over the reason of the whole selection', () => {
  const { affected } = selectAffected(['packages/components/specs/components/badge.spec.json', 'packages/components/src/fonts.css'], ctx());
  assert.equal(affected.get('badge'), 'spec changed');
  assert.match(affected.get('divider'), /^a foundation or a shared file/);
});

test('what only documents changes nothing', () => {
  const { affected, ignored } = selectAffected(['apps/docs/content/components/button.md', 'apps/docs/content/components/button.blueprint.json', 'packages/components/specs/foundations/color.spec.json', 'packages/figma/src/blueprints/button.mjs', 'scripts/impact.mjs', 'agents/impact.md'], ctx());
  assert.equal(affected.size, 0);
  assert.equal(ignored.length, 6);
});

test('the repository itself: dropdown renders the button, the icon button mirrors it', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const c = loadContext(root, () => null);
  assert.ok(c.ids.includes('button'));
  assert.deepEqual([...c.usedBy.get('button').keys()].sort(), ['dropdown', 'icon-button']);
  assert.ok(c.usedBy.get('text-field').has('textarea'));
  assert.ok(c.componentsUsing(['global.bg.accent.brand.default']).includes('button'));
});

test('the graph follows aliases of mode and web overlays, which only they use', () => {
  const idx = indexTiers({}, [
    tierFromTrees('raw', [{ blue: { 500: tok('#00f') }, 'dark-blue': { 900: tok('#003') }, 'ios-only': { 1: tok('#111') } }]),
    tierFromTrees('semantic', [{ bg: { base: tok('{blue.500}') } }]),
    tierFromTrees('component', [{ button: { container: { bg: tok('{bg.base}') } } }]),
  ]);
  idx.modes = [modeFromTrees('dark', [{ bg: { base: tok('{dark-blue.900}') } }])];
  idx.platforms = [platformFromTrees('web', [{ bg: { base: tok('{blue.500}') } }]), platformFromTrees('ios', [{ bg: { base: tok('{ios-only.1}') } }])];
  assert.deepEqual(componentsUsingPaths(idx.all, ['dark-blue.900']), [], 'the three tiers alone do not see it');
  assert.deepEqual(componentsUsingPaths(tokenGraph(idx), ['dark-blue.900']), ['button']);
  assert.deepEqual(componentsUsingPaths(tokenGraph(idx), ['ios-only.1']), [], 'other platforms never render on the web');
  assert.deepEqual(componentsUsingPaths(tokenGraph(idx, ['web', 'ios']), ['ios-only.1']), ['button']);
});

test('a fill a component is drawn on, which it does not alias, is a token it reads', () => {
  const backdrop = [{ path: 'icon#backdrop', segments: ['icon'], tier: 'component', references: ['global.bg.accent.brand.default'] }];
  const idx = indexTiers({}, [tierFromTrees('raw', [{ blue: { 500: tok('#00f') } }]), tierFromTrees('semantic', [{ global: { bg: { accent: { brand: { default: tok('{blue.500}') } } } } }]), tierFromTrees('component', [])]);
  assert.deepEqual(componentsUsingPaths(tokenGraph(idx, ['web'], backdrop), ['blue.500']), ['icon']);
});

test('importSpecifiers reads the relative imports of ts, mjs and astro sources', () => {
  const src = `import a from '../../../scripts/lib/a.mjs';\nimport '../x.css';\nexport { b } from "./b";\nconst c = await import('./c.mjs?raw');\nimport z from 'astro:content';\nimport d from 'shiki';`;
  assert.deepEqual(importSpecifiers(src), ['../../../scripts/lib/a.mjs', '../x.css', './b', './c.mjs']);
});

test('siteDependencies finds, by scanning, the scripts the docs site imports', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const deps = siteDependencies(root);
  for (const f of ['scripts/lib/backdrop.mjs', 'scripts/lib/token-map.mjs', 'scripts/lib/dtcg.mjs', 'scripts/lib/paths.mjs']) assert.ok(deps.has(f), f);
  assert.ok(![...deps].some((f) => f.startsWith('apps/docs/src/')));
});

test('a file the docs site imports, the platform registry and the dependencies select every component', () => {
  const withDeps = { ...ctx(), siteDependencies: new Set(['scripts/lib/backdrop.mjs']) };
  assert.deepEqual([...selectAffected(['scripts/lib/backdrop.mjs'], withDeps).affected.keys()], ids);
  assert.match(selectAffected(['scripts/lib/backdrop.mjs'], withDeps).affected.get('badge'), /a file the docs site imports changed/);
  assert.equal(selectAffected(['scripts/lib/a11y.mjs'], ctx()).affected.size, 0, 'unless the site does not import it');
  for (const file of ['packages/components/specs/platforms.json', 'pnpm-lock.yaml', 'package.json', 'apps/docs/package.json', 'packages/tokens/package.json', 'packages/components/package.json']) {
    assert.deepEqual([...selectAffected([file], ctx()).affected.keys()], ids, file);
  }
});

test('withoutUnchanged: a file on disk with the base content is not a change, a deleted or edited one is', () => {
  const base = { 'kept.txt': 'a', 'edited.txt': 'b', 'deleted.txt': 'c' };
  const disk = { 'kept.txt': 'a', 'edited.txt': 'B', 'new.txt': 'n' };
  const out = withoutUnchanged(['kept.txt', 'edited.txt', 'deleted.txt', 'new.txt'], (f) => base[f] ?? null, (f) => disk[f] ?? null);
  assert.deepEqual(out, ['edited.txt', 'deleted.txt', 'new.txt']);
});

test('changedFiles: untracked files a snapshot base already has are no change, whether git lists them as deleted or untracked', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quantum-changed-'));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: dir, encoding: 'utf8' }).trim();
  git('init', '-q');
  fs.writeFileSync(path.join(dir, 'tracked.txt'), 'one');
  git('add', '.');
  git('commit', '-q', '-m', 'first');
  // The base is a commit that also holds a file the working tree leaves untracked, and another one it does not hold.
  fs.writeFileSync(path.join(dir, 'untracked.txt'), 'same');
  const index = path.join(dir, '.git', 'snapshot-index');
  const env = { ...process.env, GIT_INDEX_FILE: index };
  execFileSync('git', ['read-tree', 'HEAD'], { cwd: dir, env });
  execFileSync('git', ['add', '-A'], { cwd: dir, env });
  const tree = execFileSync('git', ['write-tree'], { cwd: dir, env, encoding: 'utf8' }).trim();
  const base = git('commit-tree', tree, '-p', 'HEAD', '-m', 'snapshot');
  assert.deepEqual(changedFiles(dir, base), []);
  fs.writeFileSync(path.join(dir, 'untracked.txt'), 'edited');
  fs.writeFileSync(path.join(dir, 'brand-new.txt'), 'x');
  fs.writeFileSync(path.join(dir, 'tracked.txt'), 'two');
  assert.deepEqual(changedFiles(dir, base), ['brand-new.txt', 'tracked.txt', 'untracked.txt']);
  fs.rmSync(dir, { recursive: true, force: true });
});
