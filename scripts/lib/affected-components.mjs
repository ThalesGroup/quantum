/**
 * Which components can render differently between two states of the repository, read from the
 * files that changed (scripts/visual-regression.mjs, `pnpm visual`). A dedicated, deliberately
 * wide selection (an unselected component is never checked, a selected one that did not change is
 * only slower): it follows the same links as the LINKS table of scripts/impact.mjs for what
 * renders (a component's four artifacts, a token and the components aliasing it, a mirror and its
 * original, the foundations and shared helpers) and ignores what only documents.
 * Zero-dependency; the disk reads live in `loadContext`, the rest is pure and unit tested.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadAll, flatten, collectAliases } from './dtcg.mjs';
import { fillsOf } from './backdrop.mjs';
import { aliasChain } from './token-map.mjs';
import { MIRRORS } from './mirrors.mjs';
import { PATHS, FILES } from './paths.mjs';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const under = (dir, rest) => new RegExp(`^${esc(dir)}/${rest}`);
const ID = '([a-z0-9-]+)';

/** Files owned by one component: its spec, its tokens, anything of its web implementation. */
const COMPONENT_FILES = [
  [under(`${PATHS.specs}/components`, `${ID}\\.spec\\.json$`), 'spec changed'],
  [under(`${PATHS.tokensSrc}/components`, `${ID}\\.tokens\\.json$`), 'component tokens changed'],
  [under(`${PATHS.web}/components`, `${ID}/.+`), 'web CSS or template changed'],
];

/**
 * Files that can change every component. The first match decides the reason.
 * The matrix page and the site around it (apps/docs/src) draw every cell; the token build, the
 * token configuration and the shared web files reach every component.
 */
export const GLOBAL_FILES = [
  [under(PATHS.docsSrc, '.+'), 'the docs site changed (matrix page, layout, library or stylesheet)'],
  [new RegExp(`^${esc(PATHS.docs)}/(astro\\.config\\.mjs|integrations/.+)$`), 'the docs site build configuration changed'],
  [new RegExp(`^${esc(PATHS.tokens)}/tokens\\.config\\.json$`), 'tokens.config.json changed'],
  [/^scripts\/(build-tokens\.mjs|lib\/dtcg\.mjs)$/, 'the token build changed'],
  [under(PATHS.web, '(?!components/).+'), 'a foundation or a shared file of the web implementation changed'],
  [new RegExp(`^${esc(FILES.platformsRegistry)}$`), 'the platform registry changed (the site reads it)'],
  [new RegExp(`^(pnpm-lock\\.yaml|package\\.json|${esc(PATHS.docs)}/package\\.json|${esc(PATHS.tokens)}/package\\.json|${esc(PATHS.components)}/package\\.json)$`), 'the dependencies of the build changed'],
];

/** The code files of the docs site, whose imports reach outside it. */
const CODE = /\.(ts|mts|cts|js|mjs|cjs|astro)$/;

/** The relative specifiers a source file imports (`import … from`, `export … from`, `import '…'`, `import('…')`). */
export function importSpecifiers(source) {
  return [...source.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1].split('?')[0]).filter((s) => s.startsWith('.'));
}

/**
 * The files outside `apps/docs/src` that the site's source imports, transitively (scripts/lib/*.mjs
 * the matrix is computed with, the paths map, the all-pairs set …): scanned, never listed by hand.
 * Repository-relative paths.
 */
export function siteDependencies(root) {
  const exts = ['', '.ts', '.mjs', '.js', '.astro', '.json', '/index.ts', '/index.mjs', '/index.js'];
  const resolve = (from, spec) => {
    const base = path.resolve(path.dirname(from), spec);
    return exts.map((e) => base + e).find((f) => fs.existsSync(f) && fs.statSync(f).isFile()) ?? null;
  };
  const start = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (CODE.test(e.name)) start.push(full);
    }
  };
  const src = path.join(root, PATHS.docsSrc);
  if (fs.existsSync(src)) walk(src);
  const seen = new Set(start);
  const deps = new Set();
  const queue = [...start];
  while (queue.length) {
    const file = queue.pop();
    for (const spec of importSpecifiers(fs.readFileSync(file, 'utf8'))) {
      const target = resolve(file, spec);
      if (!target || seen.has(target)) continue;
      seen.add(target);
      deps.add(path.relative(root, target).split(path.sep).join('/'));
      if (CODE.test(target)) queue.push(target);
    }
  }
  return new Set([...deps].filter((f) => !f.startsWith(`${PATHS.docsSrc}/`)));
}

