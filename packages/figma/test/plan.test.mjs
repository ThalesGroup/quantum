import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAll, indexTiers, tierFromTrees, modeFromTrees, cssDeclarations } from '../../../scripts/lib/dtcg.mjs';
import { checkSiteCss } from '../../../scripts/lib/site-check.mjs';
import { renderUi } from '../src/ui/ui.mjs';
import { figmaVariables, figmaComponent, figmaTextStyles, pluginPlan, withEveryVariable, withFingerprints, semanticScopes, textStyleName, textStyleOf, MANIFEST, MATERIAL_SYMBOLS, rgba, px, variableName } from '../src/plan.mjs';
import { BLUEPRINTS } from '../src/blueprints/index.mjs';
import { PATHS, artifacts } from '../../../scripts/lib/paths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const loaded = loadAll(path.join(ROOT, PATHS.tokens));
const button = JSON.parse(fs.readFileSync(path.join(ROOT, artifacts('button').spec), 'utf8'));


/** The first node named `name` in a plan node's subtree. */
const findNode = (node, name) => {
  for (const child of node?.children ?? []) {
    if (child.name === name) return child;
    const found = findNode(child, name);
    if (found) return found;
  }
  return undefined;
};

test('rgba and px convert resolved DTCG values to Figma units', () => {
  assert.deepEqual(rgba({ colorSpace: 'srgb', components: [1, 0.5, 0], alpha: 0.10000000149011612 }), { r: 1, g: 0.5, b: 0, a: 0.1 });
  assert.deepEqual(rgba('#ff000080'), { r: 1, g: 0, b: 0, a: 128 / 255 });
  assert.throws(() => rgba({ colorSpace: 'display-p3', components: [1, 0, 0] }), /no Figma equivalent/);
  assert.equal(px({ value: 1.5, unit: 'rem' }), 24);
  assert.equal(px({ value: 12, unit: 'px' }), 12);
});

test('figmaVariables keeps aliases, one collection per tier, the modes on the modal tier only', () => {
  const config = {
    tiers: [
      { name: 'raw', mayReference: [] },
      { name: 'semantic', mayReference: ['raw'], modal: true },
      { name: 'component', mayReference: ['semantic'] },
    ],
  };
  const tiers = [
    tierFromTrees('raw', [{ grey: { $type: 'color', 100: { $value: '#eeeeee' }, 900: { $value: '#111111' } }, step: { $type: 'dimension', 4: { $value: { value: 4, unit: 'px' } } } }]),
    tierFromTrees('semantic', [{ bg: { $type: 'color', $value: '{grey.100}' }, space: { $type: 'dimension', $value: '{step.4}' }, fast: { $type: 'duration', $value: { value: 100, unit: 'ms' } } }]),
    tierFromTrees('component', [{ chip: { container: { background: { $value: '{bg}' }, gap: { $value: '{space}' }, transition: { $value: '{fast}' } } } }]),
  ];
  const index = indexTiers(config, tiers);
  const set = {
    ...index,
    platforms: [],
    modes: [modeFromTrees('light', [], { default: true }), modeFromTrees('dark', [{ bg: { $value: '{grey.900}' } }])],
  };
  const { collections, variables, skipped } = figmaVariables(set, ['chip.container.background', 'chip.container.gap', 'chip.container.transition']);
  const byName = Object.fromEntries(variables.map((v) => [v.name, v]));
  assert.deepEqual(collections.map((c) => [c.key, c.modes]), [['raw', ['Value']], ['semantic', ['Light', 'Dark']], ['component', ['Value']]]);
  assert.deepEqual(byName['chip/container/background'].values, { Value: { alias: 'bg' } });
  assert.deepEqual(byName.bg.values, { Light: { alias: 'grey/100' }, Dark: { alias: 'grey/900' } });
  assert.equal(byName['grey/900'].values.Value.r, 0x11 / 255);
  assert.equal(byName['step/4'].values.Value, 4);
  assert.deepEqual(byName['grey/100'].scopes, []);
  assert.deepEqual(byName['chip/container/background'].scopes, ['FRAME_FILL', 'SHAPE_FILL']);
  assert.deepEqual(byName['chip/container/gap'].scopes, ['GAP']);
  assert.equal(byName['chip/container/gap'].codeSyntax.WEB, 'var(--chip-container-gap)');
  // A duration has no Figma variable, nor does a token aliasing it.
  assert.deepEqual(skipped, ['chip/container/transition']);
});

const specOf = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, artifacts(id).spec), 'utf8'));
const componentIds = fs.readdirSync(path.join(ROOT, PATHS.specs, 'components')).map((f) => f.replace(/\.spec\.json$/, '')).sort();

test('every component has a blueprint', () => {
  assert.deepEqual(Object.keys(BLUEPRINTS).sort(), componentIds);
});

test('every blueprint draws or lists every token slot of its component', () => {
  for (const id of Object.keys(BLUEPRINTS)) {
    const plan = figmaComponent(loaded, specOf(id), BLUEPRINTS[id]);
    assert.deepEqual(plan.uncovered, [], `${id}: slots neither bound nor listed in notDrawn`);
    assert.equal(new Set(plan.variants.map((v) => v.name)).size, plan.variants.length, `${id}: variant names are unique`);
    assert.equal(plan.grid.rows * plan.grid.columns, plan.variants.length, `${id}: one grid cell per variant`);
    const names = new Set(plan.variables.variables.map((v) => v.name));
    for (const name of Object.keys(plan.values)) assert.ok(names.has(name), `${id}: ${name}`);
  }
});

test('choice-group Figma gaps select the size-specific column token', () => {
  for (const id of ['radio-group', 'checkbox-group']) {
    const plan = figmaComponent(loaded, specOf(id), BLUEPRINTS[id]);
    const optionGap = (size, orientation = 'vertical') => {
      const variant = plan.variants.find((v) =>
        v.name.split(', ').includes(`Orientation=${orientation}`)
        && v.name.split(', ').includes(`Size=${size}`)
        && v.name.endsWith('State=default'));
      assert.ok(variant, `${id} ${orientation} ${size}`);
      return findNode(variant.root, 'options').bind.itemSpacing;
    };
    assert.equal(optionGap('small'), `${id}/container/gap/small/vertical`);
    assert.equal(optionGap('medium'), `${id}/container/gap/medium/vertical`);
    assert.equal(optionGap('large'), `${id}/container/gap/large/vertical`);
    assert.equal(optionGap('medium', 'horizontal'), `${id}/container/gap/horizontal`);
  }
});

test('the Button plan binds, in each variant, the tokens the web reads', () => {
  const plan = figmaComponent(loaded, button, BLUEPRINTS.button);
  const enums = button.properties.filter((p) => p.type === 'enum');
  assert.equal(plan.variants.length, enums.reduce((n, p) => n * p.options.length, 1) * button.states.length * 4);

  // The default variant comes first: Figma's default variant is the top-left one.
  const first = plan.variants[0];
  assert.equal(first.name, 'Emphasis=subtle, Intent=neutral, Size=medium, Leading icon=false, Trailing icon=false, State=default');
  assert.deepEqual([first.row, first.column], [0, 0]);
  assert.equal(first.root.fills, 'button/container/background/subtle/neutral/default');
  assert.equal(first.root.bind.paddingLeft, 'button/container/padding-inline/medium');
  assert.equal(first.root.children[0].typography.fontSize, 'button/label/typography/medium/font-size');
  assert.deepEqual(first.root.children[0].typography.lineHeight, { unit: 'PERCENT', value: 100 });
  assert.equal(first.root.focusRing, undefined);

  const find = (name) => plan.variants.find((v) => v.name === name);
  const leading = find('Emphasis=accent, Intent=neutral, Size=small, Leading icon=true, Trailing icon=false, State=default');
  assert.equal(leading.root.bind.paddingLeft, 'button/container/padding-inline/icon-side/small');
  assert.equal(leading.root.bind.paddingRight, 'button/container/padding-inline/label-side/small');
  const icon = leading.root.children[0];
  // An instance of the Icon placeholder (#148 step 1c): sized by the Button, its `Vector` layer colored by the label.
  assert.deepEqual([icon.type, icon.name, icon.component, icon.swapProperty, icon.bind.width, icon.overrides.Vector.fills], ['instance', 'icon-start', 'icon', 'Leading icon swap', 'button/icon/size/small', 'button/label/color/accent/neutral/default']);
  const both = find('Emphasis=accent, Intent=neutral, Size=small, Leading icon=true, Trailing icon=true, State=default');
  assert.equal(both.root.bind.paddingRight, 'button/container/padding-inline/icon-side/small');

  const disabled = find('Emphasis=ghost, Intent=error, Size=large, Leading icon=false, Trailing icon=false, State=disabled');
  assert.equal(disabled.root.fills, 'button/container/background/ghost/disabled');
  const focus = find('Emphasis=subtle, Intent=brand, Size=medium, Leading icon=false, Trailing icon=false, State=focus-visible');
  assert.equal(focus.root.fills, 'button/container/background/subtle/brand/default');
  assert.equal(focus.root.focusRing.strokeWeight, 'button/container/outline-width/focus-visible');

  assert.deepEqual(plan.properties.filter((p) => p.kind === 'TEXT').map((p) => p.name).sort(), ['Label']);
  assert.deepEqual(plan.properties.filter((p) => p.kind === 'INSTANCE_SWAP').map((p) => p.name).sort(), ['Leading icon swap', 'Trailing icon swap']);
  assert.equal(plan.values[variableName('button.container.min-height.medium')], 36);
  for (const name of plan.variables.variables.map((v) => v.name)) assert.doesNotMatch(name, /[.{}$]/, name);
  // The transition is not drawn: no variable, not even a skipped one (#103 step 23, Q4).
  assert.deepEqual(plan.variables.skipped, []);
});

test('semantic variables are scoped from a word of their path, never ALL_SCOPES (#148 step 6)', () => {
  const every = figmaVariables(loaded, [...loaded.byPath.keys()]).variables.filter((v) => v.collection === 'semantic');
  for (const v of every) assert.ok(!v.scopes.includes('ALL_SCOPES'), v.name);
  const scopes = new Map(every.map((v) => [v.name, v.scopes]));
  assert.deepEqual(scopes.get('global/bg/accent/neutral/default'), ['FRAME_FILL', 'SHAPE_FILL']);
  // Surfaces stay out of the stroke picker, but for those the Slider and the Spinner still stroke with (#153).
  assert.deepEqual(
    every.filter((v) => /(^|\/)(bg|background)(\/|$)/.test(v.name) && v.scopes.includes('STROKE_COLOR')).map((v) => v.name).sort(),
    ['global/bg/accent/brand/default', 'global/bg/base/neutral/1', 'global/bg/base/neutral/3', 'global/bg/level/0/default'],
  );
  assert.deepEqual(scopes.get('global/border/accent/brand/default'), ['STROKE_COLOR', 'FRAME_FILL']);
  assert.deepEqual(scopes.get('global/text/on-base/neutral/primary'), ['TEXT_FILL']);
  assert.deepEqual(scopes.get('global/icon/on-accent/brand/default'), ['SHAPE_FILL', 'TEXT_FILL', 'STROKE_COLOR', 'FRAME_FILL']);
  assert.deepEqual(scopes.get('space/4'), ['GAP', 'WIDTH_HEIGHT']);
  assert.deepEqual(scopes.get('form/options/gap-expanded'), ['GAP']);
  assert.deepEqual(scopes.get('size/4'), ['WIDTH_HEIGHT']);
  assert.deepEqual(scopes.get('corner-radius/md'), ['CORNER_RADIUS']);
  assert.deepEqual(scopes.get('stroke-width/default'), ['STROKE_FLOAT', 'WIDTH_HEIGHT']);
  assert.deepEqual(scopes.get('body/size/md'), ['FONT_SIZE']);
  assert.deepEqual(scopes.get('body/family'), ['FONT_FAMILY']);
  assert.deepEqual(scopes.get('effect/shadow/1'), ['EFFECT_COLOR']);
  assert.deepEqual(scopes.get('font/line-height/normal'), []);
  assert.deepEqual(semanticScopes(['form', 'mark', 'color', 'default'], 'COLOR'), ['TEXT_FILL']);
});

