/**
 * A component as a Figma component set bound to Figma variables: the plan that the Figma plugin
 * of packages/figma/src/plugin.js draws (`pnpm figma:export`). Pure, zero-dependency.
 *
 * Variables mirror the token tiers, one collection each (COLLECTIONS), all published: raw (no scope,
 * so in no picker, but published so that projects can alias it from their own semantic variables), semantic (one mode per token mode, light then dark; scoped by semanticScopes)
 * and component (scoped by COMPONENT_SCOPES). Each
 * token becomes one variable named after its path (`button/container/gap/medium`), a typography
 * token one variable per member (`…/typography/medium/font-size`), as in the CSS; aliases stay
 * variable aliases, so the chain component -> semantic -> raw survives in Figma. A variable's web
 * code syntax is the token's CSS custom property. A component plan holds only the tokens it reaches;
 * the plugin also carries every token's variable for its "Variables only" command (withEveryVariable).
 *
 * A component is drawn from its blueprint (packages/figma/src/blueprints/<id>.mjs, format below),
 * expanded over every configuration of its spec with the active-token rule of scripts/lib/token-map.mjs:
 * every variant binds exactly the tokens the web implementation reads for that configuration. A binding is a variable name;
 * `values` holds the resolved value of each one in the default mode, which the plugin sets first.
 */
import { cssVarName, isAlias, aliasPath, resolveContext, resolveValue } from '../../../scripts/lib/dtcg.mjs';
import { activeTokens, effectiveStates, isValueState, parseTokenPath } from '../../../scripts/lib/token-map.mjs';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

/**
 * The Material Symbols Figma library published beside Quantum: glyph -> key of its component set,
 * and the variant a glyph is drawn in (#148 step 1c).
 */
export const MATERIAL_SYMBOLS = JSON.parse(readFileSync(new URL('./material-symbols.json', import.meta.url), 'utf8'));

/** A glyph of the Material Symbols library, with the key the plugin imports it by. */
function symbolOf(id, glyph) {
  const key = MATERIAL_SYMBOLS.icons[glyph];
  if (!key) throw new Error(`${id}: "${glyph}" is no icon of the Material Symbols library (packages/figma/src/material-symbols.json)`);
  return { glyph, key };
}

/**
 * Figma variable collection of each token tier. Figma lists the collections by name, not in the
 * order they are created, so the number keeps the tier order, Raw, then Semantic, then Component:
 * in the pickers, where Raw (no scope) never shows, Semantic comes before Component (#148 step 7).
 */
export const COLLECTIONS = {
  raw: 'Quantum / 1. Raw',
  semantic: 'Quantum / 2. Semantic',
  component: 'Quantum / 3. Component',
};

/** The mode of a collection that has a single one. */
export const SINGLE_MODE = 'Value';

/** Typography members, as the CSS splits them (member -> CSS segment, DTCG type). */
const TYPOGRAPHY_MEMBERS = {
  fontFamily: { segment: 'font-family', type: 'fontFamily' },
  fontSize: { segment: 'font-size', type: 'dimension' },
  fontWeight: { segment: 'font-weight', type: 'fontWeight' },
  lineHeight: { segment: 'line-height', type: 'number' },
  letterSpacing: { segment: 'letter-spacing', type: 'dimension' },
};

/**
 * DTCG type -> Figma variable type; a type missing here (duration, cubicBezier, shadow…) has no Figma variable.
 * upstream(figma): no variable type for a duration, an easing or a shadow.
 */
const VARIABLE_TYPES = { color: 'COLOR', dimension: 'FLOAT', number: 'FLOAT', fontWeight: 'FLOAT', fontFamily: 'STRING' };

/** Component token property -> the Figma fields a variable may be applied to (its scopes). */
const COMPONENT_SCOPES = {
  background: ['FRAME_FILL', 'SHAPE_FILL'],
  'border-color': ['STROKE_COLOR'],
  'outline-color': ['STROKE_COLOR'],
  // A text, or an icon beside it, which takes its color on its `Vector` layer (#148 step 1c).
  color: ['TEXT_FILL', 'SHAPE_FILL'],
  'placeholder-color': ['TEXT_FILL', 'SHAPE_FILL'],
  'border-width': ['STROKE_FLOAT'],
  'outline-width': ['STROKE_FLOAT'],
  'border-radius': ['CORNER_RADIUS'],
  'padding-inline': ['GAP'],
  'padding-block': ['GAP'],
  'padding-inline-start': ['GAP'],
  'margin-inline': ['GAP'],
  'margin-inline-start': ['GAP'],
  gap: ['GAP'],
  'outline-offset': ['GAP'],
  'min-height': ['WIDTH_HEIGHT'],
  size: ['WIDTH_HEIGHT', 'FONT_SIZE', 'LINE_HEIGHT'],
  'font-family': ['FONT_FAMILY'],
  'font-size': ['FONT_SIZE'],
  'font-weight': ['FONT_WEIGHT'],
  'letter-spacing': ['LETTER_SPACING'],
  opacity: ['OPACITY'],
  // No Figma field takes a unitless line height (Figma reads pixels): a typography's member keeps it,
  // with no scope. The icon font's axes have no variable (#103 step 23, Q4: blueprints list them in `notDrawn`).
  'line-height': [],
};

/**
 * The only surface colors offered on strokes: those the Slider's thumb outline (`bg/level/0`, and
 * `bg/base/neutral/1` it aliases) and the Spinner's ring (its track and its arc) bind today. Each goes
 * once #153 gives its part a role that fits.
 */
