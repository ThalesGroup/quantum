#!/usr/bin/env node
/**
 * The Figma library export -> packages/tokens/src/: the design tokens of the Figma library,
 * recreated as clean DTCG.
 *
 *   node scripts/figma-library.mjs            report how the token sources diverge from the export
 *   node scripts/figma-library.mjs --write    (re)write the files listed in COLLECTIONS
 *
 * The export lives in raw_content/ at the repository root, a local copy of the private Figma library
 * that git ignores: it is never committed, and without it this script and its tests skip. It is
 * read-only reference material: nothing else reads it. The tokens recreated from
 * it keep its paths, values and alias structure, errors included; only what a DTCG path, a CSS
 * variable or a code generator cannot carry is changed (NAME RULES below). Everything the system
 * adds on top lives in src/additions/ and src/platforms/, never in these files.
 *
 * --write is the starting point, not a sync: once the tokens evolve, writing again would undo
 * that evolution. The report mode is the lasting use: it lists every path added, removed or
 * changed since the export, so the origin of any token stays answerable.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PATHS } from './lib/paths.mjs';
import { COLOR_DECIMALS } from './lib/dtcg.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, PATHS.rawContent);
/** Whether the local export is there (it is never committed). */
export const available = fs.existsSync(SRC);
const out = (file) => `${PATHS.tokensSrc}/${file}`;

/**
 * One entry per Figma library collection (and mode): where its tokens go, and the file's
 * description (`about`), which says what the file holds and never where it came from: the
 * tokens are the source of truth (packages/tokens/AGENTS.md "Rules").
 */
export const COLLECTIONS = [
  { set: 'Colors / Base', file: 'Colors _ Base/Mode 1.tokens.json', out: out('raw/colors-base.tokens.json'), about: 'The raw color palettes: hidden primitives, which only semantic tokens alias.' },
  { set: 'Colors / Palette Switch', file: 'Colors _ Palette Switch/Ash.tokens.json', out: out('raw/palette-switch.tokens.json'), about: 'The palette switch: the neutral ramp the mapped roles read, here the Ash palette, the default. The Slate palette has no tokens yet.' },
  { set: 'Dimension', file: 'Dimension/Mode 1.tokens.json', out: out('semantic/dimension.tokens.json'), about: 'The dimension scales: space, size, corner radius and stroke width.' },
  { set: 'Effect', file: 'Effect/Mode 1.tokens.json', out: out('semantic/effect.tokens.json'), about: 'The effect scales: opacity, blur and drop shadow.' },
  { set: 'Typography', file: 'Typography/Mode 1.tokens.json', out: out('semantic/typography.tokens.json'), about: 'The typography scales: the heading, body and mono families, their sizes and weights.' },
  { set: 'Colors / Mapped', file: 'Colors _ Mapped/light.tokens.json', out: out('semantic/colors-mapped.tokens.json'), about: 'The mapped color roles components and the site paint with. Light mode: the default mode.' },
  { set: 'Colors / Mapped', file: 'Colors _ Mapped/dark.tokens.json', out: out('modes/dark/colors-mapped.tokens.json'), about: 'The mapped color roles in dark mode: only the tokens whose value differs from the light mode.', overlayOf: 'Colors _ Mapped/light.tokens.json' },
];

// ---------------------------------------------------------------------------
// NAME RULES
// ---------------------------------------------------------------------------

/**
 * A Figma library key made valid: no emoji or other non-ASCII marker, camelCase, spaces and `&`
 * (which a CSS variable cannot carry) become kebab-case, lowercase: `AI` -> `ai`, `semiBold` ->
 * `semi-bold`. The library's names are valid as they are today, so this only guards against a
 * new name that is not. A misspelled name is kept: the library corrects it, not this script.
 */
export const validKey = (key) =>
  String(key)
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/&/g, ' and ')
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/\s+/g, '-')
    .toLowerCase();