/** The scope a bound field needs: a fill by the kind of node it is on, every other field by its name. */
function fieldScope(nodeType, field) {
  if (field === 'fills') return { text: 'TEXT_FILL', frame: 'FRAME_FILL', ellipse: 'SHAPE_FILL', vector: 'SHAPE_FILL' }[nodeType] ?? 'SHAPE_FILL';
  if (field === 'strokes' || field === 'stroke') return 'STROKE_COLOR';
  if (/^stroke.*Weight$/.test(field)) return 'STROKE_FLOAT';
  if (field.startsWith('padding') || field === 'itemSpacing') return 'GAP';
  if (field.endsWith('Radius')) return 'CORNER_RADIUS';
  if (['width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight'].includes(field)) return 'WIDTH_HEIGHT';
  return { fontFamily: 'FONT_FAMILY', fontSize: 'FONT_SIZE', fontWeight: 'FONT_WEIGHT', letterSpacing: 'LETTER_SPACING', lineHeight: 'LINE_HEIGHT', opacity: 'OPACITY' }[field] ?? null;
}

test('every field a blueprint binds is in the scopes of its variable and of the semantic variables it aliases (#148 step 6)', () => {
  const plan = pluginPlan(loaded, Object.keys(BLUEPRINTS).map(specOf), BLUEPRINTS);
  const every = new Map(figmaVariables(loaded, [...loaded.byPath.keys()]).variables.map((v) => [v.name, v]));
  const allows = (scopes, need) => scopes.includes('ALL_SCOPES') || scopes.includes(need) || (scopes.includes('ALL_FILLS') && need.endsWith('_FILL'));
  /** The semantic variables a variable reaches through its aliases, in every mode. */
  const semantic = (name) => {
    const v = every.get(name);
    if (v.collection === 'semantic') return [name];
    return Object.values(v.values).flatMap((value) => (value && value.alias ? semantic(value.alias) : []));
  };
  const problems = new Set();
  const check = (component, nodeType, field, name, componentOnly = false) => {
    if (typeof name !== 'string' || !every.has(name)) return;
    const need = fieldScope(nodeType, field);
    if (!need) return;
    for (const target of componentOnly ? [name] : [name, ...semantic(name)]) {
      if (!allows(every.get(target).scopes, need)) problems.add(`${component}: ${field} on a ${nodeType} binds ${name}, but ${target} is not scoped for ${need} (${every.get(target).scopes.join(', ') || 'no scope'})`);
    }
  };
  const walk = (component, node, nodeType) => {
    if (Array.isArray(node)) return node.forEach((n) => walk(component, n, nodeType));
    if (!node || typeof node !== 'object') return;
    const type = node.type ?? nodeType;
    for (const [key, value] of Object.entries(node)) {
      if (typeof value === 'string') check(component, type, key, value);
      // A paint set on a layer of an instance (an icon slot's color, #148 step 1c): the
      // layer is a vector. Only the component variable is checked: the semantic text roles it aliases
      // stay text fills (TEXT_FILL), a question for the team.
      else if (key === 'overrides' && value && typeof value === 'object') {
        for (const paints of Object.values(value)) for (const [field, name] of Object.entries(paints)) check(component, 'vector', field, name, true);
      } else if (['bind', 'typography', 'focusRing'].includes(key) && value && typeof value === 'object') {
        for (const [field, name] of Object.entries(value)) check(component, type, field, name);
        if (key === 'focusRing') walk(component, value, type);
      } else walk(component, value, type);
    }
  };
  for (const c of plan.components) for (const v of c.variants) walk(c.id, v.root);
  assert.deepEqual([...problems].sort(), []);
});

test('the fields\' placeholder colors are text fills, their start paddings and margins gaps', () => {
  const scopes = (id) => Object.fromEntries(figmaComponent(loaded, specOf(id), BLUEPRINTS[id]).variables.variables.map((v) => [v.name, v.scopes]));
  const tf = scopes('text-field');
  assert.deepEqual(tf['text-field/control/placeholder-color/default'], ['TEXT_FILL', 'SHAPE_FILL']);
  // The leading icon takes its color on its `Vector` layer (#148 step 1c).
  assert.deepEqual(tf['text-field/icon/placeholder-color/default'], ['TEXT_FILL', 'SHAPE_FILL']);
  assert.deepEqual(tf['text-field/control/padding-inline-start/medium'], ['GAP']);
  assert.deepEqual(tf['text-field/icon/margin-inline'], ['GAP']);
});

test('Radio group dot colors are scoped only to shape fills', () => {
  const plan = figmaComponent(loaded, specOf('radio-group'), BLUEPRINTS['radio-group']);
  const colors = plan.variables.variables.filter((v) => v.name.startsWith('radio-group/control/color/'));
  assert.deepEqual(colors.map((v) => v.name).sort(), [
    'radio-group/control/color/brand/checked',
    'radio-group/control/color/disabled',
    'radio-group/control/color/neutral/checked',
  ]);
  for (const color of colors) assert.deepEqual(color.scopes, ['SHAPE_FILL'], color.name);
});

test('Radio group text colors are scoped only to text fills', () => {
  const plan = figmaComponent(loaded, specOf('radio-group'), BLUEPRINTS['radio-group']);
  const parts = ['legend', 'description', 'option-label', 'option-description', 'mark', 'message'];
  const colors = plan.variables.variables.filter((v) =>
    parts.some((part) => v.name.startsWith(`radio-group/${part}/color/`)));
  assert.equal(colors.length, 11);
  for (const color of colors) assert.deepEqual(color.scopes, ['TEXT_FILL'], color.name);
});

test('Radio group control and severity icon sizes are scoped only to dimensions', () => {
  const plan = figmaComponent(loaded, specOf('radio-group'), BLUEPRINTS['radio-group']);
  const sizes = plan.variables.variables.filter((v) =>
    v.name.startsWith('radio-group/control/size/') || v.name.startsWith('radio-group/severity-icon/size/'));
  assert.equal(sizes.length, 4);
  for (const size of sizes) assert.deepEqual(size.scopes, ['WIDTH_HEIGHT'], size.name);
});

test('Radio group layout gaps are scoped only to gaps, including undrawn tokens', () => {
  const variables = figmaVariables(loaded, [...loaded.byPath.keys()]).variables;
  const scopes = new Map(variables.map((v) => [v.name, v.scopes]));
  for (const name of [
    'radio-group/container/row-gap',
    'radio-group/description/margin-block-start',
    'radio-group/description/margin-block-end',
    'radio-group/option/row-gap',
    'radio-group/option/column-gap',
    'radio-group/message/margin-block-start',
  ]) assert.deepEqual(scopes.get(name), ['GAP'], name);
});

test('Radio group icon font axes remain available for aliases but hidden from Figma pickers', () => {
  const variables = figmaVariables(loaded, [...loaded.byPath.keys()]).variables;
  const scopes = new Map(variables.map((v) => [v.name, v.scopes]));
  for (const axis of ['fill', 'grade', 'optical-size']) {
    assert.deepEqual(scopes.get(`radio-group/severity-icon/${axis}`), []);
  }
});

test('Radio group severity icon color is scoped only to shape fills', () => {
  const plan = figmaComponent(loaded, specOf('radio-group'), BLUEPRINTS['radio-group']);
  const icon = plan.variables.variables.find((v) => v.name === 'radio-group/severity-icon/color/error');
  assert.deepEqual(icon?.scopes, ['SHAPE_FILL']);
});

test('Radio group asterisk colors are scoped only to text fills', () => {
  const variables = figmaVariables(loaded, [...loaded.byPath.keys()]).variables;
  const colors = variables.filter((v) => v.name.startsWith('radio-group/asterisk/color/'));
  assert.equal(colors.length, 2);
  for (const color of colors) assert.deepEqual(color.scopes, ['TEXT_FILL'], color.name);
});

test('a slot a blueprint does not draw has no variable, unless a drawn token aliases it (#103 step 23, Q4)', () => {
  const specs = Object.keys(BLUEPRINTS).map(specOf);
  const plan = pluginPlan(loaded, specs, BLUEPRINTS);
  const names = new Set(plan.variables.variables.map((v) => v.name));
  for (const c of plan.components) {
    assert.ok(c.notExported.length || !c.notDrawn.length, `${c.id}: its notDrawn slots have tokens`);
    for (const path of c.notExported) assert.ok(!names.has(variableName(path)), `${c.id}: ${path} has a variable`);
  }
  // The asterisk (Android and Windows), the web's line floor, the icon font's axes, the animations.
  for (const name of ['text-field/asterisk/color/default', 'search-field/asterisk/margin-inline-start/small', 'text-field/control/line-height', 'button/icon/grade', 'font/icon/optical-size/24', 'spinner/ring/opacity', 'opacity/40'])
    assert.ok(!names.has(name), name);
  // A token a drawn slot reads stays (space/2: the asterisk's margin and drawn gaps alike).
  assert.ok(names.has('space/2'));
  assert.ok(names.has('text-field/label/typography/medium/line-height'));
  // 1840 before #103 step 26; the Search field's severities add 41: 12 control, 18 message (each typography in five), 11 severity icon.
  // Step 28: the field family aliases form.*, which adds the 7 family tokens no other control reached (asterisk not drawn).
  // Step 30: the severity icon of the Select (11 variables) and of the Checkbox and the groups (5 each) adds 26.
  // Step 31: the required mark of the Select (17 variables) and of the Checkbox and the groups (12 each) adds 53; the asterisk is not drawn.
  // Step 32: the focus width in a severity (control.outline-width.focus-visible-<severity>) of the four fields adds 12.
  // #147 step 4: the mark's stroke of the Checkbox and the Checkbox group (control.mark-width) adds 2.
  // #147 point 2b: the large size of the Checkbox (size, radius, four typographies: 22) and the Checkbox group (size, radius, six typographies: 32) adds 54.
  // #147 point 6b.3: the gap between a group's legend and its description (description.margin-block-start) of the Checkbox group and the Radio group adds 2; the 4 px after the description is not drawn.
  // #147 point 8.7: the Checkbox group's drawn options gaps alias form.options.gap and form.options.gap-inline, which adds 2; the described gap and the message gap are not drawn.
  // #147 point 10.1: the neutral intent of the Checkbox (checked and indeterminate fills, fills in error, borders, marks: 8) and the Checkbox group (4) adds 12.
  // #147 step 22: the Checkbox group draws its message gap (message.margin-block-start, aliasing form.options.message-gap), which adds 2.
  // #148 step 8: the component typographies alias the text styles (text.*), whose members are variables too: the 28 styles they reach add 140.
  // The plan also creates every text style, drawn or not: the 13 others' members and the scale steps only they read add 80.
  // #148 step 1c: every icon is an instance (of the Icon placeholder or of the Material Symbols library): the font family and
  // weight of the Icon and of the 19 other icon parts (40) and of the icon font (font.icon.family, font.icon.weight.light: 2) are not drawn.
  // #159 step 4: stroke-width.sm and stroke-width.md are one token, stroke-width.default, which removes 1.
  // #158 step 2: the Radio group's large size adds the control size and typographies.
  // #158 step 7: the Radio group's drawn message gap adds one component variable; its Forms alias already exists.
  // #158 step 10: a second intent adds four selected Radio group variables.
  // #158 step 25.a: the new Forms gap adds one semantic and four size-specific component variables.
  assert.equal(plan.variables.variables.length, 2271);
});

