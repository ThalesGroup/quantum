/**
 * Checkbox (packages/components/src/components/checkbox/checkbox.css): the web grid (box | label,
 * description under the label) as a horizontal auto layout, `rows`: a `control-column` holding the box, then a
 * `text-column` stacking the label and the description container.row-gap apart, so the description sits 2 px
 * under the label's line at every size and the box spans both, as on the web (decision description-gap-label).
 *
 * The web centres the box on the label's first line and contains it (decisions box-first-line-web,
 * box-contained): here the column whose height is the shorter of the box and the label's line takes a top
 * padding of half their difference, computed from control.size and the label's typography (the font size times
 * the line height) and set as a value: Figma cannot compute it from the variables (`derive`). Those paddings are
 * the web's root padding and box margin: 0.4 px above the small box, 0.4 / 2.4 px above the medium / large label.
 *
 * The box is a frame without auto layout, sized by control.size; its mark is drawn from the
 * control size as the CSS draws it: the check (two borders, rotated 45 degrees) as a vector path
 * through the center lines of those borders, the indeterminate bar (0.5 x size wide) as a horizontal
 * vector, both stroked control.mark-width wide in control.color (decision mark-one-stroke-whole-strokes), centered,
 * in the states that show them. The description is a boolean property (off, as in the template).
 *
 * With a severity, the message follows the rows container.gap below them (the web's grid row gap plus
 * the message's margin), in a `message-row` that starts with an empty `control-column`, so it aligns with
 * the label as the description does; it is drawn with Severity=error (or the error State), as the
 * template shows it with a severity, starting with the severity icon when `severityIcon` is message (the Text
 * field's `messageNode`, decision severity-icon).
 *
 * The label ends with the required mark (the Text field's `mark`, in a wrapping `label-row`): markedFields is
 * kept out of the variants (`fixed`), shown by the BOOLEAN `Mark` and typed in `Mark text` (decision mark-part).
 *
 * The group blueprints (checkbox-group, radio-group) build on the helpers exported here.
 */

import { messageNode, withMark, SEVERITY_ICON_FONT, ASTERISK, MARKED_FIELDS } from './text-field.mjs';

/** Center lines of the CSS check, in a 24 x 24 box the size of the control, for the medium box (20 px) and its
 *  1 px stroke (control.mark-width, the same at every size: the small's center lines differ by under 0.1 px). */
const CHECK = 'M 5.212 12.257 L 9.879 16.924 L 18.788 8.014';
/** Center line of the CSS indeterminate bar. */
const BAR = 'M 6 12 L 18 12';

const mark = (name, path, state) => ({
  type: 'vector',
  name,
  when: (v) => v.state === state,
  path,
  absolute: { x: 'center', y: 'center' },
  derive: { size: ['control.size', 1] },
  bind: { stroke: 'control.color', strokeWeight: 'control.mark-width' },
});

/** The box: a fixed square with its border, background and radius, the focus ring outside it. */
export const box = (marks) => ({
  type: 'frame',
  name: 'control',
  focusRing: 'control',
  bind: {
    size: 'control.size',
    fill: 'control.background',
    stroke: 'control.border-color',
    strokeWeight: 'control.border-width',
    radius: 'control.border-radius',
  },
  children: marks,
});

export const checkboxControl = box([mark('check', CHECK, 'checked'), mark('bar', BAR, 'indeterminate')]);

/** The label, followed by the required mark when `marked`. */
const labelNode = (parts, texts, marked) =>
  ((node) => (marked ? withMark(node) : node))({
    type: 'text',
    name: parts.label,
    text: texts.label,
    property: texts.labelProperty,
    bind: { fill: `${parts.label}.color`, typography: `${parts.label}.typography` },
  });

/** The description under the label, shown by a BOOLEAN property. */
const descriptionNode = (parts, texts) => ({
  type: 'text',
  name: parts.description,
  text: texts.description,
  property: texts.descriptionProperty,
  visibleProperty: texts.descriptionVisible,
  bind: { fill: `${parts.description}.color`, typography: `${parts.description}.typography` },
});

/**
 * The control beside a column holding its label and description, the web's grid: the description sits gaps.row
 * under the label's line, the box spanning both rows (decision description-gap-label). The box is centred on the
 * label's first line and the whole box is contained (decisions box-first-line-web, box-contained): the shorter of
 * the box and the line is moved down by half their difference, a top padding of max(0, (box - line) / 2) on the
 * column whose line is shorter, as the web's root padding and the box's margin place them.
 */