/**
 * A path is its keys made valid. The build joins segments with `-` for the CSS variable, so two
 * paths that differ only by a `.` against a `-` would collide (the test "every CSS variable
 * distinct" guards it); the library has none today (Base `brand.identity.<group>.*` and Mapped
 * `brand-identity.logo.*` differ by their next segment).
 */
export const validPath = (segments) => segments.map(validKey).join('.');

/** A Figma variable name (`neutral/light/ash/25`) or an alias body (`global.bg.base.neutral.1`). */
const validName = (name) => validPath(name.split(/[/.]/));

// ---------------------------------------------------------------------------
// VALUE RULES
// ---------------------------------------------------------------------------

/** Figma stores every length as a unitless float32 number: the dimension groups get px, rounded. */
const DIMENSION_GROUPS = new Set(['space', 'size', 'corner-radius', 'stroke-width', 'blur']);
const round = (n, digits = 4) => Number(Number(n).toFixed(digits));

/**
 * A color without float32 noise (`0.10000000149011612` is Figma's 10 %): sRGB components rounded to
 * five decimals, the fewest that keep every hex (four turn `ai.300` from `#A2C3F0` into `#A2C3EF`),
 * alpha to four. `pnpm tokens:build` refuses a color with more decimals or a hex its components
 * do not give (`checkColors` in scripts/lib/dtcg.mjs).
 */
export function roundColor(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.components)) return value;
  const out = { ...value, components: value.components.map((c) => (typeof c === 'number' ? round(c, COLOR_DECIMALS.components) : c)) };
  if (typeof value.alpha === 'number') out.alpha = round(value.alpha, COLOR_DECIMALS.alpha);
  return out;
}

export function convert(token, segments, known) {
  const ext = token.$extensions ?? {};
  const alias = ext['com.figma.aliasData'];
  // A color made of a color variable and an opacity variable, both as alias references.
  const composed = ext['com.figma.composedColor'];
  const p = validPath(segments);
  const out = {};
  let type = token.$type;
  let value = token.$value;
  const notes = [];

  if (type === 'number' && DIMENSION_GROUPS.has(p.split('.')[0])) {
    type = 'dimension';
    value = { value: round(value), unit: 'px' };
  } else if (type === 'number' && p.startsWith('opacity.')) {
    value = round(value / 100);
    notes.push(`${token.$value} %`);
  } else if (type === 'number' && /^(heading|body|mono)\.size\./.test(p)) {
    type = 'dimension';
    value = { value: round(value), unit: 'px' };
  } else if (type === 'number' && /^(heading|body|mono)\.weight\./.test(p)) {
    type = 'fontWeight';
  } else if (type === 'string' && /^(heading|body|mono)\.family$/.test(p)) {
    type = 'fontFamily';
  } else if (type === 'color') {
    value = roundColor(value);
  }

  if (typeof value === 'string' && /^\{.+\}$/.test(value)) {
    value = `{${validName(value.slice(1, -1))}}`;
  } else if (alias) {
    const target = validName(alias.targetVariableName);
    if (known.has(target)) value = `{${target}}`;
    else notes.push(`Literal value: its alias, ${alias.targetVariableSetName}: ${alias.targetVariableName}, has no token`);
  } else if (composed?.color && composed?.opacity) {
    const name = (ref) => validName(String(ref).replace(/^\{|\}$/g, ''));
    notes.push(`${name(composed.color)} at ${name(composed.opacity)}, written as the resulting color (DTCG cannot compose two tokens)`);
  }

  if (type) out.$type = type;
  out.$value = value;
  const description = [token.$description, ...notes].filter(Boolean).join('. ');
  if (description) out.$description = description;
  return [p, out];
}

// ---------------------------------------------------------------------------
// Reading and writing
// ---------------------------------------------------------------------------

const read = (file) => JSON.parse(fs.readFileSync(path.join(SRC, file), 'utf8'));

/**
 * Whether two values are the same. A color is its hex and its alpha: the export writes its
 * components from the hex at four decimals, the tokens keep Figma's own values at five.
 */