test('the Text field draws its outline flush, a severity at its own width at rest and at the focus width, its token for two states, when focused', () => {
  const plan = figmaComponent(loaded, specOf('text-field'), BLUEPRINTS['text-field']);
  const ring = (severity, state) => plan.variants.find((v) => v.name === `Size=medium, Severity icon=message, Severity=${severity}, Content=value, Leading icon=false, State=${state}`).root.children.find((c) => c.name === 'control-row').children.find((c) => c.name === 'control').focusRing;
  assert.deepEqual(ring('none', 'focus-visible'), { strokeWeight: 'text-field/control/outline-width/focus-visible', offset: -1, stroke: 'text-field/control/outline-color/focus-visible' });
  assert.deepEqual(ring('error', 'default'), { strokeWeight: 'text-field/control/outline-width/error', offset: -1, stroke: 'text-field/control/outline-color/error' });
  assert.deepEqual(ring('warning', 'focus-visible'), { strokeWeight: 'text-field/control/outline-width/focus-visible-warning', offset: -1, stroke: 'text-field/control/outline-color/warning' });
  assert.equal(ring('none', 'default'), undefined);
  assert.equal(ring('success', 'disabled'), undefined);
});

test('a focused field in a severity binds its token for two states, in the four fields (#103 step 32)', () => {
  for (const id of ['text-field', 'number-field', 'textarea', 'search-field']) {
    const plan = figmaComponent(loaded, specOf(id), BLUEPRINTS[id]);
    const ringOf = (node) => node.focusRing ?? (node.children ?? []).map(ringOf).find(Boolean);
    for (const severity of ['error', 'warning', 'success']) {
      const focused = plan.variants.filter((v) => v.name.includes(`Severity=${severity},`) && v.name.endsWith('State=focus-visible'));
      assert.ok(focused.length > 0, `${id} ${severity}`);
      for (const v of focused) assert.equal(ringOf(v.root).strokeWeight, `${id}/control/outline-width/focus-visible-${severity}`, v.name);
    }
  }
});

/** The glyph of a Material Symbols instance (`symbol` node), and the color its `Vector` layer takes (#148 step 1c). */
const glyphOf = (node) => node?.symbol?.glyph;
const colorOf = (node) => node?.overrides?.Vector?.fills;

test('the Text field draws the severity icon after the control or at the start of the message, for every severity', () => {
  const plan = figmaComponent(loaded, specOf('text-field'), BLUEPRINTS['text-field']);
  const variant = (size, place, state) => plan.variants.find((v) => v.name === `Size=${size}, Severity icon=${place}, Severity=error, Content=value, Leading icon=false, State=${state}`).root;
  const iconIn = (node) => findNode(node, 'severity-icon');
  const row = (root) => root.children.find((c) => c.name === 'control-row');
  const msg = (root) => root.children.find((c) => c.name === 'message');
  const after = variant('small', 'after-control', 'default');
  assert.equal(iconIn(row(after)).bind.width, 'text-field/severity-icon/size/after-control/small');
  assert.equal(colorOf(iconIn(row(after))), 'text-field/severity-icon/color/error');
  assert.equal(row(after).bind.itemSpacing, 'text-field/severity-icon/gap/after-control');
  assert.equal(iconIn(msg(after)), undefined);
  const inMessage = variant('large', 'message', 'default');
  assert.equal(iconIn(msg(inMessage)).bind.width, 'text-field/severity-icon/size/message');
  assert.equal(msg(inMessage).bind.itemSpacing, 'text-field/severity-icon/gap/message');
  assert.equal(iconIn(row(inMessage)), undefined);
  assert.equal(iconIn(row(variant('medium', 'none', 'default'))), undefined);
  assert.equal(iconIn(msg(variant('medium', 'none', 'default'))), undefined);
  // Warning and success draw their own glyph in their own color (decision severity-icon-glyphs).
  const sev = (severity, place) => plan.variants.find((v) => v.name === `Size=medium, Severity icon=${place}, Severity=${severity}, Content=value, Leading icon=false, State=default`).root;
  assert.equal(glyphOf(iconIn(row(sev('warning', 'after-control')))), 'warning');
  assert.equal(colorOf(iconIn(row(sev('warning', 'after-control')))), 'text-field/severity-icon/color/warning');
  assert.equal(glyphOf(iconIn(msg(sev('success', 'message')))), 'check_circle');
  assert.equal(colorOf(iconIn(msg(sev('success', 'message')))), 'text-field/severity-icon/color/success');
});

test('the fields draw the message and the severity icon of the severity property, not only of the severity states', () => {
  for (const id of ['text-field', 'number-field', 'textarea']) {
    const plan = figmaComponent(loaded, specOf(id), BLUEPRINTS[id]);
    const find = (severity, state, place = 'message') => plan.variants.find((v) => v.name.includes(`Severity icon=${place}, Severity=${severity},`) && v.name.endsWith(`State=${state}`) && !v.name.includes('Leading icon=true')).root;
    const msg = (root) => root.children.find((c) => c.name === 'message');
    const icon = (node) => findNode(node, 'severity-icon');
    // The severity property alone, in any state: the message and its icon, as the template draws them.
    for (const state of ['default', 'hover', 'focus-visible', 'readonly', 'disabled']) {
      assert.ok(msg(find('error', state)), `${id}: Severity=error, State=${state} draws the message`);
      assert.equal(glyphOf(icon(msg(find('error', state)))), 'error', `${id}: Severity=error, State=${state}`);
    }
    assert.equal(glyphOf(icon(msg(find('success', 'focus-visible')))), 'check_circle');
    const row = find('warning', 'default', 'after-control').children.find((c) => c.name === 'control-row');
    assert.equal(glyphOf(icon(row)), 'warning');
    // No severity: no message.
    assert.equal(msg(find('none', 'default')), undefined);
  }
});

test('the fields center the message\'s icon on its first line: a frame as tall as the line, computed from message.typography', () => {
  // Small 14 px x 1.2 = 16.8, medium and large 16 px x 1.2 = 19.2 (Forms forms-text-line-height-tight, #147 step 6b): the
  // line as the tokens draw it, the web reading the line as drawn (1lh on the message).
  for (const id of ['text-field', 'number-field', 'textarea']) {
    const plan = figmaComponent(loaded, specOf(id), BLUEPRINTS[id]);
    for (const [size, height] of [['small', 16.8], ['medium', 19.2], ['large', 19.2]]) {
      const root = plan.variants.find((v) => v.name.startsWith(`Size=${size}, Severity icon=message, Severity=error,`) && v.name.endsWith('State=default')).root;
      const line = findNode(root.children.find((c) => c.name === 'message'), 'severity-icon-line');
      assert.equal(line.height, height, `${id} ${size}`);
      assert.deepEqual(line.align, { primary: 'CENTER', counter: 'CENTER' });
      assert.equal(line.children[0].name, 'severity-icon');
    }
    const none = plan.variants.find((v) => v.name.includes('Severity icon=none, Severity=error,')).root;
    assert.equal(findNode(none, 'severity-icon-line'), undefined);
  }
});

test('the Textarea sets its after-control icon level with the first line, below control.padding-block', () => {
  const plan = figmaComponent(loaded, specOf('textarea'), BLUEPRINTS.textarea);
  for (const size of ['small', 'medium', 'large']) {
    const root = plan.variants.find((v) => v.name.startsWith(`Size=${size}, Severity icon=after-control, Severity=warning,`) && v.name.endsWith('State=default')).root;
    const row = root.children.find((c) => c.name === 'control-row');
    assert.equal(row.align.counter, 'MIN');
    const inset = row.children.find((c) => c.name === 'severity-icon-inset');
    assert.equal(inset.bind.paddingTop, `textarea/control/padding-block/${size}`);
    assert.equal(glyphOf(inset.children[0]), 'warning');
  }
  const none = plan.variants.find((v) => v.name.includes('Severity icon=after-control, Severity=none,')).root;
  assert.equal(findNode(none, 'severity-icon-inset'), undefined);
  // The Text field keeps its icon centered on the control, without the inset.
  const tf = figmaComponent(loaded, specOf('text-field'), BLUEPRINTS['text-field']);
  const row = tf.variants.find((v) => v.name.includes('Severity icon=after-control, Severity=error,')).root.children.find((c) => c.name === 'control-row');
  assert.equal(row.align.counter, 'CENTER');
  assert.equal(findNode(row, 'severity-icon-inset'), undefined);
});

test('State leaves out a state an enum axis sets: no variant names a severity twice or two of them', () => {
  for (const [id, blueprint] of Object.entries(BLUEPRINTS)) {
    const spec = specOf(id);
    const plan = figmaComponent(loaded, spec, blueprint);
    const state = plan.properties.find((p) => p.name === 'State');
    const axes = new Map(plan.properties.filter((p) => p.kind === 'VARIANT').map((p) => [p.name, p.values]));
    for (const s of spec.states.filter((s) => s.trigger === 'property' && s.value !== undefined)) {
      const property = spec.properties.find((p) => p.id === s.property);
      if (!axes.has(property.name)) continue;
      assert.ok(!state.values.includes(s.id), `${id}: State repeats ${property.name}=${s.value}`);
      assert.ok(axes.get(property.name).includes(String(s.value)), `${id}: ${property.name} draws ${s.value}`);
    }
  }
  const counts = { 'text-field': 720, 'number-field': 720, textarea: 360, select: 144, checkbox: 144, 'checkbox-group': 240, 'radio-group': 240, 'search-field': 288 };
  for (const [id, count] of Object.entries(counts)) assert.equal(figmaComponent(loaded, specOf(id), BLUEPRINTS[id]).variants.length, count, id);
  const plan = figmaComponent(loaded, specOf('text-field'), BLUEPRINTS['text-field']);
  assert.deepEqual(plan.properties.find((p) => p.name === 'State').values, ['default', 'hover', 'focus-visible', 'readonly', 'disabled']);
  assert.equal(new Set(plan.variants.map((v) => JSON.stringify(v.root))).size, 552);
  // The group's message follows the Severity axis, and the severity reaches every option.
  const group = figmaComponent(loaded, specOf('checkbox-group'), BLUEPRINTS['checkbox-group']);
  const g = (severity, icon = 'message') => group.variants.find((v) => v.name === `Orientation=vertical, Size=medium, Intent=brand, Severity icon=${icon}, Severity=${severity}, State=default`).root;
  // The options and the message share the group's `body`, spaced by message.margin-block-start (#147 point 8.5).
  const body = (root) => root.children.find((c) => c.name === 'body');
  assert.equal(body(g('error')).bind.itemSpacing, 'checkbox-group/message/margin-block-start');
  assert.ok(body(g('error')).children.some((c) => c.name === 'message'));
  assert.ok(!body(g('none')).children.some((c) => c.name === 'message'));
  // The severity icon starts the message with severityIcon message, and is not drawn with none (#103 step 30).
  const icon = (root) => body(root).children.find((c) => c.name === 'message').children.find((c) => c.name === 'severity-icon-line');
  assert.equal(glyphOf(icon(g('error')).children[0]), 'error');
  assert.equal(icon(g('error', 'none')), undefined);
});