const STROKED_SURFACES = new Set([
  'global/bg/level/0/default',
  'global/bg/base/neutral/1',
  'global/bg/base/neutral/3',
  'global/bg/accent/brand/default',
]);

/**
 * Semantic variable -> its scopes, from a word of its path (#148 step 6; table in the step comment,
 * checked by a designer in an issue). Valid scopes per type:
 * https://developers.figma.com/docs/plugins/api/VariableScope/. First match wins.
 */
export function semanticScopes(segments, type) {
  const has = (...words) => segments.some((s) => words.includes(s));
  const name = segments.join('/');
  if (type === 'STRING') return ['FONT_FAMILY'];
  if (type === 'COLOR') {
    if (segments[0] === 'effect') return ['EFFECT_COLOR'];
    if (segments[0] === 'brand-identity') return ['SHAPE_FILL'];
    if (name === 'color/transparent') return ['ALL_FILLS', 'STROKE_COLOR'];
    // Icons: glyphs (text), vectors (filled or stroked), a switch's thumb (a frame: #153).
    if (has('icon', 'severity-icon', 'marker', 'pointer')) return ['SHAPE_FILL', 'TEXT_FILL', 'STROKE_COLOR', 'FRAME_FILL'];
    if (has('border', 'border-color', 'axis', 'grid', 'baseline', 'separator') || name === 'color/focus/ring') return ['STROKE_COLOR', 'FRAME_FILL']; // a line drawn as a filled frame (divider, #152)
    if (has('text', 'color', 'placeholder-color', 'mark') && !has('bg', 'background')) return ['TEXT_FILL'];
    if (segments.some((s) => s.startsWith('on-'))) return ['TEXT_FILL', 'SHAPE_FILL'];
    // Surfaces are fills, never strokes, but for the few a component still strokes with (#153).
    return STROKED_SURFACES.has(name) ? ['FRAME_FILL', 'SHAPE_FILL', 'STROKE_COLOR'] : ['FRAME_FILL', 'SHAPE_FILL'];
  }
  // Sizes alias the space scale today (min-height 36 is space/36): WIDTH_HEIGHT goes once #151 is fixed.
  if (segments[0] === 'space') return ['GAP', 'WIDTH_HEIGHT'];
  if (has('gap', 'gap-expanded', 'gap-described', 'gap-inline', 'message-gap') || name === 'focus/ring/offset') return ['GAP'];
  // Sizes: an icon is an instance, sized by its width and height (#148 step 1c).
  if (segments[0] === 'size') return ['WIDTH_HEIGHT'];
  if (segments[0] === 'corner-radius') return ['CORNER_RADIUS'];
  // A stroke width, also the height of a line drawn as a frame (divider, #152).
  if (segments[0] === 'stroke-width') return ['STROKE_FLOAT', 'WIDTH_HEIGHT'];
  if (name === 'focus/ring/width') return ['STROKE_FLOAT'];
  if (segments[0] === 'opacity') return ['OPACITY'];
  if (segments[0] === 'blur' || segments[0] === 'drop-shadow') return ['EFFECT_FLOAT'];
  if (has('size', 'font-size')) return ['FONT_SIZE'];
  if (has('weight', 'font-weight')) return ['FONT_WEIGHT'];
  if (has('letter-spacing')) return ['LETTER_SPACING'];
  // A unitless line height has no Figma field (Figma reads pixels); the icon font's axes have none either.
  return [];
}

/**
 * Narrower keys first: `<component>/<part>/<property>`, then `<part>/<property>`, before the property
 * alone (COMPONENT_SCOPES), where a part draws its property on another field (#148 step 6: the
 * scopes cover every field a blueprint binds, checked by test/plan.test.mjs).
 */
const COMPONENT_PART_SCOPES = {
  // A field's text, a checkbox's mark (a stroke) and a radio's dot (a shape).
  'control/color': ['TEXT_FILL', 'SHAPE_FILL', 'STROKE_COLOR'],
  'radio-group/control/color': ['SHAPE_FILL'],
  'radio-group/legend/color': ['TEXT_FILL'],
  'radio-group/description/color': ['TEXT_FILL'],
  'radio-group/option-label/color': ['TEXT_FILL'],
  'radio-group/option-description/color': ['TEXT_FILL'],
  'radio-group/mark/color': ['TEXT_FILL'],
  'radio-group/message/color': ['TEXT_FILL'],
  'radio-group/asterisk/color': ['TEXT_FILL'],
  'radio-group/control/size': ['WIDTH_HEIGHT'],
  'radio-group/severity-icon/size': ['WIDTH_HEIGHT'],
  'radio-group/container/row-gap': ['GAP'],
  'radio-group/description/margin-block-start': ['GAP'],
  'radio-group/description/margin-block-end': ['GAP'],
  'radio-group/option/row-gap': ['GAP'],
  'radio-group/option/column-gap': ['GAP'],
  'radio-group/message/margin-block-start': ['GAP'],
  'radio-group/severity-icon/color': ['SHAPE_FILL'],
  'radio-group/severity-icon/fill': [],
  'radio-group/severity-icon/grade': [],
  'radio-group/severity-icon/optical-size': [],
  'ring/color': ['STROKE_COLOR'],
  // An icon (breadcrumb, Icon) or a line drawn as a filled frame (dropdown, divider: #152).
  'separator/color': ['TEXT_FILL', 'SHAPE_FILL', 'FRAME_FILL'],
  'container/color': ['TEXT_FILL', 'SHAPE_FILL', 'FRAME_FILL'],
  // The divider's line is a frame as tall as the border width (#152).
  'divider/container/border-width': ['STROKE_FLOAT', 'WIDTH_HEIGHT'],
};