const sameValue = (a, b) => {
  const key = (v) => (v && typeof v === 'object' && 'hex' in v ? `${String(v.hex).toUpperCase()}@${round(v.alpha ?? 1)}` : JSON.stringify(v));
  return key(a) === key(b);
};

function flatten(tree, prefix = [], acc = []) {
  for (const [k, v] of Object.entries(tree)) {
    if (k.startsWith('$') || !v || typeof v !== 'object') continue;
    if ('$value' in v) acc.push([[...prefix, k], v]);
    else flatten(v, [...prefix, k], acc);
  }
  return acc;
}

/** Every path the Figma library defines, made valid: alias targets are checked against it. */
export function knownPaths() {
  return new Set(COLLECTIONS.flatMap((c) => flatten(read(c.file)).map(([s]) => validPath(s))));
}

/** The recreated tokens of one collection: [[path, token], ...] in the export order. */
export function recreate(collection, known = knownPaths()) {
  const tokens = flatten(read(collection.file)).map(([s, t]) => convert(t, s, known));
  if (!collection.overlayOf) return tokens;
  const base = new Map(flatten(read(collection.overlayOf)).map(([s, t]) => convert(t, s, known)));
  return tokens.filter(([p, t]) => !sameValue(t.$value, base.get(p)?.$value));
}

function nest(entries) {
  const root = {};
  for (const [p, token] of entries) {
    const segs = p.split('.');
    let node = root;
    for (const s of segs.slice(0, -1)) node = node[s] ??= {};
    node[segs.at(-1)] = token;
  }
  return root;
}

/** JSON with one token per line, so a file reads like a table. */
function format(node, indent = '') {
  const inner = indent + '  ';
  const entries = Object.entries(node).map(([k, v]) => {
    const isToken = v && typeof v === 'object' && '$value' in v;
    return `${inner}${JSON.stringify(k)}: ${isToken || typeof v !== 'object' ? JSON.stringify(v) : format(v, inner)}`;
  });
  return `{\n${entries.join(',\n')}\n${indent}}`;
}

function write() {
  const known = knownPaths();
  for (const c of COLLECTIONS) {
    const entries = recreate(c, known);
    const doc = { $description: c.about, ...nest(entries) };
    fs.mkdirSync(path.dirname(path.join(ROOT, c.out)), { recursive: true });
    fs.writeFileSync(path.join(ROOT, c.out), format(doc) + '\n');
    console.log(`${c.out}: ${entries.length} tokens`);
  }
}

function report() {
  const known = knownPaths();
  let diverged = 0;
  for (const c of COLLECTIONS) {
    const want = new Map(recreate(c, known));
    const file = path.join(ROOT, c.out);
    const have = new Map(fs.existsSync(file) ? flatten(JSON.parse(fs.readFileSync(file, 'utf8'))).map(([s, t]) => [s.join('.'), t]) : []);
    const lines = [];
    for (const [p, t] of want) {
      if (!have.has(p)) lines.push(`  - ${p} (removed)`);
      else if (!sameValue(have.get(p).$value, t.$value)) lines.push(`  ~ ${p}: ${JSON.stringify(t.$value)} -> ${JSON.stringify(have.get(p).$value)}`);
    }
    for (const p of have.keys()) if (!want.has(p)) lines.push(`  + ${p} (added)`);
    diverged += lines.length;
    console.log(`${c.out}: ${lines.length ? `${lines.length} difference(s) from the export` : 'same as the export'}`);
    if (lines.length) console.log(lines.join('\n'));
  }
  console.log(diverged ? `\n${diverged} token(s) diverge from the export.` : '\nEvery recreated token still matches the export.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!available) {
    console.log(`No Figma library export in ${PATHS.rawContent}/ (it is local and never committed): nothing to compare.`);
    process.exit(0);
  }
  if (process.argv.includes('--write')) write();
  else report();
}