test('the Text field draws its leading icon over the start of the control, in the color of the text beside it', () => {
  const plan = figmaComponent(loaded, specOf('text-field'), BLUEPRINTS['text-field']);
  const root = (content, icon, state = 'default') => plan.variants.find((v) => v.name === `Size=small, Severity icon=message, Severity=none, Content=${content}, Leading icon=${icon}, State=${state}`).root;
  const row = (r) => r.children.find((c) => c.name === 'control-row');
  const glyph = (r) => row(r).children.find((c) => c.name === 'field')?.children.find((c) => c.name === 'icon-inset').children[0];
  const control = (r) => row(r).children.find((c) => c.name === 'field').children.find((c) => c.name === 'control');
  assert.equal(row(root('value', false)).children.find((c) => c.name === 'field'), undefined);
  // Content: the Icon placeholder, exposed as an instance swap property (#148 step 1c).
  assert.deepEqual([glyph(root('value', true)).type, glyph(root('value', true)).component, glyph(root('value', true)).swapProperty], ['instance', 'icon', 'Leading icon swap']);
  assert.equal(colorOf(glyph(root('value', true))), 'text-field/icon/color/default');
  assert.equal(colorOf(glyph(root('placeholder', true))), 'text-field/icon/placeholder-color/default');
  assert.equal(colorOf(glyph(root('placeholder', true, 'disabled'))), 'text-field/icon/placeholder-color/disabled');
  assert.equal(glyph(root('value', true)).bind.width, 'text-field/icon/size/small');
  assert.equal(control(root('value', true)).bind.paddingLeft, 'text-field/control/padding-inline-start/small');
});

test('the Icon is one placeholder: a single flattened vector, in its default size and in neutral for its current color (#148 step 1c)', () => {
  const icon = JSON.parse(fs.readFileSync(path.join(ROOT, artifacts('icon').spec), 'utf8'));
  const plan = figmaComponent(loaded, icon, BLUEPRINTS.icon);
  assert.deepEqual(plan.variants.map((v) => v.name), ['State=default']);
  const root = plan.variants[0].root;
  assert.equal(root.bind.width, 'icon/container/size/medium');
  assert.deepEqual(root.children.map((c) => [c.type, c.name]), [['vector', 'Vector']]);
  assert.equal(root.children[0].fills, 'icon/container/color/neutral');
});

test('the Checkbox sets its description 2 px under its label and centres its box on the label\'s first line', () => {
  // #147 point 8.3 (description-gap-label), 5.3c (box-first-line-web), 8.4 (box-contained): the box beside a column of
  // the label and the description, the shorter of the box and the label's line moved down by half their difference.
  const find = (node, name) => (node.name === name ? node : (node.children ?? []).map((c) => find(c, name)).find(Boolean));
  const cases = [['checkbox', 'Size=SIZE, Intent=neutral, Severity icon=message, Severity=none, State=default', 'container'],
    ['checkbox-group', 'Orientation=vertical, Size=SIZE, Intent=neutral, Severity icon=message, Severity=none, State=default', 'option']];
  for (const [id, name, gapPart] of cases) {
    const plan = figmaComponent(loaded, specOf(id), BLUEPRINTS[id]);
    // Box 16 / 20 / 24 px, the label's line 16.8 / 19.2 / 19.2 px (1.2).
    for (const [size, control, text] of [['small', 0.4, 0], ['medium', 0, 0.4], ['large', 0, 2.4]]) {
      const root = plan.variants.find((v) => v.name === name.replace('SIZE', size)).root;
      assert.equal(find(root, 'control-column').set.paddingTop, control, `${id} ${size}`);
      const column = find(root, 'text-column');
      assert.equal(column.set.paddingTop, text, `${id} ${size}`);
      assert.equal(column.bind.itemSpacing, `${id}/${gapPart}/row-gap`, id);
      assert.deepEqual(column.children.map((c) => c.name), [id === 'checkbox' ? 'label-row' : 'option-label', id === 'checkbox' ? 'description' : 'option-description']);
    }
  }
  // The Radio group uses the same first-line layout and leaves its pointer target undrawn.
  const radio = figmaComponent(loaded, specOf('radio-group'), BLUEPRINTS['radio-group']);
  const option = find(radio.variants[0].root, 'option');
  assert.deepEqual(option.children.map((c) => c.name), ['control-column', 'text-column']);
  assert.equal(find(option, 'text-column').bind.itemSpacing, 'radio-group/option/row-gap');
  assert.ok(radio.notDrawn.some((n) => n.slot === 'option.min-height'));
  for (const [size, control, text] of [['small', 0.4, 0], ['medium', 0, 0.4], ['large', 0, 2.4]]) {
    const root = radio.variants.find((v) => v.name.includes(`Size=${size}`)).root;
    assert.equal(find(root, 'control-column').set.paddingTop, control, `radio-group ${size}`);
    assert.equal(find(root, 'text-column').set.paddingTop, text, `radio-group ${size}`);
  }
  const body = find(radio.variants[0].root, 'body');
  assert.equal(body.bind.itemSpacing, 'radio-group/message/margin-block-start');
  assert.ok(radio.notDrawn.some((n) => n.slot === 'container.gap.vertical-described'));
});

test('a checked box in error binds the token for both states, the fill of its intent', () => {
  const find = (node, f) => (f(node) ? node : (node.children ?? []).map((c) => find(c, f)).find(Boolean));
  const fillOf = (v) => find(v.root, (n) => typeof n.fills === 'string' && n.fills.includes('/control/background/')).fills;
  for (const id of ['checkbox', 'checkbox-group', 'radio-group']) {
    const plan = figmaComponent(loaded, specOf(id), BLUEPRINTS[id]);
    const intents = ['brand', 'neutral'];
    for (const intent of intents) {
      const at = (path) => `${id}/control/background/${intent ? `${intent}/` : ''}${path}`;
      const inError = plan.variants.filter((v) => /Severity=error/.test(v.name) && (!intent || v.name.includes(`Intent=${intent}`)));
      const checked = inError.filter((v) => /State=checked/.test(v.name));
      // Two placements of the severity icon (message, none) since #103 step 30; three sizes on the Checkbox and its group since #147 point 2b.
      assert.equal(checked.length, id === 'checkbox' ? 6 : 12, `${id} ${intent}`);
      for (const v of checked) assert.equal(fillOf(v), at('checked-error'), v.name);
      if (id === 'radio-group') {
        const controlOf = (v) => find(v.root, (n) => n.name === 'control');
        const dotOf = (v) => find(v.root, (n) => n.name === 'dot');
        for (const v of checked) {
          assert.equal(controlOf(v).strokes, `${id}/control/border-color/error`, v.name);
          assert.equal(dotOf(v).fills, `${id}/control/color/${intent}/checked`, v.name);
        }
      }
      for (const v of inError.filter((v) => /State=indeterminate/.test(v.name))) assert.equal(fillOf(v), at('indeterminate-error'), v.name);
      // An empty box in error keeps the error fill, whatever the intent; the value in error is the checked fill's.
      assert.equal(fillOf(inError.find((v) => /State=default/.test(v.name))), `${id}/control/background/error`, id);
      assert.deepEqual(plan.values[at('checked-error')], plan.values[at('checked')], `${id} ${intent}`);
    }
  }
});

test('the Radio group draws its focus ring 2 px from the control for both intents and severities', () => {
  const plan = figmaComponent(loaded, specOf('radio-group'), BLUEPRINTS['radio-group']);
  const findRing = (node) => node.focusRing ?? (node.children ?? []).map(findRing).find(Boolean);
  const offset = 'radio-group/control/outline-offset/focus-visible';
  assert.equal(plan.values[offset], 2);
  for (const intent of ['neutral', 'brand']) for (const severity of ['none', 'error']) {
    const variant = plan.variants.find((v) => v.name.includes(`Intent=${intent},`) && v.name.includes(`Severity=${severity},`) && v.name.endsWith('State=focus-visible'));
    assert.equal(findRing(variant.root).offset, offset);
  }
});

test('the fields draw the required mark with a BOOLEAN and a TEXT, markedFields out of the variant axes, never the asterisk', () => {
  const counts = { 'text-field': 720, 'number-field': 720, textarea: 360, 'search-field': 288 };
  for (const [id, count] of Object.entries(counts)) {
    const plan = figmaComponent(loaded, specOf(id), BLUEPRINTS[id]);
    assert.equal(plan.variants.length, count, `${id}: markedFields adds no variant`);
    assert.ok(!plan.properties.some((p) => p.name === 'Marked fields'), `${id}: no Marked fields axis`);
    assert.deepEqual(plan.properties.find((p) => p.name === 'Mark text'), { name: 'Mark text', kind: 'TEXT', default: '(optional)' });
    assert.deepEqual(plan.properties.find((p) => p.name === 'Mark'), { name: 'Mark', kind: 'BOOLEAN', default: id !== 'search-field' });
    assert.ok(!JSON.stringify(plan.variants).includes('"name":"asterisk"'), `${id}: the asterisk is not drawn`);
    assert.ok(plan.notDrawn.some((n) => n.slot === 'asterisk'), `${id}: the asterisk is listed as not drawn`);
  }
  const plan = figmaComponent(loaded, specOf('text-field'), BLUEPRINTS['text-field']);
  const row = (size, state = 'default') => plan.variants.find((v) => v.name === `Size=${size}, Severity icon=message, Severity=none, Content=value, Leading icon=false, State=${state}`).root.children.find((c) => c.name === 'label-row');
  const mark = (size, state) => row(size, state).children.find((c) => c.name === 'mark');
  assert.deepEqual(row('small').children.map((c) => c.name), ['label', 'mark']);
  assert.equal(mark('small').visibleProperty, 'Mark');
  assert.equal(mark('small').fills, 'text-field/mark/color/default');
  assert.equal(mark('small', 'disabled').fills, 'text-field/mark/color/disabled');
  assert.equal(mark('large').typography.fontWeight, 'text-field/mark/typography/large/font-weight');
  // The word space: a quarter of the mark's font size, as the web measures it (3.5 px at 14 px, 4 px at 16 px).
  assert.equal(row('small').set.itemSpacing, 3.5);
  assert.equal(row('medium').set.itemSpacing, 4);
});