/** Scopes of a component variable (its token segments, or a typography member's). */
function componentScopes(segments, member) {
  if (member) return COMPONENT_SCOPES[TYPOGRAPHY_MEMBERS[member].segment] ?? ['ALL_SCOPES'];
  const [component, part, property] = segments;
  return COMPONENT_PART_SCOPES[`${component}/${part}/${property}`] ?? COMPONENT_PART_SCOPES[`${part}/${property}`] ?? COMPONENT_SCOPES[property] ?? ['ALL_SCOPES'];
}

/** Figma variable name of a token path (or of its segments). */
export const variableName = (pathOrSegments) => (Array.isArray(pathOrSegments) ? pathOrSegments : pathOrSegments.split('.')).join('/');

const title = (id) => id.charAt(0).toUpperCase() + id.slice(1);

/** Size steps keep their case in a text style name (`Paragraph/md/Regular`). */
const SIZE_STEP = /^\d*x*(s|l|m)$|^(sm|md|lg)$|^\d+$/;

/**
 * Figma text style of a text style token (`text.*`, Typography foundation): its path after `text`,
 * a folder per segment, each word capitalised but the size steps: `text.label-compact.md.medium`
 * is `Label compact/md/Medium` (#148 step 8).
 */
export function textStyleName(path) {
  return path.split('.').slice(1).map((s) => (SIZE_STEP.test(s) ? s : title(s.replace(/-/g, ' ')))).join('/');
}

/** The text style a typography token aliases, following its aliases, or null when it lists its members. */
export function textStyleOf(loaded, path) {
  const seen = new Set();
  let value = loaded.byPath.get(path)?.value;
  while (typeof value === 'string' && isAlias(value)) {
    const target = aliasPath(value);
    if (target.split('.')[0] === 'text') return textStyleName(target);
    if (seen.has(target)) break;
    seen.add(target);
    value = loaded.byPath.get(target)?.value;
  }
  return null;
}

/**
 * A typography's line height for Figma: a unitless one is a percentage, without its variable
 * (Figma reads a number variable as pixels).
 * upstream(figma): a number variable bound to a line height is read as pixels.
 */
const figmaLineHeight = (lh) => (typeof lh === 'number' ? { unit: 'PERCENT', value: +(lh * 100).toFixed(2) } : lh === undefined ? null : { unit: 'PIXELS', value: px(lh) });

/**
 * The fields of a typography token (`path`, resolved to `value`) as Figma reads them: the variable of
 * each member (its resolved value recorded in `values`), and the line height.
 */
function typographyFields(segments, value, values) {
  const member = (m) => {
    const name = variableName([...segments, TYPOGRAPHY_MEMBERS[m].segment]);
    values[name] ??= figmaValue(TYPOGRAPHY_MEMBERS[m].type, value[m]);
    return name;
  };
  return {
    fontFamily: member('fontFamily'),
    fontSize: member('fontSize'),
    fontWeight: member('fontWeight'),
    ...(value.letterSpacing !== undefined ? { letterSpacing: member('letterSpacing') } : {}),
    lineHeight: figmaLineHeight(value.lineHeight),
  };
}

/**
 * Every text style token (`text.*`) as a Figma text style (#148 step 8): its name, description and
 * fields bound to its members' variables, which `variables` holds, with their values in `values`.
 * Designers set text with them, in pages as in components, so all are created, drawn or not.
 */
export function figmaTextStyles(loaded) {
  const tokens = loaded.all.filter((t) => t.type === 'typography' && t.segments[0] === 'text');
  const values = {};
  const styles = tokens.map((t) => ({
    name: textStyleName(t.path),
    description: t.description ?? '',
    ...typographyFields(t.segments, resolveValue(t.value, loaded.byPath), values),
  }));
  return { styles, variables: figmaVariables(loaded, tokens.map((t) => t.path)), values };
}

/** A resolved length in pixels (rem and em at 16 px), the unit of Figma. */
export function px(value) {
  if (typeof value === 'number') return value;
  if (value && typeof value === 'object') return value.unit === 'rem' || value.unit === 'em' ? value.value * 16 : value.value;
  return Number.parseFloat(value);
}

/** A resolved color as Figma's RGBA (channels 0-1). */
export function rgba(value) {
  if (typeof value === 'string') {
    const hex = value.trim().match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i);
    if (!hex) throw new Error(`Color "${value}" is not #rrggbb or #rrggbbaa`);
    const channel = (i) => parseInt(hex[1].slice(i, i + 2), 16) / 255;
    return { r: channel(0), g: channel(2), b: channel(4), a: hex[2] ? parseInt(hex[2], 16) / 255 : 1 };
  }
  if ((value?.colorSpace ?? 'srgb') !== 'srgb') throw new Error(`Color space "${value?.colorSpace}" has no Figma equivalent`);
  const [r, g, b] = value.components.map((c) => (c === 'none' ? 0 : c));
  return { r, g, b, a: value.alpha === undefined ? 1 : +value.alpha.toFixed(4) };
}

/** Whether a token path names an opacity, which Figma reads as a percentage (0-100). */
const isOpacity = (segments) => segments.includes('opacity');

/** A resolved scalar as the value of a Figma variable of a DTCG type (`segments`: the token's path, for opacities). */
export function figmaValue(type, value, segments = []) {
  if (type === 'number' && isOpacity(segments)) return +(value * 100).toFixed(4);
  switch (type) {
    case 'color': return rgba(value);
    case 'dimension': return px(value);
    case 'fontFamily': return Array.isArray(value) ? value[0] : value;
    default: return value;
  }
}

