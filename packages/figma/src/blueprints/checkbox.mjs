/**
 * Checkbox (packages/components/src/components/checkbox/checkbox.css): the web grid (box | label,
 * description under the label) as a vertical auto layout of two rows separated by the row gap:
 * `row` (the box, then the label, vertically centered, column gap between) and `description-row`
 * (an empty `control-column` as wide as the box, then the description), so the description aligns
 * with the label as in the grid's second column.
 *
 * The web centers the box on the label's first line (a margin computed from the label's line
 * height and font size, which Figma cannot compute from the typography variable); here the row
 * centers it on the label, the same position while the label holds one line.
 *
 * The box is a frame without auto layout, sized by control.size; its mark is drawn from the
 * control size as the CSS draws it: the check (two borders, rotated 45 degrees) as a vector path
 * through the center lines of those borders, the indeterminate bar (0.5 x size wide) as a horizontal
 * vector, both stroked control.mark-width wide in control.color (decision mark-one-stroke), centered,
 * in the states that show them. The description is a boolean property (off, as in the template).
 *
 * With a severity, the message follows the two rows container.gap below them (the web's grid row gap plus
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

import { messageNode, withMark, SEVERITY_ICON_AXES, ASTERISK, MARKED_FIELDS } from './text-field.mjs';

/** Center lines of the CSS check, in a 24 x 24 box the size of the control, for the medium box (20 px) and its
 *  1.2 px stroke (control.mark-width, the same at every size: the small's center lines differ by under 0.1 px). */
const CHECK = 'M 5.297 12.172 L 9.879 16.754 L 18.703 7.93';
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

/**
 * The control, its label (followed by the required mark when `marked`) and its description as two rows.
 * `parts` names the label and
 * description parts, `gaps` the row and column gap slots, `texts` their default texts and
 * properties.
 */
export const optionRows = ({ control, parts, gaps, texts, extra = {}, marked = false }) => ({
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
        ((node) => (marked ? withMark(node) : node))({
          type: 'text',
          name: parts.label,
          text: texts.label,
          property: texts.labelProperty,
          bind: { fill: `${parts.label}.color`, typography: `${parts.label}.typography` },
        }),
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
  fixed: MARKED_FIELDS,
  booleans: { Mark: true, 'Show description': false },
  root: {
    type: 'frame',
    name: 'container',
    layout: 'VERTICAL',
    bind: { gap: 'container.gap' },
    children: [
      optionRows({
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
  notDrawn: [TRANSITION, SEVERITY_ICON_AXES, ASTERISK, TARGET],
};