test('figmaComponent refuses a fixed property that is no enum of the spec, or a value that is not one of its options', () => {
  const blueprint = { root: { type: 'frame' }, fixed: { tone: 'loud' } };
  assert.throws(() => figmaComponent(loaded, button, blueprint), /fixed names "tone", which is no enum property/);
  assert.throws(() => figmaComponent(loaded, button, { root: { type: 'frame' }, fixed: { size: 'huge' } }), /fixed sets size to "huge"/);
});

test('figmaComponent refuses a slot the component has no token for', () => {
  const blueprint = { root: { type: 'frame', bind: { fill: 'container.backgroud' } } };
  assert.throws(() => figmaComponent(loaded, button, blueprint), /"container.backgroud", which no token of the component has/);
});

// ---------------------------------------------------------------------------
// The plugin, run against a stand-in of the Figma plugin API
// ---------------------------------------------------------------------------

const SCOPES = {
  FLOAT: ['ALL_SCOPES', 'TEXT_CONTENT', 'CORNER_RADIUS', 'WIDTH_HEIGHT', 'GAP', 'OPACITY', 'COLOR_OPACITY', 'STROKE_FLOAT', 'EFFECT_FLOAT', 'FONT_WEIGHT', 'FONT_SIZE', 'LINE_HEIGHT', 'LETTER_SPACING', 'PARAGRAPH_SPACING', 'PARAGRAPH_INDENT'],
  COLOR: ['ALL_SCOPES', 'ALL_FILLS', 'FRAME_FILL', 'SHAPE_FILL', 'TEXT_FILL', 'STROKE_COLOR', 'EFFECT_COLOR'],
  STRING: ['ALL_SCOPES', 'TEXT_CONTENT', 'FONT_FAMILY', 'FONT_STYLE'],
};

/** What a new node of each type reads in Figma, before anything is set on it. */
const FRAME_LIKE = {
  layoutMode: 'NONE', layoutWrap: 'NO_WRAP', paddingTop: 0, paddingRight: 0, paddingBottom: 0, paddingLeft: 0,
  itemSpacing: 0, cornerRadius: 0, strokeWeight: 1, clipsContent: true, primaryAxisSizingMode: 'AUTO',
  counterAxisSizingMode: 'AUTO', primaryAxisAlignItems: 'MIN', counterAxisAlignItems: 'MIN', strokesIncludedInLayout: false,
  strokes: [],
};
const NODE_DEFAULTS = {
  all: { visible: true, locked: false, opacity: 1, effects: [], layoutPositioning: 'AUTO', layoutGrow: 0, layoutAlign: 'INHERIT' },
  FRAME: FRAME_LIKE,
  COMPONENT: FRAME_LIKE,
  INSTANCE: FRAME_LIKE,
  TEXT: { strokes: [], textDecoration: 'NONE', textAutoResize: 'NONE' },
  VECTOR: { constraints: { horizontal: 'MIN', vertical: 'MIN' } },
  ELLIPSE: { strokes: [], arcData: { startingAngle: 0, endingAngle: 2 * Math.PI, innerRadius: 0 } },
};

/** A small stand-in of the Figma plugin API: enough of it, with its checks, to run the plugin. */
function fakeFigma({ fonts, library = true }) {
  let next = 0;
  const id = () => `${++next}:0`;
  const loadedFonts = new Set();
  const collections = [];
  const variables = [];
  const textStyles = [];

  const everyNode = new Map();
  const writes = { count: 0, by: {} };
  const node = (type, extra = {}) => register(limited({
    id: id(),
    type,
    name: '',
    // As Figma: a text, a vector or an ellipse has no children.
    children: ['TEXT', 'VECTOR', 'ELLIPSE'].includes(type) ? undefined : [],
    bound: {},
    data: {},
    width: 10,
    height: 10,
    get boundVariables() { return Object.fromEntries(Object.keys(this.bound).map((field) => [field, { type: 'VARIABLE_ALIAS', id: variables.find((v) => v.name === this.bound[field])?.id }])); },
    setBoundVariable(field, variable) {
      writes.count += 1;
      if (variable === null) {
        delete this.bound[field];
        return;
      }
      if (!variable || !variables.includes(variable)) throw new Error(`not a variable for ${field}`);
      this.bound[field] = variable.name;
    },
    // As Figma: appending a child it already holds moves it to the end; a child of another parent leaves it.
    appendChild(child) {
      if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child), 1);
      this.children.push(child);
      child.parent = this;
    },
    insertChild(index, child) {
      if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child), 1);
      this.children.splice(index, 0, child);
      child.parent = this;
    },
    remove() {
      if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1);
      this.parent = null;
      this.removed = true;
    },
    resize(w, h) { this.width = w; this.height = h; },
    resizeWithoutConstraints(w, h) { this.width = w; this.height = h; },
    findAll(match) {
      const all = (x) => (x.children ?? []).flatMap((c) => [c, ...all(c)]);
      return all(this).filter(match);
    },
    // As Figma: the defaults a new node reads, so that a write of the same value can be told apart.
    ...NODE_DEFAULTS.all,
    ...(NODE_DEFAULTS[type] ?? {}),
    getSharedPluginData(namespace, key) { return this.data[`${namespace}/${key}`] ?? ''; },
    setSharedPluginData(namespace, key, value) { writes.count += 1; this.data[`${namespace}/${key}`] = value; },
    ...extra,
  }));
  // Every write to a node, counted: a field set, a binding, a move, a swap… (#148 step 3).
  function register(n) {
    const counted = new Proxy(n, {
      set(target, field, value) {
        writes.count += 1;
        writes.by[`${target.type}.${String(field)}`] = (writes.by[`${target.type}.${String(field)}`] ?? 0) + 1;
        target[field] = value;
        return true;
      },
    });
    everyNode.set(n.id, counted);
    return counted;
  }
  // As Figma: a minimum or maximum size only on an auto layout frame or its child.
  function limited(n) {
    const values = {};
    for (const field of ['minWidth', 'minHeight', 'maxWidth', 'maxHeight']) {
      Object.defineProperty(n, field, {
        get: () => values[field] ?? null,
        set(v) {
          const auto = (x) => x && x.layoutMode !== undefined && x.layoutMode !== 'NONE';
          if (!auto(n) && !auto(n.parent)) throw new Error(`in set_${field}: Can only set ${field} on auto layout nodes and their children`);
          values[field] = v;
        },
      });
    }
    return n;
  }
  const text = () => {
    const t = node('TEXT', {
      textStyleId: '',
      async setTextStyleIdAsync(styleId) {
        const style = textStyles.find((st) => st.id === styleId);
        if (!style) throw new Error(`no text style ${styleId}`);
        if (!loadedFonts.has(JSON.stringify(style.fontName))) throw new Error('font not loaded');
        // Applying a style sets the text's fields from it and drops the variables bound on them.
        this.textStyleId = styleId;
        this.fontName = style.fontName;
        this.fontSize = style.fontSize;
        this.bound = {};
      },
    });
    let characters = '';
    Object.defineProperty(t, 'characters', {
      get: () => characters,
      set(v) {
        if (!loadedFonts.has(JSON.stringify(t.fontName))) throw new Error('font not loaded');
        characters = v;
      },
    });
    return t;
  };
  const page = node('PAGE', { name: 'Page 1', async loadAsync() {} });
  const findById = (wanted) => {
    const all = (x) => (x.children ?? []).flatMap((c) => [c, ...all(c)]);
    return figma.root.children.flatMap((p) => all(p)).find((n) => n.id === wanted);
  };

  const messages = [];
  const figma = {
    messages,
    showUI(html, options) {
      if (typeof html !== 'string' || !options.themeColors) throw new Error('showUI: the window and its theme colors');
    },
    ui: {
      onmessage: null,
      postMessage(message) {
        messages.push(message);
        // The window's Close button, once the summary is shown.
        if (message.type === 'finished') setTimeout(() => figma.ui.onmessage({ type: 'close' }), 0);
      },
    },
    notify() {},
    mixed: Symbol('mixed'),
    root: { children: [page] },
    currentPage: page,
    viewport: { scrollAndZoomIntoView() {} },
    async setCurrentPageAsync(p) { figma.currentPage = p; },
    async loadFontAsync(font) {
      if (!(fonts[font.family] ?? []).includes(font.style)) throw new Error('no such font');
      loadedFonts.add(JSON.stringify(font));
    },
    createPage() {
      const p = node('PAGE', { async loadAsync() {} });
      figma.root.children.push(p);
      return p;
    },
    createComponent: () => node('COMPONENT', {
      createInstance() {
        const properties = this.parent?.properties ?? {};
        const componentProperties = Object.fromEntries(Object.entries(properties).map(([name, p]) => [this.parent.keys[name], { type: p.type, value: p.value }]));
        // As Figma: an instance holds a copy of its component's layers.
        const copy = (from, to) => (from.children ?? []).forEach((c) => {
          const layer = node(c.type, { name: c.name, fills: c.fills, strokes: c.strokes, width: c.width, height: c.height, fontName: c.fontName, characters: c.characters, componentPropertyReferences: c.componentPropertyReferences, ...(c.type === 'INSTANCE' ? { getMainComponentAsync: () => c.getMainComponentAsync() } : {}) });
          to.appendChild(layer);
          copy(c, layer);
        });
        let main = this;
        const instance = node('INSTANCE', {
          async getMainComponentAsync() { return main; },
          swapComponent(component) {
            if (component.type !== 'COMPONENT') throw new Error('swapComponent: not a component');
            writes.count += 1;
            main = component;
          },
          componentProperties,
          setProperties(change) {
            writes.count += 1;
            for (const [key, value] of Object.entries(change)) {
              if (!(key in componentProperties)) throw new Error(`no property ${key}`);
              componentProperties[key].value = value;
            }
          },
        });
        // As Figma with documentAccess dynamic-page (the manifest's): mainComponent cannot be read.
        Object.defineProperty(instance, 'mainComponent', {
          get() { throw new Error('in get_mainComponent: Cannot call with documentAccess: dynamic-page. Use node.getMainComponentAsync instead.'); },
        });
        copy(this, instance);
        return instance;
      },
    }),
    createFrame: () => node('FRAME'),
    createEllipse: () => node('ELLIPSE'),
    createVector: () => {
      // As Figma: a new vector has a 1 px black stroke.
      const v = node('VECTOR', { strokes: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }], strokeWeight: 1 });
      let paths = [];
      Object.defineProperty(v, 'vectorPaths', {
        get: () => paths,
        set(list) {
          // As Figma: absolute M, L, Q, C and Z commands only, separated from their numbers.
          for (const { data } of list) if (!/^(\s*([MLQCZ])(\s+-?\d*\.?\d+)*)+\s*$/.test(data)) throw new Error(`Invalid path data: ${data}`);
          paths = list;
        },
      });
      return v;
    },
    createText: text,
    async getLocalTextStylesAsync() { return [...textStyles]; },
    // As Figma: a published component set of a team library, by its key; here the Material Symbols library's
    // shape (#148 step 1c): Size x Fill x Grade variants, each one vector named Vector.
    async importComponentSetByKeyAsync(key) {
      if (!library) throw new Error('Could not find a published component set with the key');
      const glyph = Object.entries(MATERIAL_SYMBOLS.icons).find(([, k]) => k === key)?.[0];
      if (!glyph) throw new Error(`no component set ${key}`);
      const set = node('COMPONENT_SET', { name: `icons/${glyph}`, remote: true, key });
      for (const size of ['20px', '24px', '40px', '48px']) for (const fill of ['false', 'true']) for (const grade of ['normal', 'emphasis']) {
        const variant = figma.createComponent();
        variant.name = `Size=${size}, Fill=${fill}, Grade=${grade}`;
        variant.variantProperties = { Size: size, Fill: fill, Grade: grade };
        variant.width = variant.height = parseFloat(size);
        const vector = node('VECTOR', { name: 'Vector', fills: [{ type: 'SOLID' }] });
        variant.appendChild(vector);
        set.appendChild(variant);
      }
      return set;
    },
    createTextStyle() {
      const style = node('TEXT_STYLE', { description: '' });
      textStyles.push(style);
      return style;
    },
    combineAsVariants(nodes, parent) {
      for (const n of nodes) n.variantProperties = Object.fromEntries(n.name.split(', ').map((pair) => pair.split('=')));
      let added = 0;
      const set = node('COMPONENT_SET', {
        properties: {},
        // As Figma: a property's key is its name and an id, given when it is added.
        keys: {},
        addComponentProperty(name, type, value) {
          // As Figma: an INSTANCE_SWAP property's default is the id of a component.
          if (type === 'INSTANCE_SWAP' && !findById(value)?.type?.startsWith('COMPONENT')) throw new Error(`${name}: the default of an instance swap property is a component id`);
          if (name in this.properties) throw new Error(`${name}: added twice`);
          this.properties[name] = { type, value };
          this.keys[name] = `${name}#${++added}:${next}`;
          return this.keys[name];
        },
        editComponentProperty(key, { defaultValue }) {
          const name = Object.keys(this.keys).find((n) => this.keys[n] === key);
          if (!name) throw new Error(`no property ${key}`);
          this.properties[name].value = defaultValue;
          return key;
        },
        deleteComponentProperty(key) {
          const name = Object.keys(this.keys).find((n) => this.keys[n] === key);
          if (!name) throw new Error(`no property ${key}`);
          delete this.properties[name];
          delete this.keys[name];
        },
      });
      // A getter here: node() spreads its extra fields, which would read it once.
      Object.defineProperty(set, 'componentPropertyDefinitions', {
        get: () => Object.fromEntries(Object.entries(set.properties).map(([name, p]) => [set.keys[name], { type: p.type, defaultValue: p.value }])),
      });
      nodes.forEach((n) => set.appendChild(n));
      parent.appendChild(set);
      return set;
    },
    variables: {
      async getLocalVariableCollectionsAsync() { return [...collections]; },
      async getLocalVariablesAsync() { return [...variables]; },
      createVariableCollection(name) {
        const c = {
          id: id(),
          name,
          modes: [{ modeId: id(), name: 'Mode 1' }],
          renameMode(modeId, n) { this.modes.find((m) => m.modeId === modeId).name = n; },
          addMode(n) {
            const modeId = id();
            this.modes.push({ modeId, name: n });
            return modeId;
          },
        };
        collections.push(c);
        return c;
      },
      createVariable(name, collection, type) {
        if (typeof collection !== 'object') throw new Error('pass the collection, not its id');
        if (variables.some((v) => v.variableCollectionId === collection.id && v.name === name)) throw new Error(`duplicate variable ${name}`);
        let scopes = ['ALL_SCOPES'];
        const data = {};
        const v = {
          id: id(),
          // As Figma: a key, stable over the variable's lifetime, that a file using the published library imports it by.
          key: `key-${id()}`,
          name,
          getSharedPluginData: (namespace, key) => data[`${namespace}/${key}`] ?? '',
          setSharedPluginData: (namespace, key, value) => { data[`${namespace}/${key}`] = value; },
          resolvedType: type,
          variableCollectionId: collection.id,
          valuesByMode: {},
          codeSyntax: {},
          get scopes() { return scopes; },
          set scopes(list) {
            if (list.some((s) => !SCOPES[type].includes(s))) throw new Error(`invalid scopes ${list} for ${type}`);
            if (list.includes('ALL_SCOPES') && list.length > 1) throw new Error('ALL_SCOPES must be alone');
            scopes = list;
          },
          setValueForMode(modeId, value) {
            if (!collection.modes.some((m) => m.modeId === modeId)) throw new Error('unknown mode');
            const ok = value?.type === 'VARIABLE_ALIAS'
              || (type === 'COLOR' && ['r', 'g', 'b', 'a'].every((k) => typeof value[k] === 'number'))
              || (type === 'FLOAT' && typeof value === 'number')
              || (type === 'STRING' && typeof value === 'string');
            if (!ok) throw new Error(`invalid ${type} value for ${name}: ${JSON.stringify(value)}`);
            this.valuesByMode[modeId] = value;
          },
          setVariableCodeSyntax(platform, syntax) { this.codeSyntax[platform] = syntax; },
        };
        variables.push(v);
        return v;
      },
      createVariableAlias: (v) => ({ type: 'VARIABLE_ALIAS', id: v.id }),
      setBoundVariableForPaint(paint, field, v) {
        if (!variables.includes(v)) throw new Error('not a variable');
        return { ...paint, boundVariables: { [field]: { type: 'VARIABLE_ALIAS', id: v.id } } };
      },
    },
  };
  return { figma, collections, variables, textStyles, page, everyNode, writes };
}