/**
 * The Figma variables a set of token paths needs: those tokens, and every token they alias, in
 * every mode. Returns { collections, variables, skipped }: `collections` lists each tier's
 * collection with its modes; each variable has a name, a collection key, a Figma type, a value
 * per mode (a literal or `{ alias: <variable name> }`), its scopes and its web code syntax;
 * `skipped` lists the tokens Figma has no variable type for (durations, easings).
 */
export function figmaVariables(loaded, paths) {
  const modes = loaded.modes?.length ? [...loaded.modes].sort((a, b) => b.default - a.default) : [{ id: 'default', default: true }];
  const contexts = modes.map((m) => ({ mode: m, index: loaded.modes?.length ? resolveContext(loaded, { mode: m.id }) : loaded }));
  const tierOf = (path) => loaded.byPath.get(path)?.tier;
  const modal = new Set(loaded.config.tiers.filter((t) => t.modal).map((t) => t.name));
  const modeNames = (tier) => (modal.has(tier) ? modes.map((m) => title(m.id)) : [SINGLE_MODE]);

  const variables = new Map();
  const skipped = new Set();

  /** Source value of `path` (or of one typography member) in a context: a literal, or the alias it holds. */
  const sourceOf = (index, path, member) => {
    const value = index.byPath.get(path).value;
    if (!member) return value;
    // A whole-token alias of a typography token: the member aliases the same member of its target.
    return isAlias(value) ? { member: [aliasPath(value), member] } : value[member];
  };

  /** Adds the variable of `path` (or of one typography member) and what it aliases; returns its name, or null when skipped. */
  const visit = (path, member = null) => {
    const token = loaded.byPath.get(path);
    if (!token) throw new Error(`Unknown token "${path}"`);
    const segments = member ? [...token.segments, TYPOGRAPHY_MEMBERS[member].segment] : token.segments;
    const name = variableName(segments);
    if (variables.has(name)) return name;
    if (skipped.has(name)) return null;
    const dtcgType = member ? TYPOGRAPHY_MEMBERS[member].type : token.type;
    if (dtcgType === 'typography') throw new Error(`"${path}" is a typography token: export its members`);
    const type = VARIABLE_TYPES[dtcgType];
    if (!type) {
      skipped.add(name);
      return null;
    }
    const tier = tierOf(path);
    const variable = {
      name,
      collection: tier,
      type,
      values: {},
      scopes: tier === 'raw' ? [] : tier === 'component' ? componentScopes(token.segments, member) : semanticScopes(segments, type),
      codeSyntax: { WEB: `var(${cssVarName(segments)})` },
      description: token.description ?? '',
    };
    variables.set(name, variable);
    const tierModes = modeNames(tier);
    for (const [i, { index }] of contexts.entries()) {
      if (!modal.has(tier) && i > 0) break;
      const source = sourceOf(index, path, member);
      const target = source?.member ? visit(...source.member) : isAlias(source) ? visit(aliasPath(source)) : undefined;
      if (target === null) {
        // An alias to a token Figma cannot hold: the variable cannot exist either.
        variables.delete(name);
        skipped.add(name);
        return null;
      }
      variable.values[tierModes[i]] = target ? { alias: target } : figmaValue(dtcgType, resolveValue(source, index.byPath), segments);
    }
    return name;
  };

  for (const path of paths) {
    const token = loaded.byPath.get(path);
    if (token?.type === 'typography') Object.keys(TYPOGRAPHY_MEMBERS).filter((m) => resolveValue(token.value, loaded.byPath)[m] !== undefined).forEach((m) => visit(path, m));
    else visit(path);
  }

  const used = new Set([...variables.values()].map((v) => v.collection));
  const collections = loaded.config.tiers
    .filter((t) => used.has(t.name))
    .map((t) => ({ key: t.name, name: COLLECTIONS[t.name] ?? title(t.name), modes: modeNames(t.name) }));
  // Aliases before the variables reading them is not needed (the plugin creates every variable first), but a stable order is.
  const ordered = [...variables.values()].sort((a, b) => collections.findIndex((c) => c.key === a.collection) - collections.findIndex((c) => c.key === b.collection) || a.name.localeCompare(b.name));
  return { collections, variables: ordered, skipped: [...skipped].sort() };
}

// ---------------------------------------------------------------------------
// Components: a blueprint expanded over every configuration of the spec
// ---------------------------------------------------------------------------

