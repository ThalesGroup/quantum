import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validKey, validPath, COLLECTIONS, knownPaths, recreate, convert, roundColor, available } from '../figma-library.mjs';
import { colorProblems } from '../lib/dtcg.mjs';
import { PATHS } from '../lib/paths.mjs';

const byOut = (out) => COLLECTIONS.find((c) => c.out === out);
const tokens = (out) => new Map(recreate(byOut(`${PATHS.tokensSrc}/${out}`)));
/** The tests that read the export skip without it: it is local and never committed. */
const needsExport = { skip: !available && `no Figma library export in ${PATHS.rawContent}/` };

test('validKey only changes what a path or a CSS variable cannot carry', () => {
  assert.equal(validKey('⚠️ai'), 'ai');
  assert.equal(validKey('AI'), 'ai');
  assert.equal(validKey('semiBold'), 'semi-bold');
  assert.equal(validKey('drop shadow'), 'drop-shadow');
  assert.equal(validKey('Number'), 'number');
  assert.equal(validKey('Color'), 'color');
  assert.equal(validKey('seperator'), 'seperator', 'a misspelled name is kept');
  assert.equal(validKey('on-subtle'), 'on-subtle');
  assert.equal(validKey('25'), '25');
});

test('validPath keeps the library paths, made valid key by key', () => {
  assert.equal(validKey('black&white'), 'black-and-white', 'a CSS variable cannot carry &');
  assert.equal(validPath(['brand-identity', 'logo', 'black&white', 'accent']), 'brand-identity.logo.black-and-white.accent');
  assert.equal(validPath(['brand', 'identity', 'core', 'marine-blue']), 'brand.identity.core.marine-blue');
  assert.equal(validPath(['brand', 'palettes', 'core', 'light', '600']), 'brand.palettes.core.light.600');
});

test('every path stays unique and every CSS variable distinct', needsExport, () => {
  const paths = [...knownPaths()];
  const vars = paths.map((p) => p.replace(/\./g, '-'));
  assert.equal(new Set(vars).size, vars.length);
});

test('aliases keep their target, made valid', needsExport, () => {
  const mapped = tokens('semantic/colors-mapped.tokens.json');
  assert.equal(mapped.get('global.bg.level.0.default').$value, '{global.bg.base.neutral.1}');
  assert.equal(mapped.get('global.bg.base.neutral.1').$value, '{light-switch.base.25}');
  assert.equal(mapped.get('global.bg.accent.brand.default').$value, '{brand.palettes.core.light.600}');
  assert.equal(mapped.get('ai.bg.accent.default').$value, '{global.bg.accent.brand.default}');
  assert.equal(tokens('raw/palette-switch.tokens.json').get('light-switch.base.25').$value, '{neutral.light.ash.25}');
});

test('composed colors keep their literal value and say why', needsExport, () => {
  const mapped = tokens('semantic/colors-mapped.tokens.json');
  const subtle = mapped.get('global.bg.subtle.neutral.default');
  assert.equal(subtle.$value.hex, '#B5B5B5');
  assert.ok(Math.abs(subtle.$value.alpha - 0.1) < 1e-6);
  assert.match(subtle.$description, /^light-switch\.base\.400 at opacity\.10, written as the resulting color/);
});

test('an alias to a color the export does not contain keeps its literal value and says why', () => {
  const literal = { colorSpace: 'srgb', components: [1, 0, 0], alpha: 1, hex: '#FF0000' };
  const token = {
    $type: 'color',
    $value: literal,
    $extensions: { 'com.figma.aliasData': { targetVariableSetName: 'Colors / Alias', targetVariableName: 'extended/red/500' } },
  };
  const [p, out] = convert(token, ['dataviz', 'red'], new Set());
  assert.equal(p, 'dataviz.red');
  assert.deepEqual(out.$value, literal);
  assert.match(out.$description, /Colors \/ Alias: extended\/red\/500, has no token/);
  assert.doesNotMatch(out.$description, /Figma/);
  const [, known] = convert(token, ['dataviz', 'red'], new Set(['extended.red.500']));
  assert.equal(known.$value, '{extended.red.500}');
});

test('numbers become DTCG dimensions, fractions, weights and families', needsExport, () => {
  const dim = tokens('semantic/dimension.tokens.json');
  assert.deepEqual(dim.get('space.4'), { $type: 'dimension', $value: { value: 4, unit: 'px' } });
  assert.deepEqual(dim.get('stroke-width.sm').$value, { value: 0.6, unit: 'px' });
  const effect = tokens('semantic/effect.tokens.json');
  assert.equal(effect.get('opacity.10').$value, 0.1);
  assert.equal(effect.get('drop-shadow.number').$type, 'number');
  const type = tokens('semantic/typography.tokens.json');
  assert.deepEqual(type.get('heading.weight.semi-bold'), { $type: 'fontWeight', $value: 600 });
  assert.deepEqual(type.get('body.family'), { $type: 'fontFamily', $value: 'Inter' });
  assert.deepEqual(type.get('mono.size.xs').$value, { value: 12, unit: 'px' });
});

test('the dark mode keeps only the tokens whose value differs from light', needsExport, () => {
  const light = tokens('semantic/colors-mapped.tokens.json');
  const dark = tokens('modes/dark/colors-mapped.tokens.json');
  assert.ok(dark.size > 0 && dark.size < light.size);
  for (const [p, t] of dark) assert.notDeepEqual(t.$value, light.get(p)?.$value, p);
  assert.equal(dark.has('global.bg.accent.functional.error.default'), false, 'same alias in both modes');
  assert.equal(dark.get('global.bg.accent.brand.default').$value, '{brand.palettes.core.dark.200}');
});

test('each recreated file says what it holds, as the repository file does, never where it came from', async () => {
  const fs = await import('node:fs');
  for (const c of COLLECTIONS) {
    assert.ok(c.about && !/Figma|recreat|export/i.test(c.about), c.out);
    assert.equal(JSON.parse(fs.readFileSync(c.out, 'utf8')).$description, c.about, c.out);
  }
});

test('colors lose their float32 noise and keep their hex', () => {
  const noisy = { colorSpace: 'srgb', components: [0.6341426372528076, 0.7640153765678406, 0.9392267465591431], alpha: 0.10000000149011612, hex: '#A2C3F0' };
  const clean = roundColor(noisy);
  assert.deepEqual(clean, { colorSpace: 'srgb', components: [0.63414, 0.76402, 0.93923], alpha: 0.1, hex: '#A2C3F0' });
  assert.deepEqual(colorProblems(clean), []);
  const [, out] = convert({ $type: 'color', $value: noisy }, ['ai', '300'], new Set());
  assert.deepEqual(out.$value, clean);
});

test('every recreated color is free of noise and agrees with its hex', needsExport, () => {
  for (const c of COLLECTIONS) for (const [p, t] of recreate(c)) if (t.$type === 'color') assert.deepEqual(colorProblems(t.$value), [], p);
});