function runPlugin(fake, ids = ['button'], { command = '', every = false, change = (plan) => plan, fingerprints = true } = {}) {
  // As `pnpm figma:export <id>`: the components their instances use are drawn too.
  const closure = (list) => [...new Set(list.flatMap((id) => [...closure(BLUEPRINTS[id].uses ?? []), id]))];
  ids = closure(ids);
  const source = fs.readFileSync(path.join(ROOT, PATHS.figma, 'src/plugin.js'), 'utf8');
  // As build.mjs: each component carries its fingerprint, computed once the plan is final.
  const base = change(every ? withEveryVariable(loaded, pluginPlan(loaded, ids.map(specOf), BLUEPRINTS)) : pluginPlan(loaded, ids.map(specOf), BLUEPRINTS));
  const plan = fingerprints ? withFingerprints(base, source) : base;
  fake.figma.command = command;
  const logs = [];
  const closed = new Promise((resolve) => { fake.figma.closePlugin = resolve; });
  new Function('figma', 'console', 'PLAN', '__html__', source)(fake.figma, { warn: (m) => logs.push(m) }, plan, '<!doctype html>');
  return closed.then((message) => ({ message, logs, plan }));
}

const FONTS = { Inter: ['Regular', 'Medium', 'Semi Bold'], 'Fragment Mono': ['Regular'] };

test('the plugin creates the variables and draws the Button bound to them', async () => {
  const fake = fakeFigma({ fonts: FONTS });
  const { message, logs, plan } = await runPlugin(fake);
  assert.deepEqual(logs, []);
  assert.equal(fake.figma.root.children.find((p) => p.name === 'Button').children.length, 1);
  // The Button draws the Icon it uses too (#148 step 1c).
  const variants = plan.components.reduce((n, c) => n + c.variants.length, 0);
  assert.deepEqual(plan.components.map((c) => c.id), ['icon', 'button']);
  assert.equal(message, `Quantum: 2 components drawn (${variants} variants), ${plan.variables.variables.length} variables, ${plan.textStyles.length} text styles.`);
  assert.deepEqual(fake.collections.map((c) => [c.name, c.modes.map((m) => m.name)]), [
    ['Quantum / 1. Raw', ['Value']],
    ['Quantum / 2. Semantic', ['Light', 'Dark']],
    ['Quantum / 3. Component', ['Value']],
  ]);
  // Every tier is published, raw included, so that projects can alias it (#148 step 7).
  assert.ok([...fake.collections, ...fake.variables].every((x) => x.hiddenFromPublishing === false));
  const byName = new Map(fake.variables.map((v) => [v.name, v]));
  const fill = byName.get('button/container/background/accent/neutral/default');
  assert.equal(Object.values(fill.valuesByMode)[0].id, byName.get('global/bg/accent/neutral/default').id);
  assert.equal(fill.codeSyntax.WEB, 'var(--button-container-background-accent-neutral-default)');

  const page = fake.figma.root.children.find((p) => p.name === 'Button');
  const set = page.children[0];
  assert.equal(set.type, 'COMPONENT_SET');
  assert.deepEqual(Object.keys(set.properties), ['Label', 'Trailing icon swap', 'Leading icon swap']);
  // An icon slot is an instance of the Icon placeholder, swapped through its property, whose default is that
  // placeholder; it is sized by the Button, its `Vector` layer colored by the label (#148 step 1c).
  const placeholder = fake.figma.root.children.find((p) => p.name === 'Icon').children[0].children[0];
  assert.equal(set.properties['Leading icon swap'].value, placeholder.id);
  const withIcon = set.children.find((n) => n.name === 'Emphasis=accent, Intent=neutral, Size=small, Leading icon=true, Trailing icon=false, State=default');
  const slot = withIcon.children.find((n) => n.name === 'icon-start');
  assert.equal(slot.type, 'INSTANCE');
  assert.equal(await slot.getMainComponentAsync(), placeholder);
  assert.deepEqual(slot.componentPropertyReferences, { mainComponent: set.keys['Leading icon swap'] });
  assert.equal(slot.bound.width, 'button/icon/size/small');
  const glyph = slot.children.find((n) => n.name === 'Vector');
  assert.equal(glyph.fills[0].boundVariables.color.id, byName.get('button/label/color/accent/neutral/default').id);
  assert.deepEqual(slot.children.map((n) => n.name), ['Vector']);
  // Colored by its fill alone: no stroke (Figma's default one removed).
  assert.deepEqual(placeholder.children[0].strokes, []);
  assert.equal(placeholder.children[0].fills.length, 1);
  const first = set.children[0];
  assert.equal(first.minHeight, 36);
  assert.equal(first.bound.minHeight, 'button/container/min-height/medium');
  assert.equal(first.bound.paddingLeft, 'button/container/padding-inline/medium');
  assert.equal(first.fills[0].boundVariables.color.id, byName.get('button/container/background/subtle/neutral/default').id);
  const label = first.children.find((n) => n.name === 'label');
  assert.equal(label.characters, 'Button');
  assert.deepEqual(label.componentPropertyReferences, { characters: set.keys.Label });
  // Its typography comes from its text style alone (#148 step 8).
  assert.equal(label.textStyleId, fake.textStyles.find((st) => st.name === 'Label compact/md/Medium').id);
  assert.equal(label.bound.fontSize, undefined);
  const focus = set.children.find((n) => n.name.includes('State=focus-visible'));
  assert.equal(focus.children.find((n) => n.name === 'focus-ring').bound.strokeWeight, 'button/container/outline-width/focus-visible');
});

/** Every node of a tree, the tree's root first. */
const treeOf = (n) => [n, ...(n.children ?? []).flatMap(treeOf)];
/** The ids of a tree's nodes, by their path of names. */
const idsOf = (root) => {
  const out = {};
  const walk = (n, at) => { out[at] = n.id; (n.children ?? []).forEach((c) => walk(c, `${at}/${c.name}`)); };
  walk(root, root.name);
  return out;
};