/**
 * A blueprint (packages/figma/src/blueprints/<id>.mjs) is the Figma layer tree of a component,
 * read from its web implementation, with the token slot (`<part>.<property>[.<key>]`, as
 * scripts/lib/token-map.mjs names them) that drives each field. It holds no value: each variant binds the
 * token its slot makes active for that configuration, exactly as the CSS reads it.
 *
 *   { root, axes?, fixed?, booleans?, uses?, notDrawn?, note? }
 *
 * - `root`: the component's node (a frame). Every node has a `type` and optionally `name`,
 *   `when(v)` (drawn only when true), `visibleProperty` (the BOOLEAN property showing it),
 *   `context(v)` (`{ props, state }` merged into the configuration of its subtree: a current
 *   page, an expanded item, a menu item's intent), `bind` (key -> slot, or `(v) => slot | null`),
 *   `derive` (key -> `[slot, factor]`: a value computed from a token, set without a variable; a
 *   typography slot gives its font size, so `['mark.typography', 0.25]` is a quarter of it, or with
 *   `'line'` third its line, font size x line height, so `['message.typography', 1, 'line']` is
 *   the height of one message line; or `(m) => px`, combining tokens each measured by
 *   `m(slot, factor?, measure?)`, as the Checkbox's top paddings that centre its box on the label's
 *   first line; a derived `width` or `height` is the node's fixed size),
 *   `width` / `height` (`'HUG'`, `'FILL'` or px), `maxWidth` (px: a HUG node grows up to it, a
 *   text wrapping there) and `absolute` (`{ x, y }` in px or `'center'`).
 *   These layout keys (and `layout`, `align`, `arc`, `path`, `textDecoration`) may also
 *   be `(v) => value`.
 *   - `frame`: `layout` (`'HORIZONTAL'`, `'VERTICAL'` or none), `align` (`{ primary, counter }`,
 *     Figma's MIN, CENTER, MAX, SPACE_BETWEEN, BASELINE),
 *     `wrap` (true: the children wrap onto further rows, Figma's layoutWrap WRAP),
 *     `children`, `focusRing` (the part whose `outline-*` slots draw a ring outside it).
 *   - `text`: `text` (or `(v) => text`), `property` (the TEXT property it shows),
 *     `textDecoration` (`'UNDERLINE'`).
 *   - `ellipse`: `arc` (`[start, end]` in turns, for a partial ring).
 *   - `vector`: `path` (SVG path data in a 24 x 24 box, scaled to the node's size), `strokeCap`,
 *     `fillRule` (`'NONZERO'` for a filled shape), `constraints` (`{ horizontal, vertical }`:
 *     `'SCALE'` makes it follow its frame's size).
 *   - `symbol`: an instance of a glyph of the Material Symbols library (`glyph`), imported by its key
 *     (material-symbols.json), sized by `bind.size`, colored by `overrides` (`{ Vector: { fill } }`),
 *     the variant of the library's closest size (#148 step 1c).
 *   - `instance`: `swaps` (`{ <INSTANCE_SWAP property>: glyph }`: a nested icon swapped for a glyph of
 *     the library); `component` (another component id, listed in `uses`), `variant(v)` (its
 *     variant property values), `texts` (or `(v) => texts`: its TEXT property values by name),
 *     `swap` (the INSTANCE_SWAP property that replaces it), `overrides` (`{ <layer name>: { fill:
 *     slot } }`: a layer of the instance takes the slot's color, kept on a swap when the new
 *     component has a layer of that name, #148 step 1c).
 * - `bind` keys: `fill`, `stroke`, `strokeWeight`, `strokeTop|Right|Bottom|Left`, `radius`,
 *   `padding`, `paddingX`, `paddingY`, `paddingTop|Right|Bottom|Left`, `gap`, `minWidth`,
 *   `minHeight`, `maxWidth`, `width`, `height`, `size`, `opacity`, `typography` (text),
 *   `fontFamily`, `fontWeight` (icon). An icon's `size` sets its box, font size and line height.
 *   An opacity variable holds a percentage (0-100), as Figma reads it.
 * - `axes`: variant properties beyond the spec's enum properties and its states, each
 *   `{ name, values }`, read in `v.axes[name]` (the button's icon slots, whose padding differs).
 * - `fixed`: enum properties of the spec kept out of the variant axes, id -> the value every variant
 *   draws (a form setting such as `markedFields`, which a BOOLEAN and a TEXT property show instead).
 * - `booleans`: BOOLEAN properties, name -> default.
 * - `note`: guidance for the designer, written after the summary in the component set's description
 *   (Figma) and in the default variant's annotation (Penpot, at most 300 characters).
 * - `notDrawn`: `[{ slot, reason }]`, the token slots Figma cannot draw. Every slot of the
 *   component is bound by the blueprint or listed here (`uncovered` lists the others). A listed
 *   slot has no variable (nor Penpot token): the library holds what its components draw.
 *
 * The variants are every enum option x every axis value x every state of the spec (`v` is
 * `{ props, axes, state }`), the default first on each axis: Figma's default variant is the
 * top-left one. Columns are the size options (when the spec has a `size`) x the states.
 */

/** Blueprint `bind` key -> the Figma fields it binds. */
const FIELDS = {
  padding: ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'],
  paddingX: ['paddingLeft', 'paddingRight'],
  paddingY: ['paddingTop', 'paddingBottom'],
  paddingTop: ['paddingTop'],
  paddingRight: ['paddingRight'],
  paddingBottom: ['paddingBottom'],
  paddingLeft: ['paddingLeft'],
  gap: ['itemSpacing'],
  radius: ['topLeftRadius', 'topRightRadius', 'bottomLeftRadius', 'bottomRightRadius'],
  strokeWeight: ['strokeWeight'],
  strokeTop: ['strokeTopWeight'],
  strokeRight: ['strokeRightWeight'],
  strokeBottom: ['strokeBottomWeight'],
  strokeLeft: ['strokeLeftWeight'],
  minWidth: ['minWidth'],
  minHeight: ['minHeight'],
  maxWidth: ['maxWidth'],
  width: ['width'],
  height: ['height'],
  size: ['width', 'height'],
  opacity: ['opacity'],
  fontFamily: ['fontFamily'],
  fontWeight: ['fontWeight'],
};
const PAINTS = { fill: 'fills', stroke: 'strokes' };
const NODE_TYPES = new Set(['frame', 'text', 'ellipse', 'vector', 'instance', 'symbol']);
/** Node keys copied as they are into the plan. */
const PLAIN = ['layout', 'align', 'wrap', 'width', 'height', 'maxWidth', 'absolute', 'arc', 'path', 'strokeCap', 'fillRule', 'constraints', 'textDecoration', 'visibleProperty'];

/** The values of an enum property, its default first. */
const defaultFirst = (property) => {
  const values = property.options.map((o) => o.value);
  return [property.default, ...values.filter((v) => v !== property.default)];
};

