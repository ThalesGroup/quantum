/**
 * Radio group (packages/components/src/components/radio-group/radio-group.css): the Checkbox
 * group's tree (src/blueprints/checkbox-group.mjs): legend, description, three options
 * stacked or in a row, message; a forced state on the first option only, except disabled,
 * which applies to the whole group (the severity is the `Severity` axis, so it reaches every option).
 *
 * The control is the Checkbox's box with the round radius (control.border-radius), and its dot,
 * 0.4 x the control size in control.color, an ellipse centered in it in the checked state.
 * The spec's Intent axis chooses the selected fill, border and dot, including in error; the
 * shared focus ring sits 2 px from the control, as in the Checkbox group.
 */
import { box } from './checkbox.mjs';
import { group, OPTIONS_DESCRIBED, OPTION_TARGET } from './checkbox-group.mjs';

const dot = {
  type: 'ellipse',
  name: 'dot',
  when: (v) => v.state === 'checked',
  absolute: { x: 'center', y: 'center' },
  derive: { size: ['control.size', 0.4] },
  bind: { fill: 'control.color' },
};

const blueprint = group(box([dot]), { firstLine: true, messageGap: true });
export default { ...blueprint, notDrawn: [...blueprint.notDrawn, OPTIONS_DESCRIBED, OPTION_TARGET] };