/** Token files whose changed paths select the components aliasing them. Platform overlays other than web never render on the web. */
export const TOKEN_FILES = [
  [under(PATHS.tokensSrc, '(?:additions/)?(?:raw|semantic)/.+\\.json$'), 'tier'],
  [under(PATHS.tokensSrc, '(?:additions/)?modes/[a-z0-9-]+/.+\\.json$'), 'mode'],
  [under(PATHS.tokensSrc, 'platforms/web/.+\\.json$'), 'platform'],
];
const IGNORED_TOKEN_FILES = [under(PATHS.tokensSrc, 'platforms/(?!web/).+')];

/** Token paths whose value or type differs between two texts of one token file (null: the file does not exist on that side). */
export function changedTokenPaths(beforeText, afterText) {
  const read = (text) => {
    if (text == null) return new Map();
    try {
      return new Map(flatten(JSON.parse(text)).map((t) => [t.path, JSON.stringify([t.type, t.value])]));
    } catch {
      return null;
    }
  };
  const before = read(beforeText);
  const after = read(afterText);
  if (!before || !after) return null; // unreadable: the caller treats every token of the file as changed
  const out = [];
  for (const [p, v] of after) if (before.get(p) !== v) out.push(p);
  for (const p of before.keys()) if (!after.has(p)) out.push(p);
  return out.sort();
}

/** Component ids (first path segment) whose tokens depend, directly or through aliases, on one of `paths`. */
export function componentsUsingPaths(tokens, paths) {
  const readers = new Map(); // path -> tokens that alias it
  for (const t of tokens) for (const r of t.references ?? []) {
    if (!readers.has(r)) readers.set(r, []);
    readers.get(r).push(t);
  }
  const seen = new Set(paths);
  const queue = [...paths];
  const ids = new Set();
  while (queue.length) {
    for (const t of readers.get(queue.pop()) ?? []) {
      if (t.tier === 'component') ids.add(t.segments[0]);
      if (!seen.has(t.path)) { seen.add(t.path); queue.push(t.path); }
    }
  }
  return [...ids].sort();
}

/**
 * The alias graph of the tokens as a list of readers for `componentsUsingPaths`: the three tiers, plus the
 * tokens of every mode overlay and of the overlays of `platforms` (the web one by default: the others never
 * render on the web), each a reader of the paths it aliases, so a raw token only a mode aliases still reaches
 * the components reading the token it overrides. `extra`: [{ path, references }] more readers.
 */
export function tokenGraph(index, platforms = ['web'], extra = []) {
  const overlay = (tokens, tier) => tokens.map((t) => ({ path: t.path, segments: t.segments, tier, references: collectAliases(t.value) }));
  return [
    ...index.all,
    ...(index.modes ?? []).flatMap((m) => overlay(m.tokens, 'overlay')),
    ...(index.platforms ?? []).filter((p) => platforms.includes(p.id)).flatMap((p) => overlay(p.tokens, 'overlay')),
    ...extra,
  ];
}

/**
 * The components that render another one: `usedBy` maps a component id to the ids that draw it
 * (an anatomy part that is the component, a template importing its template, a mirror of it).
 */
export function usedByMap(specs, templateImports, mirrors = MIRRORS) {
  const usedBy = new Map();
  const add = (id, by, why) => {
    if (id === by) return;
    if (!usedBy.has(id)) usedBy.set(id, new Map());
    if (!usedBy.get(id).has(by)) usedBy.get(id).set(by, why);
  };
  for (const s of specs) for (const part of s.anatomy ?? []) if (part.component) add(part.component, s.id, `has ${part.component} as a part`);
  for (const [by, ids] of Object.entries(templateImports)) for (const id of ids) add(id, by, `imports the ${id} template`);
  for (const m of mirrors) add(m.of, m.component, `renders the same as ${m.of}`);
  return usedBy;
}

/**
 * The components affected by `changed` (repository-relative files).
 * ctx: { ids: every component id, siteDependencies: files the docs site imports (siteDependencies), tokenPaths(file) -> changed token paths of a token file (null: all of
 * its tokens), componentsUsing(paths) -> ids, usedBy: usedByMap }.
 * Returns { affected: Map(id -> one reason), ignored: [files linked to no component] }; ids come in id order.
 */