/** Every combination of the axes, in order (the first axis varies slowest). */
const combinations = (axes) => axes.reduce((acc, axis) => acc.flatMap((c) => axis.values.map((value) => ({ ...c, [axis.key]: value }))), [{}]);

/** Index of a combination along some axes (mixed radix). */
const indexOf = (combo, axes) => axes.reduce((i, axis) => i * axis.values.length + axis.values.indexOf(combo[axis.key]), 0);

/** Slots of a component's tokens. */
export const slotsOf = (spec, tokens) => new Set(tokens.map((t) => parseTokenPath(spec, t.segments).slot));

/**
 * The plan of one component: its variant axes, properties and variants (one node tree each),
 * the variables they need and the resolved value of every bound variable.
 * `loaded` is the result of loadAll (lib/dtcg.mjs), `spec` the component spec, `blueprint` its blueprint.
 */
export function figmaComponent(loaded, spec, blueprint) {
  const tokens = loaded.all.filter((t) => t.tier === 'component' && t.segments[0] === spec.id);
  const slots = slotsOf(spec, tokens);
  const notDrawn = blueprint.notDrawn ?? [];
  // A notDrawn entry names slots, or a prefix of slots (`container.transition`).
  const listed = notDrawn.flatMap((n) => n.slot.split(/,\s*/));
  const isListed = (slot) => listed.some((l) => slot === l || slot.startsWith(`${l}.`));
  // The library holds what the components draw (#103 step 23, Q4): a slot not drawn has no variable,
  // unless a drawn token aliases it (figmaVariables follows the aliases).
  const notExported = tokens.filter((t) => isListed(parseTokenPath(spec, t.segments).slot)).map((t) => t.path);
  const vars = figmaVariables(loaded, tokens.map((t) => t.path).filter((p) => !notExported.includes(p)));
  const known = new Set(vars.variables.map((v) => v.name));
  const resolved = (path) => resolveValue(loaded.byPath.get(path).value, loaded.byPath);
  const values = {};
  const used = new Set();
  // TEXT properties in the order of the blueprint's tree; each default is the first text shown.
  const texts = new Map();
  // INSTANCE_SWAP properties in the order of the blueprint's tree.
  const swaps = new Set();
  // The Material Symbols glyphs the component draws or swaps in, imported before it is drawn.
  const symbols = new Map();
  const useSymbol = (glyph) => {
    const symbol = symbolOf(spec.id, glyph);
    symbols.set(glyph, symbol.key);
    return symbol;
  };
  const declare = (node) => {
    if (node.property && !texts.has(node.property)) texts.set(node.property, undefined);
    (node.children ?? []).forEach(declare);
  };
  declare(blueprint.root);

  const binding = (path) => {
    const name = variableName(path);
    if (!known.has(name)) throw new Error(`${spec.id}: "${path}" has no Figma variable`);
    values[name] ??= figmaValue(loaded.byPath.get(path).type, resolved(path), loaded.byPath.get(path).segments);
    return name;
  };
  // A text's fields, and the text style its token aliases (#148 step 8), which the plugin applies first.
  const typography = (path) => ({ ...typographyFields(path.split('.'), resolved(path), values), style: textStyleOf(loaded, path) });
  const useSlot = (slot) => {
    if (!slots.has(slot)) throw new Error(`${spec.id}: the blueprint names "${slot}", which no token of the component has`);
    used.add(slot);
  };
  const activeMap = (v) => new Map(activeTokens(spec, tokens, v.props, v.state).map((a) => [a.parsed.slot, a.token.path]));

  const expand = (node, v, active) => {
    if (!NODE_TYPES.has(node.type)) throw new Error(`${spec.id}: unknown node type "${node.type}"`);
    if (node.when && !node.when(v)) return null;
    if (node.context) {
      const extra = node.context(v);
      v = { ...v, props: { ...v.props, ...(extra.props ?? {}) }, state: extra.state ?? v.state };
      active = activeMap(v);
    }
    const out = { type: node.type, name: node.name ?? node.type };
    for (const key of PLAIN) if (node[key] !== undefined) out[key] = typeof node[key] === 'function' ? node[key](v) : node[key];
    for (const [key, b] of Object.entries(node.bind ?? {})) {
      const slot = typeof b === 'function' ? b(v) : b;
      if (!slot) continue;
      useSlot(slot);
      const path = active.get(slot);
      if (!path) continue; // Not active in this configuration (a focus ring at rest).
      if (key === 'typography') {
        out.typography = typography(path);
        continue;
      }
      if (PAINTS[key]) {
        out[PAINTS[key]] = binding(path);
        continue;
      }
      const fields = FIELDS[key];
      if (!fields) throw new Error(`${spec.id}: unknown bind key "${key}"`);
      out.bind ??= {};
      for (const f of fields) out.bind[f] = binding(path);
    }
    // One active token measured in px: a length, a typography's font size, or its line (font size times its line
    // height, unitless or a length as it is); undefined when the slot has no active token.
    const measureOf = (slot, factor = 1, measure = 'font-size') => {
      useSlot(slot);
      const path = active.get(slot);
      if (!path) return undefined;
      const value = resolved(path);
      const typo = value && typeof value === 'object' && 'fontSize' in value;
      const line = () => (typeof value.lineHeight === 'number' ? px(value.fontSize) * value.lineHeight : px(value.lineHeight));
      return (!typo ? px(value) : measure === 'line' ? line() : px(value.fontSize)) * factor;
    };
    for (const [key, rule] of Object.entries(node.derive ?? {})) {
      // `[slot, factor, measure]`, or `(m) => px` combining several tokens measured by `m(slot, factor, measure)`.
      const value = typeof rule === 'function' ? rule(measureOf) : measureOf(...rule);
      if (value === undefined || Number.isNaN(value)) continue;
      const computed = +value.toFixed(3);
      // A derived width or height is the node's fixed size, as a size in pixels is.
      if (key === 'width' || key === 'height') out[key] = computed;
      else {
        out.set ??= {};
        for (const f of FIELDS[key]) out.set[f] = computed;
      }
    }
    if (node.focusRing) {
      // A part without an `outline-offset` slot draws its ring flush over its border: the offset is
      // minus the border width, a number (a variable cannot be negated: `upstream(figma)`).
      const flush = !slots.has(`${node.focusRing}.outline-offset`);
      const ring = ['outline-width', ...(flush ? [] : ['outline-offset']), 'outline-color'].map((p) => `${node.focusRing}.${p}`);
      ring.forEach(useSlot);
      let width = active.get(`${node.focusRing}.outline-width`);
      // A flush ring follows the CSS of the text-entry controls: a disabled control draws none (not
      // even its severity's outline). A focused one in a severity takes its token for two states
      // (`outline-width.focus-visible-<severity>`), which the token rule makes active.
      if (flush && width && effectiveStates(spec, v.props, v.state).includes('disabled')) width = undefined;
      const offset = active.get(`${node.focusRing}.outline-offset`);
      const color = active.get(`${node.focusRing}.outline-color`);
      if (width) {
        const border = active.get(`${node.focusRing}.border-width`);
        out.focusRing = { strokeWeight: binding(width), offset: flush ? -px(resolved(border)) : binding(offset), stroke: binding(color) };
      }
    }
    if (node.text !== undefined) {
      out.text = typeof node.text === 'function' ? node.text(v) : node.text;
      if (node.property) {
        out.textProperty = node.property;
        if (texts.get(node.property) === undefined) texts.set(node.property, out.text);
      }
    }
    if (node.type === 'symbol') out.symbol = useSymbol(typeof node.glyph === 'function' ? node.glyph(v) : node.glyph);
    if (node.type === 'instance' && node.swaps) {
      out.swaps = Object.fromEntries(Object.entries(node.swaps).map(([property, glyph]) => [property, useSymbol(glyph)]));
    }
    if (node.type === 'instance' || node.type === 'symbol') {
      out.component = node.component;
      out.variant = node.variant ? node.variant(v) : undefined;
      if (node.texts) out.texts = typeof node.texts === 'function' ? node.texts(v) : node.texts;
      if (node.swap) {
        out.swapProperty = node.swap;
        swaps.add(node.swap);
      }
      for (const [layer, fields] of Object.entries(node.overrides ?? {})) {
        for (const [key, slotOf] of Object.entries(fields)) {
          if (!PAINTS[key]) throw new Error(`${spec.id}: an override sets a paint (fill, stroke), not "${key}"`);
          const slot = typeof slotOf === 'function' ? slotOf(v) : slotOf;
          if (!slot) continue;
          useSlot(slot);
          const path = active.get(slot);
          if (!path) continue;
          out.overrides ??= {};
          out.overrides[layer] ??= {};
          out.overrides[layer][PAINTS[key]] = binding(path);
        }
      }
    }
    if (node.children) out.children = node.children.map((c) => expand(c, v, active)).filter(Boolean);
    return out;
  };

  const fixed = blueprint.fixed ?? {};
  for (const [id, value] of Object.entries(fixed)) {
    const property = spec.properties.find((p) => p.id === id && p.type === 'enum');
    if (!property) throw new Error(`${spec.id}: fixed names "${id}", which is no enum property of the spec`);
    if (!property.options.some((o) => o.value === value)) throw new Error(`${spec.id}: fixed sets ${id} to "${value}", which is not one of its options`);
  }
  const enums = spec.properties.filter((p) => p.type === 'enum');
  const enumAxes = enums.filter((p) => !(p.id in fixed));
  // A state an enum axis already sets (`severity: "error"` sets `error`) is left out of State, so a
  // variant never names it twice or two contradictory values (`Severity=error, State=warning`).
  const setByAxis = (s) => isValueState(s) && enumAxes.some((p) => p.id === s.property);
  const axes = [
    ...enumAxes.map((p) => ({ name: p.name, key: p.id, values: defaultFirst(p) })),
    ...(blueprint.axes ?? []).map((a) => ({ name: a.name, key: a.name, values: a.values, extra: true })),
    { name: 'State', key: 'state', values: spec.states.filter((s) => !setByAxis(s)).map((s) => s.id) },
  ];
  const columnAxes = axes.filter((a) => (a.key === 'size' && !a.extra) || a.key === 'state');
  const rowAxes = axes.filter((a) => !columnAxes.includes(a));

  const variants = combinations(axes).map((combo) => {
    const v = {
      props: Object.fromEntries(enums.map((p) => [p.id, p.id in fixed ? fixed[p.id] : combo[p.id]])),
      axes: Object.fromEntries(axes.filter((a) => a.extra).map((a) => [a.name, combo[a.key]])),
      state: combo.state,
    };
    return {
      name: axes.map((a) => `${a.name}=${combo[a.key]}`).join(', '),
      row: indexOf(combo, rowAxes),
      column: indexOf(combo, columnAxes),
      root: expand(blueprint.root, v, activeMap(v)),
    };
  });

  for (const slot of slots) if (isListed(slot)) used.add(slot);
  return {
    id: spec.id,
    name: spec.name,
    version: spec.version,
    description: spec.summary,
    note: blueprint.note ?? null,
    page: spec.name,
    properties: [
      ...axes.map((a) => ({ name: a.name, kind: 'VARIANT', values: a.values.map(String) })),
      ...[...texts].filter(([, value]) => value !== undefined).map(([name, value]) => ({ name, kind: 'TEXT', default: value })),
      // The default of an INSTANCE_SWAP property is the component the instance shows (the plugin reads it).
      ...[...swaps].map((name) => ({ name, kind: 'INSTANCE_SWAP' })),
      ...Object.entries(blueprint.booleans ?? {}).map(([name, value]) => ({ name, kind: 'BOOLEAN', default: value })),
    ],
    grid: { rows: rowAxes.reduce((n, a) => n * a.values.length, 1), columns: columnAxes.reduce((n, a) => n * a.values.length, 1) },
    variants,
    uses: blueprint.uses ?? [],
    symbols: [...symbols].map(([glyph, key]) => ({ glyph, key })),
    notDrawn,
    notExported,
    uncovered: [...slots].filter((s) => !used.has(s)).sort(),
    values,
    variables: vars,
  };
}