const firstLineRows = ({ control, parts, gaps, texts, extra, marked }) => {
  const line = (m) => m(`${parts.label}.typography`, 1, 'line');
  const box = (m) => m('control.size');
  return {
    type: 'frame',
    layout: 'HORIZONTAL',
    align: { primary: 'MIN', counter: 'MIN' },
    bind: { gap: gaps.column },
    ...extra,
    children: [
      {
        type: 'frame',
        name: 'control-column',
        layout: 'VERTICAL',
        derive: { paddingTop: (m) => Math.max(0, (line(m) - box(m)) / 2) },
        children: [control],
      },
      {
        type: 'frame',
        name: 'text-column',
        layout: 'VERTICAL',
        bind: { gap: gaps.row },
        derive: { paddingTop: (m) => Math.max(0, (box(m) - line(m)) / 2) },
        children: [labelNode(parts, texts, marked), descriptionNode(parts, texts)],
      },
    ],
  };
};

/**
 * The control, its label (followed by the required mark when `marked`) and its description.
 * `parts` names the label and
 * description parts, `gaps` the row and column gap slots, `texts` their default texts and
 * properties. With `firstLine`, the Checkbox's layout (`firstLineRows`); without, two rows, the box and the label
 * centred on each other, then the description, the Radio group's until its refinement (#132).
 */
export const optionRows = ({ firstLine = false, ...options }) => (firstLine ? firstLineRows(options) : twoRows(options));

const twoRows = ({ control, parts, gaps, texts, extra = {}, marked = false }) => ({
  type: 'frame',
  layout: 'VERTICAL',
  bind: { gap: gaps.row },
  ...extra,
  children: [
    {
      type: 'frame',
      name: 'row',
      layout: 'HORIZONTAL',
      align: { primary: 'MIN', counter: 'CENTER' },
      bind: { gap: gaps.column },
      children: [
        control,
        labelNode(parts, texts, marked),
      ],
    },
    {
      type: 'frame',
      name: 'description-row',
      layout: 'HORIZONTAL',
      visibleProperty: texts.descriptionVisible,
      bind: { gap: gaps.column },
      children: [
        { type: 'frame', name: 'control-column', height: 1, bind: { width: 'control.size' } },
        {
          type: 'text',
          name: parts.description,
          text: texts.description,
          property: texts.descriptionProperty,
          bind: { fill: `${parts.description}.color`, typography: `${parts.description}.typography` },
        },
      ],
    },
  ],
});

export const TRANSITION = { slot: 'control.transition', reason: 'Figma variables have no duration or easing.' };

/** The pointer target is not drawn: Figma draws the row, the web reaches 24 px with a hit region around it. */
export const TARGET = { slot: 'container.min-height', reason: 'The pointer target is not drawn: the component draws its row at its own height (17 / 20 / 24 px); on the web its hit region, the label\'s ::after, reaches 24 px around the row (decision touch-target-hit-region), and on iOS and Android the hit region is the native row\'s.' };

export default {
  uses: ['icon'],
  fixed: MARKED_FIELDS,
  booleans: { Mark: true, 'Show description': false },
  root: {
    type: 'frame',
    name: 'container',
    layout: 'VERTICAL',
    bind: { gap: 'container.gap' },
    children: [
      optionRows({
        firstLine: true,
        control: checkboxControl,
        parts: { label: 'label', description: 'description' },
        gaps: { row: 'container.row-gap', column: 'container.column-gap' },
        extra: { name: 'rows' },
        marked: true,
        texts: {
          label: 'Label',
          labelProperty: 'Label',
          description: 'Description',
          descriptionProperty: 'Description',
          descriptionVisible: 'Show description',
        },
      }),
      {
        type: 'frame',
        name: 'message-row',
        layout: 'HORIZONTAL',
        when: (v) => v.state === 'error' || v.props.severity === 'error',
        bind: { gap: 'container.column-gap' },
        children: [
          { type: 'frame', name: 'control-column', height: 1, bind: { width: 'control.size' } },
          messageNode({ fill: false }),
        ],
      },
    ],
  },
  notDrawn: [TRANSITION, SEVERITY_ICON_FONT, ASTERISK, TARGET],
};