export function selectAffected(changed, ctx) {
  const reasons = new Map();
  const set = (id, reason) => { if (!reasons.has(id)) reasons.set(id, reason); };
  const ignored = [];
  let global = null;
  const tokenReasons = new Map();

  for (const file of [...changed].sort()) {
    const own = COMPONENT_FILES.map(([re, why]) => [file.match(re), why]).find(([m]) => m);
    if (own) { set(own[0][1], own[1] === 'web CSS or template changed' ? `${own[1]} (${path.posix.basename(file)})` : own[1]); continue; }
    const g = GLOBAL_FILES.find(([re]) => re.test(file));
    if (g) { global ??= `${g[1]}: ${file}`; continue; }
    if (ctx.siteDependencies?.has(file)) { global ??= `a file the docs site imports changed: ${file}`; continue; }
    const tokenFile = TOKEN_FILES.find(([re]) => re.test(file));
    if (tokenFile) {
      const paths = ctx.tokenPaths(file);
      for (const id of ctx.componentsUsing(paths)) if (!tokenReasons.has(id)) tokenReasons.set(id, `its tokens alias ${paths.length === 1 ? paths[0] : `${paths[0]} and ${paths.length - 1} more`}, changed in ${file}`);
      continue;
    }
    if (IGNORED_TOKEN_FILES.some((re) => re.test(file))) { ignored.push(file); continue; }
    if (under(PATHS.tokensSrc, '.+').test(file)) { global ??= `an unrecognised token source changed: ${file}`; continue; }
    ignored.push(file);
  }
  for (const [id, why] of tokenReasons) set(id, why);

  // What draws a selected component is selected with it, whatever draws that in turn.
  const queue = [...reasons.keys()];
  while (queue.length) {
    const id = queue.shift();
    for (const [by, why] of ctx.usedBy.get(id) ?? []) {
      if (reasons.has(by)) continue;
      reasons.set(by, `${why}, which changed`);
      queue.push(by);
    }
  }
  if (global) for (const id of ctx.ids) set(id, global);

  const affected = new Map([...reasons].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  return { affected, ignored };
}

/**
 * Read the repository: every component id, the token graph, the template imports and the mirrors.
 * `readBase(file)` gives the text of a file at the base commit (null: absent there).
 */
export function loadContext(root, readBase) {
  const specsDir = path.join(root, PATHS.specs, 'components');
  const specs = fs.readdirSync(specsDir).filter((f) => f.endsWith('.spec.json')).map((f) => JSON.parse(fs.readFileSync(path.join(specsDir, f), 'utf8')));
  const ids = specs.map((s) => s.id).sort();
  const templateImports = {};
  for (const id of ids) {
    const file = path.join(root, PATHS.web, 'components', id, `${id}.template.mjs`);
    if (!fs.existsSync(file)) continue;
    const imports = [...fs.readFileSync(file, 'utf8').matchAll(/from\s+'\.\.\/([a-z0-9-]+)\/\1\.template\.mjs'/g)].map((m) => m[1]);
    if (imports.length) templateImports[id] = imports;
  }
  let index = null;
  const tokens = () => (index ??= loadAll(path.join(root, PATHS.tokens)));
  let graph = null;
  // A component drawn on a fill it does not alias (the Icon on `global.bg.accent.*.default`, scripts/lib/backdrop.mjs) reads that fill too.
  const backdropReaders = () => {
    const byPath = tokens().byPath;
    return ids.flatMap((id) => {
      const rows = tokens().all.filter((t) => t.tier === 'component' && t.segments[0] === id)
        .map((t) => ({ path: t.path, semantic: aliasChain(t.path, byPath).find((l) => l.tier === 'semantic')?.path ?? null }));
      const fills = [...new Set(Object.values(fillsOf(rows)))];
      return fills.length ? [{ path: `${id}#backdrop`, segments: [id], tier: 'component', references: fills }] : [];
    });
  };
  const readHead = (file) => (fs.existsSync(path.join(root, file)) ? fs.readFileSync(path.join(root, file), 'utf8') : null);
  return {
    ids,
    siteDependencies: siteDependencies(root),
    usedBy: usedByMap(specs, templateImports),
    tokenPaths(file) {
      const paths = changedTokenPaths(readBase(file), readHead(file));
      if (paths) return paths;
      return tokens().all.map((t) => t.path); // unreadable file: every token counts as changed
    },
    componentsUsing: (paths) => componentsUsingPaths((graph ??= tokenGraph(tokens(), ['web'], backdropReaders())), paths),
  };
}

/**
 * The changed files among `files` (paths from `git diff` or untracked): a file that exists on disk with the
 * content the base has is not a change (a file untracked in the working tree but present in a base made from it
 * shows as deleted in `git diff`). `blobAtBase(file)` and `blobOnDisk(file)` give the git blob ids (null: absent).
 */
export function withoutUnchanged(files, blobAtBase, blobOnDisk) {
  return files.filter((f) => {
    const onDisk = blobOnDisk(f);
    return onDisk === null || onDisk !== blobAtBase(f);
  });
}

/** Files changed between `base` and the working tree (committed, staged, unstaged and untracked, ignored files left out). */
export function changedFiles(root, base) {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const lines = (s) => s.split('\n').filter(Boolean);
  const blobAtBase = (file) => { try { return git('rev-parse', `${base}:${file}`); } catch { return null; } };
  const blobOnDisk = (file) => (fs.existsSync(path.join(root, file)) ? git('hash-object', '--', file) : null);
  return withoutUnchanged([...new Set([...lines(git('diff', '--name-only', '--no-renames', base)), ...lines(git('ls-files', '--others', '--exclude-standard'))])].sort(), blobAtBase, blobOnDisk);
}
