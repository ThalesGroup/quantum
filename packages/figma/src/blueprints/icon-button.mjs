/**
 * Icon button (packages/components/src/components/icon-button/icon-button.css): a square
 * horizontal auto layout (minimum width and height from the size) with a minimum padding on
 * every side, the button's block padding, the icon centered in it. It renders as the button
 * (scripts/lib/mirrors.mjs) with only an icon: an instance of the Icon placeholder, exposed as an
 * instance swap property (`Icon`), sized by the icon size and colored with the icon color on its
 * `Vector` layer (#148 step 1c). The label is the accessible name only: it is not drawn.
 */
export default {
  uses: ['icon'],
  root: {
    type: 'frame',
    name: 'container',
    layout: 'HORIZONTAL',
    align: { primary: 'CENTER', counter: 'CENTER' },
    bind: {
      fill: 'container.background',
      stroke: 'container.border-color',
      strokeWeight: 'container.border-width',
      radius: 'container.border-radius',
      minWidth: 'container.min-width',
      minHeight: 'container.min-height',
      padding: 'container.padding',
    },
    focusRing: 'container',
    children: [
      {
        type: 'instance',
        name: 'icon',
        component: 'icon',
        // The Icon placeholder, the default of the swap property; the slot sets its size.
        variant: () => ({}),
        swap: 'Icon',
        bind: { size: 'icon.size' },
        overrides: { Vector: { fill: 'icon.color' } },
      },
    ],
  },
  notDrawn: [
    { slot: 'container.transition', reason: 'Figma variables have no duration or easing.' },
    { slot: 'icon.font-family, icon.font-weight, icon.fill, icon.grade, icon.optical-size', reason: 'The icon is an instance of the Icon placeholder, swapped for any icon: no icon font is drawn.' },
  ],
};
