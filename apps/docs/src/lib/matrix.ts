// States matrix, derived from the spec and its component tokens: every web state of a component
// (or of each part taking states) against enough configurations of its properties that a visual
// regression test on the page catches any change of its rendering (pages/components/[id]/matrix.astro).
//
// - Matrices: one per part taking states (state `parts`, in anatomy order), the component as a
//   whole first when some states belong to no part. A part repeated through a list property is
//   rendered as a single entry of that list (cellProps).
// - Axes: the properties that change the rendering, in spec order (component properties, then the
//   instance properties of the matrix's repeated part, keyed `<part>.<property>`): every enum
//   property affecting a part, every boolean property, every optional string, icon or number
//   filling a part with no default (not one the web maps to an ARIA attribute), drawn left out
//   (`-`) and set (`set`: a local picture for a `media` part, else the first value the web
//   examples give it, else an icon of the template, the property's name, the middle of the
//   component's `min`/`max`), and every number with a default that has another value (the first
//   other value of the examples; for a number filling a part, the ends of `min`/`max` too), its
//   values as keys. A component property goes to the matrices of the parts it affects or fills
//   (their ancestors and descendants included); one that names no such part (a boolean, a content
//   property of a part taking no states) goes to the first matrix. What no matrix varies is
//   listed with the reason (`unvaried`).
// - Rows: the stable rows (the row at rest, then each other value of each axis alone, the others
//   at their default), plus the full cross product of the axes while it stays within
//   MATRIX_ROW_CAP rows. Above it, enum properties whose options appear together in one component
//   token path (`<id>.<part>.<property>.<option-a>.<option-b>[.<state>]`, the combinations the
//   design decides) stay crossed in full, as one compound factor, and every other pair of values
//   is covered by an all-pairs set (scripts/lib/all-pairs.mjs). Every value of every axis appears
//   at least once, and the rows are deterministic.
// - Right to left: the stable rows only (`rtlRows`).
// - Keys (cellKey, keyPairs): an axis at its default is left out of a cell's key, so a new
//   property renames no cell, and the stable rows keep their keys whatever the coverage.
// @ts-ignore - plain ESM without types
import { allPairs } from '../../../../scripts/lib/all-pairs.mjs';
import type { TokenRow } from './tokens';

/** Most rows a matrix draws as a full cross product; above it, crossed groups plus all pairs. */
export const MATRIX_ROW_CAP = 400;

/** Key of a content property left out, and of one set to its sample value. */
export const ABSENT = '-';
export const PRESENT = 'set';

export interface PartMatrix {
  /** Part taking the states; null for the component as a whole (states without `parts`). */
  part: any | null;
  /** States of that part, in spec order. */
  states: any[];
  /** List property whose entries are instances of the part, when the part is repeated through one. */
  list: any | null;
}

export interface Axis {
  /** Name in the cell key: the property id, `<part>.<property>` for an instance property. */
  key: string;
  property: any;
  /** True for an instance property of the matrix's repeated part. */
  own: boolean;
  /** `content`: left out or set, or the values of a number with a default. */
  kind: 'enum' | 'boolean' | 'content';
  /** Values in order: `key` in the cell key, `value` the prop given to the template (undefined: left out). */
  values: { key: string; value: unknown }[];
  /** Index of the value the axis takes when it does not vary. */
  default: number;
}

export interface CoverageMatrix extends PartMatrix {
  axes: Axis[];
  /** Axes whose values combine in one component token path, each group crossed in full. */
  crossed: Axis[][];
  /** `full`: the cross product of the axes; `pairs`: crossed groups in full, all pairs of the rest. */
  coverage: 'full' | 'pairs';
  /** Size of the full cross product. */
  product: number;
  /** One value index per axis: the stable rows and the full or all-pairs rows, without duplicates. */
  rows: number[][];
  /** The stable rows (the right-to-left block draws only them): at rest, then every other value of every axis alone. */
  rtlRows: number[][];
}