test('a component set drawn from the same plan is left as it is; an update in place keeps every id and writes little (#148 step 3)', async () => {
  const fake = fakeFigma({ fonts: FONTS });
  await runPlugin(fake);
  const drawing = fake.writes.count;
  const count = fake.variables.length;
  const page = fake.figma.root.children.find((p) => p.name === 'Button');
  const before = idsOf(page.children[0]);
  const keys = { ...page.children[0].keys };

  // The same plan: its fingerprint matches, nothing is redrawn.
  fake.writes.count = 0;
  const again = await runPlugin(fake);
  assert.deepEqual(again.logs, []);
  assert.equal(again.message, `Quantum: 2 components up to date, ${again.plan.variables.variables.length} variables, ${again.plan.textStyles.length} text styles.`);
  assert.equal(fake.variables.length, count);
  const unchanged = fake.writes.count;

  // Without fingerprints, every set is updated in place: the same nodes, and only what differs is written.
  fake.writes.count = 0;
  fake.writes.by = {};
  const { message, logs, plan } = await runPlugin(fake, ['button'], { fingerprints: false });
  assert.deepEqual(logs, []);
  const variants = plan.components.reduce((n, c) => n + c.variants.length, 0);
  assert.equal(message, `Quantum: 2 components updated (${variants} variants), ${plan.variables.variables.length} variables, ${plan.textStyles.length} text styles.`);
  const updating = fake.writes.count;

  assert.equal(unchanged, 0);
  assert.ok(updating < drawing / 20, `${updating} writes to update, ${drawing} to draw`);
  // The same set, variants and layers: instances keep their main component and the overrides of its layers.
  assert.equal(page.children.length, 1);
  const set = page.children[0];
  assert.deepEqual(idsOf(set), before);
  // The same properties: instances keep the values they set.
  assert.deepEqual(set.keys, keys);
  // Redrawn as the first time: bound, referenced, one focus ring.
  const first = set.children[0];
  assert.equal(first.bound.paddingLeft, 'button/container/padding-inline/medium');
  assert.deepEqual(first.children.find((n) => n.name === 'label').componentPropertyReferences, { characters: set.keys.Label });
  const focus = set.children.find((n) => n.name.includes('State=focus-visible'));
  assert.equal(focus.children.filter((n) => n.name === 'focus-ring').length, 1);
});

test('every component updated in place keeps the ids of its layers, with no new warning (#148 step 3)', async () => {
  const fake = fakeFigma({ fonts: FONTS });
  const ids = Object.keys(BLUEPRINTS);
  const first = await runPlugin(fake, ids);
  const sets = () => fake.figma.root.children.flatMap((p) => p.children.filter((n) => n.type === 'COMPONENT_SET'));
  const before = Object.fromEntries(sets().map((set) => [set.name, idsOf(set)]));
  fake.writes.count = 0;
  fake.writes.by = {};
  const second = await runPlugin(fake, ids, { fingerprints: false });
  // The stand-in library is imported again on each run (in Figma, its remote sets): its nodes aside, nothing differs.
  const ours = Object.entries(fake.writes.by).filter(([field]) => !/^(COMPONENT|VECTOR)\.(name|variantProperties|width|height|parent)$/.test(field) || !field);
  assert.deepEqual(ours, []);
  assert.match(second.message, /^Quantum: \d+ components updated/);
  assert.deepEqual(second.logs.filter((m) => !first.logs.includes(m)), []);
  for (const set of sets()) assert.deepEqual(idsOf(set), before[set.name], set.name);
});

test('an update in place follows the plan: layers, bindings, variants and properties (#148 step 3)', async () => {
  const fake = fakeFigma({ fonts: FONTS });
  await runPlugin(fake);
  const page = fake.figma.root.children.find((p) => p.name === 'Button');
  const set = page.children[0];
  // A designer renamed the set: it is found by its tag.
  set.name = 'Our button';
  const first = set.children[0];
  const label = first.children.find((n) => n.name === 'label');
  const removed = set.children[set.children.length - 1];
  const { logs } = await runPlugin(fake, ['button'], {
    change(plan) {
      const button = plan.components.find((c) => c.id === 'button');
      // A variant gone, a field no longer bound, a layer gone, a property gone.
      button.variants = button.variants.slice(0, -1);
      delete button.variants[0].root.bind.paddingLeft;
      button.variants[0].root.children = button.variants[0].root.children.filter((n) => n.name !== 'icon-start');
      button.properties = button.properties.filter((p) => p.name !== 'Trailing icon swap');
      return plan;
    },
  });
  assert.equal(page.children.length, 1);
  assert.equal(set.name, 'Button');
  assert.equal(set.children[0], first);
  assert.equal(first.children.find((n) => n.name === 'label'), label);
  assert.equal(first.bound.paddingLeft, undefined);
  assert.equal(first.bound.paddingRight, 'button/container/padding-inline/medium');
  assert.ok(!first.children.some((n) => n.name === 'icon-start'));
  assert.ok(!('Trailing icon swap' in set.properties));
  // The variant gone is kept, below the others, for the instances that may still show it.
  assert.ok(set.children.includes(removed));
  assert.ok(removed.y >= Math.max(...set.children.filter((c) => c !== removed).map((c) => c.y + c.height)));
  assert.deepEqual(logs, [`Quantum: 1 variant of Button no longer in the design system, kept below the others (delete it once nothing uses it): ${removed.name}.`]);
});

test('a variable is tagged with its token path and found by it, even renamed by hand (#148 step 2)', async () => {
  const fake = fakeFigma({ fonts: FONTS });
  await runPlugin(fake, ['badge'], { command: 'variables', every: true });
  const byName = () => new Map(fake.variables.map((v) => [v.name, v]));
  assert.ok(fake.variables.every((v) => v.getSharedPluginData('quantum', 'token') === v.name.split('/').join('.')));
  const gap = byName().get('badge/container/background/accent/neutral');
  const id = gap.id;
  gap.name = 'my gap';
  const count = fake.variables.length;
  const { logs } = await runPlugin(fake, ['badge'], { command: 'variables', every: true });
  // The same variable, so every layer bound to it stays bound; the repository names it again.
  assert.equal(fake.variables.length, count);
  assert.equal(byName().get('badge/container/background/accent/neutral').id, id);
  assert.ok(!byName().has('my gap'));
  assert.deepEqual(logs, ['Quantum: Variable "my gap" renamed back to "badge/container/background/accent/neutral", its token\'s name.']);
});

test('a variable of the Quantum collections that no token produces is reported and left as it is (#148 step 2)', async () => {
  const fake = fakeFigma({ fonts: FONTS });
  await runPlugin(fake, ['badge'], { command: 'variables', every: true });
  const component = fake.collections.find((c) => c.name === 'Quantum / 3. Component');
  // A token deleted from the repository, tagged by an earlier run; one never tagged; one in a project's own collection.
  const gone = fake.figma.variables.createVariable('badge/container/old-gap', component, 'FLOAT');
  gone.setSharedPluginData('quantum', 'token', 'badge.container.old-gap');
  fake.figma.variables.createVariable('badge/container/older-gap', component, 'FLOAT');
  fake.figma.variables.createVariable('brand/primary', fake.figma.variables.createVariableCollection('Project'), 'COLOR');
  const { message, logs } = await runPlugin(fake, ['badge'], { command: 'variables', every: true });
  assert.match(message, /1 warning/);
  assert.equal(logs[0], 'Quantum: variables no token produces any more, left as they are:\nbadge/container/old-gap\nbadge/container/older-gap');
  assert.equal(logs[1], 'Quantum: 2 variables of the Quantum collections match no token any more, left as they are (delete them once nothing uses them): badge/container/old-gap, badge/container/older-gap.');
  assert.ok(fake.variables.some((v) => v.name === 'badge/container/old-gap'));
});

test('the components need no icon font: their icons are instances (#148 step 1c)', async () => {
  assert.ok(!('Material Symbols Outlined' in FONTS));
  const fake = fakeFigma({ fonts: FONTS });
  // Content icons (the Icon Button's, the Text field's leading one) and the components' own glyphs.
  const { message, logs } = await runPlugin(fake, ['icon-button', 'accordion', 'text-field']);
  assert.deepEqual(logs, []);
  assert.doesNotMatch(message, /warning|failed/);
  assert.ok(![...fake.everyNode.values()].some((n) => n.type === 'TEXT' && n.fontName && n.fontName.family.startsWith('Material Symbols')));
});

test('the plugin draws every component, instances of the components they use included', async () => {
  const fake = fakeFigma({ fonts: FONTS });
  const { message, logs, plan } = await runPlugin(fake, Object.keys(BLUEPRINTS));
  assert.deepEqual(logs, []);
  assert.doesNotMatch(message, /warning|no component drawn|kept|failed/);
  for (const c of plan.components) {
    const page = fake.figma.root.children.find((p) => p.name === c.page);
    assert.equal(page.children[0].children.length, c.variants.length, c.id);
  }
});