/** The manifest of the development plugin (packages/figma/dist/manifest.json). */
export const MANIFEST = {
  name: 'Quantum components',
  id: 'quantum-components-dev',
  api: '1.0.0',
  main: 'code.js',
  ui: 'ui.html',
  editorType: ['figma'],
  documentAccess: 'dynamic-page',
  // Two commands (figma.command): the variables and the components, or every variable alone, for a
  // file that uses the tokens without the components (#148 step 1b: the plugin is the one way in).
  menu: [
    { name: 'Variables and components', command: 'components' },
    { name: 'Variables only', command: 'variables' },
  ],
  // The window loads the webfonts the font-family tokens name (packages/components/src/fonts.css).
  networkAccess: {
    allowedDomains: ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'],
    reasoning: 'The plugin window is built with the design system and loads the webfonts its tokens name (Inter, Material Symbols) from Google Fonts.',
  },
};

/**
 * A plugin plan whose variables are every token's, for the "Variables only" command; `reached`
 * names the variables its components bind, the ones the "Variables and components" command creates.
 */
export function withEveryVariable(loaded, plan) {
  const every = figmaVariables(loaded, [...loaded.byPath.keys()]);
  return { ...plan, variables: every, reached: plan.variables.variables.map((v) => v.name) };
}

/**
 * Gives each component its fingerprint (#148 step 3): a hash of what draws it, its plan, the values
 * of the variables it names (the plugin also writes values it computes from them, a focus ring's
 * radius) and the plugin's code. The plugin leaves a component set whose fingerprint is the same
 * as it is: nothing it would draw differs. The values themselves live in the variables, updated on
 * every run, so a token's new value never needs a component redrawn unless it is computed into it.
 */
