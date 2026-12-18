/**
 * Button (packages/components/src/components/button/button.css): a horizontal auto layout, the
 * label between an optional icon on each side. Each icon slot is a variant axis because the
 * padding of a side depends on whether it holds an icon (spec layout.notes). Each icon is an instance
 * of the Icon placeholder, exposed as an instance swap property (`Leading icon swap`), sized by the
 * Button's icon size and colored with its label color, set on the placeholder's `Vector` layer
 * (#148 step 1c).
 */
const LEADING = 'Leading icon';
const TRAILING = 'Trailing icon';

/** Inline padding of a side: icon side, label side next to an icon, or the plain padding. */
const padding = (side) => (v) => {
  const start = v.axes[LEADING];
  const end = v.axes[TRAILING];
  if (side === 'start' ? start : end) return 'container.padding-inline.icon-side';
  return start || end ? 'container.padding-inline.label-side' : 'container.padding-inline';
};

const icon = (position, axis) => ({
  type: 'instance',
  name: `icon-${position}`,
  when: (v) => v.axes[axis],
  component: 'icon',
  // The Icon placeholder, the default of the swap property; the slot sets its size.
  variant: () => ({}),
  swap: `${axis} swap`,
  bind: { size: 'icon.size' },
  overrides: { Vector: { fill: 'label.color' } },
});

export default {
  uses: ['icon'],
  axes: [
    { name: LEADING, values: [false, true] },
    { name: TRAILING, values: [false, true] },
  ],
  root: {
    type: 'frame',
    layout: 'HORIZONTAL',
    align: { primary: 'CENTER', counter: 'CENTER' },
    bind: {
      fill: 'container.background',
      stroke: 'container.border-color',
      strokeWeight: 'container.border-width',
      radius: 'container.border-radius',
      minHeight: 'container.min-height',
      gap: 'container.gap',
      paddingY: 'container.padding-block',
      paddingLeft: padding('start'),
      paddingRight: padding('end'),
    },
    focusRing: 'container',
    children: [
      icon('start', LEADING),
      { type: 'text', name: 'label', text: 'Button', property: 'Label', bind: { fill: 'label.color', typography: 'label.typography' } },
      icon('end', TRAILING),
    ],
  },
  notDrawn: [
    { slot: 'container.transition', reason: 'Figma variables have no duration or easing.' },
    { slot: 'icon.font-family, icon.font-weight, icon.fill, icon.grade, icon.optical-size', reason: 'An icon is an instance of the Icon placeholder, swapped for any icon: no icon font is drawn.' },
  ],
};