/** Enum properties of `spec` that affect at least one part. */
export const enumProps = (spec: any): any[] => spec.properties.filter((p: any) => p.type === 'enum' && (p.affects?.length ?? 0) > 0);

/** One matrix per part taking states, in anatomy order; the component as a whole first. */
export function partMatrices(spec: any): PartMatrix[] {
  const whole = spec.states.filter((s: any) => !s.parts?.length);
  const out: PartMatrix[] = [];
  if (whole.length) out.push({ part: null, states: whole, list: null });
  for (const part of spec.anatomy) {
    const states = spec.states.filter((s: any) => s.parts?.includes(part.id));
    if (!states.length) continue;
    const list = spec.properties.find((p: any) => p.type === 'list' && p.of?.includes(part.id)) ?? null;
    out.push({ part, states, list });
  }
  return out;
}

/** True when part `id` sits inside part `ancestor` in the anatomy. */
function isDescendant(spec: any, id: string, ancestor: string): boolean {
  let p = spec.anatomy.find((x: any) => x.id === id);
  while (p?.parent) {
    if (p.parent === ancestor) return true;
    p = spec.anatomy.find((x: any) => x.id === p.parent);
  }
  return false;
}

/** State that shows `partId` (its own `visibleIn`, or the nearest ancestor's), or null when always shown. */
export function revealingState(spec: any, partId: string): string | null {
  let p = spec.anatomy.find((x: any) => x.id === partId);
  while (p) {
    if (p.visibleIn?.length) return p.visibleIn[0];
    p = p.parent ? spec.anatomy.find((x: any) => x.id === p.parent) : null;
  }
  return null;
}

/**
 * Props rendering one cell: the `values` of a row (property and value; an undefined value leaves
 * the prop out) with `state` forced on `pm.part`. A part repeated through a list property is
 * rendered as a single entry taking its instance values and the forced state; its revealing state
 * (a menu's `expanded`) is forced on the component.
 */
export function cellProps(spec: any, pm: PartMatrix, base: Record<string, unknown>, values: { property: any; value: unknown }[], state: string): Record<string, unknown> {
  const own = (p: any) => (pm.part?.properties ?? []).includes(p);
  const props: Record<string, unknown> = { ...base };
  for (const f of values) if (!own(f.property)) props[f.property.id] = f.value;
  if (!pm.list) return { ...props, state, ...(state === 'disabled' ? { disabled: true } : {}) };
  const entries = (base[pm.list.id] as any[] | undefined) ?? [];
  const sample = entries.find((e) => (e.part ?? pm.list.of[0]) === pm.part.id && !e.disabled) ?? {};
  const entry: Record<string, unknown> = { ...sample, state, ...(state === 'disabled' ? { disabled: true } : {}) };
  for (const f of values) if (own(f.property)) entry[f.property.id] = f.value;
  const reveal = revealingState(spec, pm.part.id);
  return { ...props, [pm.list.id]: [entry], ...(reveal ? { state: reveal } : {}) };
}

/** The web examples (those not scoped away from the web), in spec order. */
const webExamples = (spec: any): any[] => (spec.examples ?? []).filter((ex: any) => !ex.platforms || ex.platforms.includes('web'));

/** Values the web examples give `p`, in order (on the entries of `list` for part `partId` when `own`). */
function examplesValues(spec: any, p: any, own: boolean, list: any, partId: string | null): unknown[] {
  const out: unknown[] = [];
  for (const ex of webExamples(spec)) {
    if (!own) {
      if (ex.props?.[p.id] !== undefined) out.push(ex.props[p.id]);
      continue;
    }
    for (const e of (ex.props?.[list.id] as any[]) ?? []) if ((e.part ?? list.of[0]) === partId && e[p.id] !== undefined) out.push(e[p.id]);
  }
  return out;
}

/** The part a property changes: what an enum affects, what a content property fills; none for a boolean. */
const targetsOf = (p: any): string[] => (p.type === 'enum' ? p.affects ?? [] : p.bindsTo ? [p.bindsTo] : []);