export function withFingerprints(plan, pluginSource) {
  const names = (node, out) => {
    if (typeof node === 'string') {
      if (node in plan.values) out.add(node);
    } else if (node && typeof node === 'object') {
      Object.values(node).forEach((v) => names(v, out));
    }
    return out;
  };
  const fingerprint = (component) => {
    const used = [...names(component, new Set())].sort().map((name) => [name, plan.values[name]]);
    return createHash('sha256').update(pluginSource).update(JSON.stringify([component, used, plan.symbolVariant])).digest('hex').slice(0, 16);
  };
  return { ...plan, components: plan.components.map((c) => ({ ...c, fingerprint: fingerprint(c) })) };
}

/**
 * The plan of the plugin: every component (after the components its instances use), and the
 * variables they need, each once. `blueprints` maps a component id to its blueprint.
 */
export function pluginPlan(loaded, specs, blueprints) {
  const byId = new Map(specs.map((s) => [s.id, s]));
  const ordered = [];
  const visit = (id, trail = []) => {
    if (ordered.some((s) => s.id === id)) return;
    if (trail.includes(id)) throw new Error(`Blueprint cycle: ${[...trail, id].join(' -> ')}`);
    if (!byId.has(id)) throw new Error(`"${trail.at(-1)}" uses "${id}": pass its spec too`);
    for (const dep of blueprints[id]?.uses ?? []) visit(dep, [...trail, id]);
    ordered.push(byId.get(id));
  };
  specs.forEach((s) => visit(s.id));
  const components = ordered.map((spec) => {
    if (!blueprints[spec.id]) throw new Error(`No Figma blueprint for "${spec.id}"`);
    return figmaComponent(loaded, spec, blueprints[spec.id]);
  });
  const collections = new Map();
  const variables = new Map();
  const skipped = new Set();
  for (const c of components) {
    c.variables.collections.forEach((col) => collections.set(col.key, col));
    c.variables.variables.forEach((v) => variables.set(v.name, v));
    c.variables.skipped.forEach((s) => skipped.add(s));
  }
  // The text styles and their members' variables, created whether a component draws them or not (#148 step 8).
  const text = figmaTextStyles(loaded);
  text.variables.collections.forEach((col) => collections.set(col.key, col));
  text.variables.variables.forEach((v) => variables.set(v.name, v));
  const order = loaded.config.tiers.map((t) => t.name);
  return {
    values: Object.assign({}, text.values, ...components.map((c) => c.values)),
    // The variant a library glyph is drawn in, but its size (#148 step 1c).
    symbolVariant: MATERIAL_SYMBOLS.variant,
    textStyles: text.styles,
    variables: {
      collections: [...collections.values()].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)),
      variables: [...variables.values()],
      skipped: [...skipped].sort(),
    },
    components: components.map(({ variables: _, values: __, ...component }) => component),
  };
}