test('the fields\' label row wraps, the label hugging up to the field\'s width; their description says how to keep the mark after the last word', async () => {
  // The Select has the field family's label row since #103 step 31.
  for (const id of ['text-field', 'number-field', 'search-field', 'textarea', 'select']) {
    const plan = figmaComponent(loaded, specOf(id), BLUEPRINTS[id]);
    const row = findNode(plan.variants[0].root, 'label-row');
    assert.equal(row.wrap, true, id);
    assert.equal(row.children.find((c) => c.name === 'label').maxWidth, 240, id);
    assert.match(plan.note, /hide Mark and type the mark at the end of the label/, id);
  }
  // No other component takes a note, a wrap or a max width it did not ask for.
  const button = figmaComponent(loaded, specOf('button'), BLUEPRINTS.button);
  assert.equal(button.note, null);
  assert.equal(findNode(button.variants[0].root, 'label').maxWidth, undefined);
  // The Checkbox and the groups end their label or legend with the mark in a wrapping row, with no max width (#103 step 31).
  for (const [id, name, text] of [['checkbox', 'label-row', 'label'], ['checkbox-group', 'legend-row', 'legend'], ['radio-group', 'legend-row', 'legend']]) {
    const plan = figmaComponent(loaded, specOf(id), BLUEPRINTS[id]);
    const row = findNode(plan.variants[0].root, name);
    assert.equal(row.wrap, true, id);
    assert.deepEqual(row.children.map((c) => c.name), [text, 'mark'], id);
    assert.deepEqual(plan.properties.find((p) => p.name === 'Mark'), { name: 'Mark', kind: 'BOOLEAN', default: true }, id);
  }
  const fake = fakeFigma({ fonts: FONTS });
  const { logs } = await runPlugin(fake, ['search-field']);
  assert.deepEqual(logs, []);
  const set = fake.figma.root.children.find((p) => p.name === 'Search field').children[0];
  assert.match(set.description, /^.+ To keep "\(optional\)" right after a long label's last word, .+ Quantum search-field /);
  const row = findNode(set.children[0], 'label-row');
  assert.equal(row.layoutWrap, 'WRAP');
  assert.equal(findNode(row, 'label').maxWidth, 240);
});

test('the plugin reports its progress to its window, then waits for Close', async () => {
  const fake = fakeFigma({ fonts: FONTS });
  const { plan } = await runPlugin(fake);
  const messages = fake.figma.messages;
  assert.deepEqual(messages.slice(0, 2).map((m) => [m.type, m.status]), [['variables', 'running'], ['variables', 'done']]);
  const button = messages.filter((m) => m.type === 'component' && m.id === 'button');
  const total = plan.components.find((c) => c.id === 'button').variants.length;
  assert.deepEqual([button[0].status, button[0].drawn], ['running', 0]);
  assert.ok(button.some((m) => m.status === 'running' && m.drawn > 0), 'progress while drawing');
  assert.deepEqual([button.at(-1).status, button.at(-1).drawn, button.at(-1).total], ['done', total, total]);
  assert.equal(messages.at(-1).type, 'finished');
  assert.deepEqual(messages.at(-1).warnings, []);
});

test('"Variables only" creates every token\'s variable and draws nothing (#148 step 1b)', async () => {
  assert.deepEqual(MANIFEST.menu.map((m) => m.command), ['components', 'variables']);
  const fake = fakeFigma({ fonts: FONTS });
  const { message, logs, plan } = await runPlugin(fake, ['button'], { command: 'variables', every: true });
  assert.deepEqual(logs, []);
  assert.equal(fake.figma.root.children.find((p) => p.name === 'Button'), undefined);
  assert.equal(fake.variables.length, plan.variables.variables.length);
  assert.ok(plan.variables.variables.length > plan.reached.length);
  // Tokens no drawn slot reads are there too (the components' command leaves them out).
  const names = new Set(fake.variables.map((v) => v.name));
  for (const name of ['space/2', 'text-field/asterisk/color/default']) assert.ok(names.has(name), name);
  assert.deepEqual(fake.collections.map((c) => [c.name, c.modes.map((m) => m.name)]), [
    ['Quantum / 1. Raw', ['Value']],
    ['Quantum / 2. Semantic', ['Light', 'Dark']],
    ['Quantum / 3. Component', ['Value']],
  ]);
  assert.equal(message, `Quantum: ${plan.variables.variables.length} variables in 3 collections, ${plan.textStyles.length} text styles, no component drawn.`);
  assert.equal(fake.textStyles.length, plan.textStyles.length);
  assert.equal(fake.figma.messages.find((m) => m.type === 'command').command, 'variables');
});

test('"Variables and components" creates only the variables its components bind', async () => {
  const fake = fakeFigma({ fonts: FONTS });
  const { message, plan } = await runPlugin(fake, ['button'], { command: 'components', every: true });
  assert.equal(fake.variables.length, plan.reached.length);
  assert.deepEqual(new Set(fake.variables.map((v) => v.name)), new Set(plan.reached));
  assert.match(message, new RegExp(`, ${plan.reached.length} variables, ${plan.textStyles.length} text styles\\.$`));
});

test('a component that cannot be drawn fails alone; the others are drawn', async () => {
  const fake = fakeFigma({ fonts: FONTS });
  const createEllipse = fake.figma.createEllipse;
  fake.figma.createEllipse = () => { throw new Error('no ellipse today'); };
  const { message } = await runPlugin(fake, ['badge', 'spinner']);
  fake.figma.createEllipse = createEllipse;
  const finals = fake.figma.messages.filter((m) => m.type === 'component' && m.status !== 'running').map((m) => [m.id, m.status]);
  assert.deepEqual(finals, [['badge', 'done'], ['spinner', 'failed']]);
  assert.match(message, /1 component drawn \(24 variants\), 1 failed, .* 1 warning,/);
});

test('the plugin window is built with the design system', () => {
  const plan = pluginPlan(loaded, ['icon', 'button', 'badge'].map(specOf), BLUEPRINTS);
  const html = renderUi(plan, { fonts: '', css: '' });
  for (const c of ['variables', 'icon', 'button', 'badge']) assert.match(html, new RegExp(`class="qf-row" data-key="${c}"`));
  assert.match(html, /class="ds-progress-bar"/);
  assert.match(html, /<button [^>]*class="ds-button"[^>]*id="qf-close"|<button [^>]*id="qf-close"[^>]*class="ds-button/);
  assert.equal((html.match(/class="ds-badge"/g) ?? []).length, 4);
  // Its own layout follows the docs site's rules: semantic tokens only.
  const vars = { raw: new Set(), semantic: new Set(), component: new Set() };
  for (const tier of loaded.tiers) for (const t of tier.tokens) {
    try {
      for (const [name] of cssDeclarations(t, loaded.byPath, loaded.config.css)) vars[tier.name]?.add(name);
    } catch { /* reported by validate */ }
  }
  const css = fs.readFileSync(path.join(ROOT, PATHS.figma, 'src/ui/ui.css'), 'utf8');
  assert.deepEqual(checkSiteCss(css, vars, { own: /^--qf-/, who: 'the plugin window' }).filter((p) => p.level === 'error'), []);
});

test('every text style token is a Figma text style bound to its members, and a text carries its token\'s style alone (#148 step 8)', async () => {
  const text = figmaTextStyles(loaded);
  const names = text.styles.map((st) => st.name);
  assert.equal(names.length, loaded.all.filter((t) => t.type === 'typography' && t.segments[0] === 'text').length);
  for (const name of ['Display', 'Heading/1', 'Heading/6', 'Paragraph/md/Regular', 'Label/md/Medium', 'Label compact/md/Medium', 'Form/Label/Small', 'Code/md']) assert.ok(names.includes(name), name);
  assert.equal(textStyleName('text.label-compact.xs.medium'), 'Label compact/xs/Medium');
  assert.equal(textStyleOf(loaded, 'button.label.typography.large'), 'Label compact/md/Medium');
  const h1 = text.styles.find((st) => st.name === 'Heading/1');
  assert.deepEqual([h1.fontFamily, h1.fontSize, h1.fontWeight, h1.letterSpacing], ['text/heading/1/font-family', 'text/heading/1/font-size', 'text/heading/1/font-weight', 'text/heading/1/letter-spacing']);
  assert.deepEqual(h1.lineHeight, { unit: 'PERCENT', value: 120 });

  const fake = fakeFigma({ fonts: FONTS });
  const { logs, plan } = await runPlugin(fake);
  assert.deepEqual(logs, []);
  // Every style is created, a component drawing it or not, with its fields bound.
  assert.equal(fake.textStyles.length, plan.textStyles.length);
  const display = fake.textStyles.find((st) => st.name === 'Display');
  assert.deepEqual(display.fontName, { family: 'Inter', style: 'Semi Bold' });
  assert.equal(display.bound.fontSize, 'text/display/font-size');
  // A Button label carries its style alone: no typography variable of its own, which Figma would put in the style's place.
  const texts = (n) => (n.type === 'TEXT' ? [n] : (n.children ?? []).flatMap(texts));
  const label = texts(fake.figma.root.children.find((p) => p.name === 'Button').children[0])[0];
  assert.equal(label.textStyleId, fake.textStyles.find((st) => st.name === 'Label compact/md/Medium').id);
  for (const field of ['fontFamily', 'fontSize', 'fontWeight', 'letterSpacing']) assert.equal(label.bound[field], undefined, field);

  // Running it again updates the styles in place.
  await runPlugin(fake);
  assert.equal(fake.textStyles.length, plan.textStyles.length);
});

test('a frame without auto layout gets its bound minimum once in its parent: the vertical Divider\'s line', async () => {
  const fake = fakeFigma({ fonts: FONTS });
  const { logs } = await runPlugin(fake, ['divider']);
  assert.deepEqual(logs, []);
  const all = (n) => [n, ...(n.children ?? []).flatMap(all)];
  const lines = all(fake.figma.root.children.find((p) => p.name === 'Divider')).filter((n) => n.name === 'container' && n.bound.minHeight);
  assert.ok(lines.length > 0);
  for (const line of lines) {
    assert.match(line.bound.minHeight, /^divider\/container\/min-height\//);
    assert.equal(typeof line.minHeight, 'number');
  }
});

test('the Dropdown draws its chevron from the Material Symbols library and its item icons as the Icon placeholder (#148 step 1c)', async () => {
  const fake = fakeFigma({ fonts: FONTS });
  const { logs, plan } = await runPlugin(fake, ['dropdown']);
  assert.deepEqual(logs, []);
  const dropdown = plan.components.find((c) => c.id === 'dropdown');
  assert.deepEqual(dropdown.symbols, [{ glyph: 'expand_more', key: MATERIAL_SYMBOLS.icons.expand_more }]);
  const set = fake.figma.root.children.find((p) => p.name === 'Dropdown').children[0];
  const expanded = set.children.find((n) => n.name.includes('State=expanded'));
  const all = (n) => [n, ...(n.children ?? []).flatMap(all)];
  // An item icon is the example's content: the placeholder, sized by the item and colored by its label, with no swap property.
  const icon = all(expanded).find((n) => n.name === 'item-icon');
  assert.equal(icon.type, 'INSTANCE');
  assert.equal((await icon.getMainComponentAsync()).parent.name, 'Icon');
  assert.match(icon.bound.width, /^dropdown\/item-icon\/size/);
  assert.ok(icon.children.find((n) => n.name === 'Vector').fills[0].boundVariables.color.id);
  assert.deepEqual(icon.componentPropertyReferences, { visible: set.keys['Show item icon'] });
  assert.ok(!dropdown.properties.some((p) => p.kind === 'INSTANCE_SWAP'));
  // The trigger's trailing icon, the component's chevron, is swapped for expand_more through the Button's property.
  const trigger = expanded.children.find((n) => n.name === 'trigger');
  const swap = Object.entries(trigger.componentProperties).find(([k]) => k.startsWith('Trailing icon swap'))[1];
  const swapped = fake.everyNode.get(swap.value);
  assert.equal(swapped.parent.name, 'icons/expand_more');
  // The smallest library size at least the Button's icon (24 px at medium, 16 px at xsmall).
  const nested = all(trigger).find((n) => n.name === 'icon-end');
  const size = parseFloat(swapped.variantProperties.Size);
  assert.ok(size >= nested.width && (size === 20 || size - nested.width < 4), `${size} for ${nested.width}`);
  assert.deepEqual([swapped.variantProperties.Fill, swapped.variantProperties.Grade], ['false', 'normal']);
});

test('without the Material Symbols library, a glyph is left as the Icon placeholder and the plugin says so', async () => {
  const fake = fakeFigma({ fonts: FONTS, library: false });
  const { logs } = await runPlugin(fake, ['dropdown']);
  assert.equal(logs.length, 1);
  assert.match(logs[0], /Could not import the icon "expand_more" from the Material Symbols library .* the Icon placeholder stands in/);
  const all = (n) => [n, ...(n.children ?? []).flatMap(all)];
  const trigger = all(fake.figma.root.children.find((p) => p.name === 'Dropdown')).find((n) => n.name === 'trigger');
  const swap = Object.entries(trigger.componentProperties).find(([k]) => k.startsWith('Trailing icon swap'))[1];
  assert.equal(fake.everyNode.get(swap.value).parent.name, 'Icon');
});