/** What the matrix needs beyond the spec: an icon name, and the address of a sample picture. */
export interface SampleOptions {
  /** Icon names (the template's): the first draws an icon property no web example sets. */
  icons?: string[];
  /** Address of a picture of the site (a local file), drawn in every part whose role is `media`. */
  media?: string;
}

/** Why a property is not an axis: it does not change the rendering, or the matrix has no other value for it. */
export interface Unvaried {
  key: string;
  reason: string;
}

/** The numeric `min` and `max` properties of the component, as the base sets them (the range a number moves in). */
function rangeOf(spec: any, base: Record<string, unknown>): number[] {
  return ['min', 'max']
    .map((id) => spec.properties.find((p: any) => p.id === id && p.type === 'number'))
    .map((p: any) => (p ? (base[p.id] ?? p.default) : undefined))
    .filter((v): v is number => typeof v === 'number');
}

/** The axis drawing property `p`, or why it is not one. */
function axisOf(spec: any, pm: PartMatrix, p: any, own: boolean, base: Record<string, unknown>, opts: SampleOptions): Axis | Unvaried {
  const key = own ? `${pm.part.id}.${p.id}` : p.id;
  const skip = (reason: string): Unvaried => ({ key, reason });
  if (p.type === 'enum') {
    if (!p.options?.length) return skip('an enum without options');
    if (!p.affects?.length) return skip('affects no part');
    const values = p.options.map((o: any) => ({ key: String(o.value), value: o.value }));
    return { key, property: p, own, kind: 'enum', values, default: Math.max(0, p.options.findIndex((o: any) => o.value === p.default)) };
  }
  if (p.type === 'boolean') return { key, property: p, own, kind: 'boolean', values: [{ key: 'false', value: false }, { key: 'true', value: true }], default: p.default ? 1 : 0 };
  if (p.required) return skip('required: always set, to the value of the first example');
  // A property the web implementation maps to an ARIA attribute (an icon's `label`) names the element and draws nothing.
  const attribute = own ? null : spec.implementations?.web?.attributes?.[p.id];
  if (typeof attribute === 'string' && attribute.startsWith('aria-')) return skip(`names the element (web \`${attribute}\`): draws nothing`);
  const examples = examplesValues(spec, p, own, pm.list, pm.part?.id ?? null);
  if (p.default !== undefined) {
    // A number with a default: also the first other value the examples give it and, when it fills a
    // part, the ends of the component's range (`min`, `max`). Its values are its keys.
    if (p.type !== 'number') return skip(`keeps its default (\`${p.default}\`): no other value to derive`);
    const other = examples.find((v) => typeof v === 'number' && v !== p.default);
    const values = [p.default, other, ...(p.bindsTo ? rangeOf(spec, base) : [])].filter((v, i, all) => typeof v === 'number' && all.indexOf(v) === i) as number[];
    if (values.length < 2) return skip(`keeps its default (\`${p.default}\`): no other value to derive`);
    return { key, property: p, own, kind: 'content', values: values.map((v) => ({ key: String(v), value: v })), default: 0 };
  }
  if (p.type === 'number' && !p.bindsTo) return skip('a number filling no part (a constraint): as the first example sets it');
  if (p.type !== 'string' && p.type !== 'icon' && p.type !== 'number') return skip(`a ${p.type} property: as the first example sets it`);
  // Set: a local picture for a part shown as media, else the first value the examples give it, else
  // a value derived from the spec (an icon of the template, the property's name, the middle of the range).
  const media = spec.anatomy.find((a: any) => a.id === p.bindsTo)?.role === 'media';
  const range = rangeOf(spec, base);
  const sample = media && opts.media ? opts.media
    : examples.length ? examples[0]
    : p.type === 'icon' ? opts.icons?.[0]
    : p.type === 'string' ? (p.name ?? p.id)
    : range.length === 2 ? (range[0] + range[1]) / 2 : undefined;
  if (sample === undefined) return skip('no value to draw: no example sets it and none can be derived');
  // At rest the property is drawn as the matrix's base draws it: set when the base (or its sample entry) has it.
  const entries = pm.list ? ((base[pm.list.id] as any[] | undefined) ?? []) : [];
  const current = own ? entries.find((e) => (e.part ?? pm.list.of[0]) === pm.part.id && !e.disabled)?.[p.id] : base[p.id];
  return { key, property: p, own, kind: 'content', values: [{ key: ABSENT, value: undefined }, { key: PRESENT, value: sample }], default: current === undefined ? 0 : 1 };
}

