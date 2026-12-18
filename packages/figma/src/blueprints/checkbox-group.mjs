/**
 * Checkbox group (packages/components/src/components/checkbox-group/checkbox-group.css): a
 * vertical auto layout (the fieldset) stacking the `heading` (the legend with the description
 * description.margin-block-start under it) and the `body`, container.row-gap apart, as the spec's layout notes say;
 * the `body` stacks the `options` and the message, message.margin-block-start (8 px) apart. `options` (the
 * web's list) stacks three options vertically, or lines them up in the horizontal orientation,
 * separated by container.gap; the web wraps them when they do not fit, Figma's auto layout here
 * does not. The group hugs its content.
 *
 * Each option is the Checkbox's layout (src/blueprints/checkbox.mjs): its box beside its label and description,
 * the description 2 px under the label, the box centred on the label's first line. A forced state applies, as on the web, to the whole group when it is group-wide
 * (disabled) and to the first option only otherwise (hover, focus, checked): the others stay at
 * rest. The severity is the `Severity` axis, not a State value (the engine leaves out of State the
 * states an enum axis sets), so it reaches every option. The description and the options'
 * descriptions are boolean properties (off, as in the template); the legend ends with the required mark
 * (`legend-row`, the BOOLEAN `Mark` and TEXT `Mark text`, markedFields `fixed`, decision mark-part); the message is drawn with
 * Severity=error only, starting with the severity icon when `severityIcon` is message (the Text field's
 * `messageNode`, decision severity-icon).
 */
import { TRANSITION, checkboxControl, optionRows } from './checkbox.mjs';
import { messageNode, withMark, SEVERITY_ICON_FONT, ASTERISK, MARKED_FIELDS } from './text-field.mjs';

/** States that the web forces on the whole group; the others apply to one option. */
const GROUP_WIDE = new Set(['disabled']);

const option = (control, firstLine) => (n) =>
  optionRows({
    firstLine,
    control,
    parts: { label: 'option-label', description: 'option-description' },
    gaps: { row: 'option.row-gap', column: 'option.column-gap' },
    texts: {
      label: `Option ${n}`,
      labelProperty: `Option ${n} label`,
      description: 'Description',
      descriptionProperty: `Option ${n} description`,
      descriptionVisible: 'Show option descriptions',
    },
    extra: {
      name: 'option',
      ...(n > 1 ? { context: (v) => ({ state: GROUP_WIDE.has(v.state) ? v.state : 'default' }) } : {}),
    },
  });

const options = (control, orientation, layout, firstLine) => ({
  type: 'frame',
  name: 'options',
  when: (v) => v.props.orientation === orientation,
  layout,
  bind: { gap: 'container.gap' },
  children: [1, 2, 3].map(option(control, firstLine)),
});

/**
 * A group of options drawn with `control`: the Checkbox group's, and the Radio group's. `firstLine` gives each option
 * the Checkbox's layout (the description 2 px under its label, the box centred on its first line and contained); the
 * Radio group keeps its two rows until its refinement (#132). `messageGap` sets the options and the message in a
 * `body` frame spaced by message.margin-block-start (the Checkbox group's 8 px, decision message-gap-options); without
 * it the container's one gap separates them, the Radio group's.
 */
export const group = (control, { firstLine = false, messageGap = false } = {}) => ({
  // The severity icon's placeholder, where the library does not give the glyph.
  uses: ['icon'],
  fixed: MARKED_FIELDS,
  booleans: { Mark: true, 'Show description': false, 'Show option descriptions': false },
  root: {
    type: 'frame',
    name: 'container',
    layout: 'VERTICAL',
    bind: { gap: 'container.row-gap' },
    children: [
      {
        // The web's legend and description: the description sits description.margin-block-start
        // (2 px) under the legend, and container.row-gap separates the pair from the options (the
        // legend's bottom margin on the web when no description follows; with a description the web
        // takes 2 px back, DESCRIPTION_END below).
        type: 'frame',
        name: 'heading',
        layout: 'VERTICAL',
        bind: { gap: 'description.margin-block-start' },
        children: [
          withMark({
            type: 'text',
            name: 'legend',
            text: 'Options',
            property: 'Legend',
            bind: { fill: 'legend.color', typography: 'legend.typography' },
          }, 'legend-row'),
          {
            type: 'text',
            name: 'description',
            text: 'Description',
            property: 'Description',
            visibleProperty: 'Show description',
            bind: { fill: 'description.color', typography: 'description.typography' },
          },
        ],
      },
      ...((body) => (messageGap ? [{ type: 'frame', name: 'body', layout: 'VERTICAL', bind: { gap: 'message.margin-block-start' }, children: body }] : body))([
        options(control, 'vertical', 'VERTICAL', firstLine),
        options(control, 'horizontal', 'HORIZONTAL', firstLine),
        messageNode({ fill: false }),
      ]),
    ],
  },
  notDrawn: [TRANSITION, SEVERITY_ICON_FONT, ASTERISK, DESCRIPTION_END],
});

/** Auto layout spaces the heading and the options by one gap whether the description shows or not. */
export const DESCRIPTION_END = { slot: 'description.margin-block-end', reason: 'Figma auto layout separates the heading and the options by one gap, container.row-gap (6 px), whether the description shows or not: the Checkbox group\'s value (Forms decision forms-group-heading-gap, the same 6 px); the Radio group\'s 4 px between the description and the first option, until its refinement (#132), is drawn as 6 px.' };

/** A component property cannot switch a bound gap: the set draws a column 4 px apart, descriptions shown or not. */
export const OPTIONS_DESCRIBED = { slot: 'container.gap.vertical-described', reason: 'A Figma boolean property (Show option descriptions) cannot switch the gap bound to the options frame: the set draws a column with container.gap.vertical (4 px) whether the option descriptions show or not; on the web a column whose options have descriptions takes 6 px (decision options-gap-described).' };

/** The pointer target is not drawn: Figma draws the row, the web reaches 24 px with a hit region around it. */
export const OPTION_TARGET = { slot: 'option.min-height', reason: 'The pointer target is not drawn: the set draws each option\'s row at its own height, as the Checkbox does; on the web each option is at least 24 px minus the gap between options tall and its hit region, the label\'s ::after, reaches 24 px around the row (decision touch-target-hit-region), and on iOS and Android the hit region is the native row\'s.' };

const blueprint = group(checkboxControl, { firstLine: true, messageGap: true });
export default { ...blueprint, notDrawn: [...blueprint.notDrawn, OPTIONS_DESCRIBED, OPTION_TARGET] };