/** The parts a matrix stands for: its part, the parts around it (the container included) and inside it. */
function lineage(spec: any, part: any): Set<string> {
  const out = new Set<string>([part.id, spec.anatomy[0].id]);
  for (let p = part; p?.parent; p = spec.anatomy.find((x: any) => x.id === p.parent)) out.add(p.parent);
  for (const x of spec.anatomy) if (isDescendant(spec, x.id, part.id)) out.add(x.id);
  return out;
}

/** Groups of `axes` (enum axes only) whose option values appear together in one token path; singletons for the others. */
function crossedGroups(axes: Axis[], tokens: TokenRow[]): Axis[][] {
  const parent = new Map(axes.map((a) => [a.key, a.key]));
  const root = (k: string): string => (parent.get(k) === k ? k : root(parent.get(k)!));
  const enums = axes.filter((a) => a.kind === 'enum');
  for (const row of tokens) {
    const [, part, , ...rest] = row.segments;
    const [first, ...others] = enums.filter((a) => a.property.affects.includes(part) && a.property.options.some((o: any) => rest.includes(o.value)));
    for (const a of others) parent.set(root(a.key), root(first.key));
  }
  const roots = [...new Set(axes.map((a) => root(a.key)))];
  return roots.map((r) => axes.filter((a) => root(a.key) === r));
}

/** Every combination of the values of `axes` (indices), the first axis varying slowest. */
function crossProduct(axes: Axis[]): number[][] {
  return axes.reduce<number[][]>((acc, a) => acc.flatMap((c) => a.values.map((_, i) => [...c, i])), [[]]);
}

/** Rows without duplicates, ordered by their value indices, axis by axis. */
const sortRows = (rows: number[][]) => [...new Map(rows.map((r) => [r.join(','), r])).values()].sort((a, b) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
});

/**
 * The states matrix of a component: one CoverageMatrix per part taking states, and the properties
 * no matrix varies with the reason.
 */
export function matrixCoverage(spec: any, tokens: TokenRow[], base: Record<string, unknown>, opts: SampleOptions = {}): { matrices: CoverageMatrix[]; unvaried: Unvaried[] } {
  const pms = partMatrices(spec);
  // Component properties go to the matrices of the parts they change, else to the first matrix.
  const assigned = new Map<PartMatrix, any[]>(pms.map((pm) => [pm, []]));
  for (const p of spec.properties) {
    if (p.type === 'list') continue;
    const targets = targetsOf(p);
    const touching = pms.filter((pm) => !pm.part || targets.some((t) => lineage(spec, pm.part).has(t)));
    for (const pm of touching.length ? touching : pms.slice(0, 1)) assigned.get(pm)!.push(p);
  }
  const skipped = new Map<string, string>();
  const matrices = pms.map((pm) => {
    const axes: Axis[] = [];
    for (const [p, own] of [...assigned.get(pm)!.map((p) => [p, false]), ...(pm.list ? (pm.part.properties ?? []).map((p: any) => [p, true]) : [])] as [any, boolean][]) {
      const a = axisOf(spec, pm, p, own, base, opts);
      if ('values' in a) axes.push(a);
      else if (!skipped.has(a.key)) skipped.set(a.key, a.reason);
    }
    const crossed = crossedGroups(axes, tokens);
    const product = axes.reduce((n, a) => n * a.values.length, 1);
    // The stable rows: the row at rest, then each other value of each axis alone. Every matrix draws
    // them whatever else it draws, so their keys survive a new property or option.
    const rest = axes.map((a) => a.default);
    const stable = [rest, ...axes.flatMap((a, i) => a.values.map((_, v) => v).filter((v) => v !== a.default).map((v) => rest.map((d, j) => (j === i ? v : d))))];
    let rows: number[][];
    let coverage: 'full' | 'pairs';
    if (product <= MATRIX_ROW_CAP) {
      rows = crossProduct(axes);
      coverage = 'full';
    } else {
      // Each group is one factor whose levels are its combinations; all pairs across the factors.
      const levels = crossed.map(crossProduct);
      const defaults = crossed.map((g, i) => levels[i].findIndex((combo) => combo.every((v, j) => v === g[j].default)));
      const picks = allPairs(levels.map((l) => l.length), defaults) as number[][];
      const index = new Map(axes.map((a, i) => [a, i]));
      rows = picks.map((pick) => {
        const row = Array(axes.length).fill(0);
        crossed.forEach((g, f) => g.forEach((a, j) => (row[index.get(a)!] = levels[f][pick[f]][j])));
        return row;
      });
      coverage = 'pairs';
    }
    return { ...pm, axes, crossed: crossed.filter((g) => g.length > 1), coverage, product, rows: sortRows([...stable, ...rows]), rtlRows: stable };
  });
  // What no matrix varies: the properties skipped everywhere, the list properties, and the instance
  // properties of a repeated part that takes no state (drawn as the base and the examples set them).
  const varied = new Set(matrices.flatMap((m) => m.axes.map((a) => a.key)));
  const unvaried: Unvaried[] = [];
  for (const p of spec.properties) {
    if (varied.has(p.id)) continue;
    const reason = p.type === 'list'
      ? `a list: ${matrices.some((m) => m.list?.id === p.id) ? 'one entry takes each state, ' : ''}the base and the examples draw several entries`
      : skipped.get(p.id) ?? 'changes no part';
    unvaried.push({ key: p.id, reason });
  }
  for (const part of spec.anatomy) {
    for (const p of part.properties ?? []) {
      const key = `${part.id}.${p.id}`;
      if (varied.has(key)) continue;
      unvaried.push({ key, reason: skipped.get(key) ?? `an instance property of \`${part.id}\`, which takes no state: as the base and the examples set it` });
    }
  }
  return { matrices, unvaried };
}

/** Props of one row of a matrix, every axis included. */
export const rowValues = (m: CoverageMatrix, row: number[]) => m.axes.map((a, i) => ({ property: a.property, value: a.values[row[i]].value }));

/** The `<axis>=<value>` pairs of a row's key: the axes away from their default only, in axis order. */
export const keyPairs = (m: CoverageMatrix, row: number[]) => m.axes.flatMap((a, i) => (row[i] === a.default ? [] : [`${a.key}=${a.values[row[i]].key}`]));

/**
 * The key of a cell (the `data-matrix-cell` attribute): `name=value` pairs joined by `|`, always
 * `mode=<mode>|dir=<ltr|rtl>|part=<part id or ->`, then the axes of the row that are away from
 * their default, in axis order, then `state=<state id>`. Values come from the spec only. An axis at
 * its default is left out, so a new property keeps every key, and the stable rows (at rest, one
 * value alone) are drawn whatever the coverage, so their keys survive a switch between the full
 * cross product and all pairs; other rows of an all-pairs set may change with the spec.
 */
export const cellKey = (mode: string, dir: 'ltr' | 'rtl', part: string | null, pairs: string[], state: string) =>
  [`mode=${mode}`, `dir=${dir}`, `part=${part ?? '-'}`, ...pairs, `state=${state}`].join('|');

/** The web examples to draw as they are, with their ids (they show lists with several entries). */
export const matrixExamples = webExamples;
