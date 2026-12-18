/**
 * Icon (packages/components/src/components/icon/icon.css), drawn as the placeholder every icon slot
 * shows (#148 step 1c): one component, no variant, a square holding a single flattened
 * vector named `Vector` (a dashed outline around a question mark, its strokes outlined), so no icon
 * font is needed and the slot reads as one to fill. Its size and color are set where it is used: a
 * slot is an instance of it, sized by its component (the Button's icon size), exposed as an instance
 * swap property so designers replace it with any icon, and it overrides the fill of the `Vector`
 * layer with its own color. Figma keeps that override on a swap when the new icon has a layer named
 * `Vector` too, the name Figma gives a flattened shape.
 *
 * Drawn at the default size (medium) and in the default color, current, which has no token (the web
 * glyph inherits the surrounding text color): drawn as neutral on the base surface (decision
 * current-drawn-as-neutral), for the slot or the designer to override.
 * upstream(figma): upstream(penpot): no fill inherits the color of the text around it.
 */

/**
 * The placeholder in a 24 x 24 box, flattened: the dashed outline (1 px dashes of 2 px, 2 px apart,
 * inside the box) and a question mark (its hook and stem outlined, its dot), as filled shapes, in the
 * path syntax Figma's vectorPaths take (absolute M, L, Q, C and Z, space separated).
 */
export const PLACEHOLDER = 'M 1 0 L 3 0 L 3 1 L 1 1 Z M 1 23 L 3 23 L 3 24 L 1 24 Z M 0 1 L 1 1 L 1 3 L 0 3 Z M 23 1 L 24 1 L 24 3 L 23 3 Z M 5 0 L 7 0 L 7 1 L 5 1 Z M 5 23 L 7 23 L 7 24 L 5 24 Z M 0 5 L 1 5 L 1 7 L 0 7 Z M 23 5 L 24 5 L 24 7 L 23 7 Z M 9 0 L 11 0 L 11 1 L 9 1 Z M 9 23 L 11 23 L 11 24 L 9 24 Z M 0 9 L 1 9 L 1 11 L 0 11 Z M 23 9 L 24 9 L 24 11 L 23 11 Z M 13 0 L 15 0 L 15 1 L 13 1 Z M 13 23 L 15 23 L 15 24 L 13 24 Z M 0 13 L 1 13 L 1 15 L 0 15 Z M 23 13 L 24 13 L 24 15 L 23 15 Z M 17 0 L 19 0 L 19 1 L 17 1 Z M 17 23 L 19 23 L 19 24 L 17 24 Z M 0 17 L 1 17 L 1 19 L 0 19 Z M 23 17 L 24 17 L 24 19 L 23 19 Z M 21 0 L 23 0 L 23 1 L 21 1 Z M 21 23 L 23 23 L 23 24 L 21 24 Z M 0 21 L 1 21 L 1 23 L 0 23 Z M 23 21 L 24 21 L 24 23 L 23 23 Z M 10.33 10.28 L 10.23 9.91 L 10.2 9.6 L 10.23 9.29 L 10.31 8.98 L 10.44 8.7 L 10.62 8.44 L 10.84 8.22 L 11.1 8.04 L 11.38 7.91 L 11.69 7.83 L 12 7.8 L 12.31 7.83 L 12.62 7.91 L 12.9 8.04 L 13.16 8.22 L 13.38 8.44 L 13.56 8.7 L 13.69 8.98 L 13.77 9.29 L 13.8 9.6 L 13.77 9.91 L 13.69 10.22 L 13.56 10.5 L 13.48 10.66 L 11.34 12.35 L 11.2 14.2 L 12.8 14.2 L 12.66 13.25 L 14.51 11.88 L 14.94 11.3 L 15.19 10.76 L 15.35 10.19 L 15.4 9.6 L 15.35 9.01 L 15.19 8.44 L 14.94 7.9 L 14.6 7.41 L 14.19 7 L 13.7 6.66 L 13.16 6.41 L 12.59 6.25 L 12 6.2 L 11.41 6.25 L 10.84 6.41 L 10.3 6.66 L 9.81 7 L 9.4 7.41 L 9.06 7.9 L 8.81 8.44 L 8.65 9.01 L 8.6 9.6 L 8.65 10.19 L 8.78 10.7 Z M 13.05 16.6 L 12.91 17.12 L 12.53 17.51 L 12 17.65 L 11.47 17.51 L 11.09 17.12 L 10.95 16.6 L 11.09 16.08 L 11.47 15.69 L 12 15.55 L 12.53 15.69 L 12.91 16.07 Z';

export default {
  // One component: the size, the color and the surface are the slot's (#148 step 1c).
  fixed: { size: 'medium', color: 'current', surface: 'base' },
  // The icon convention a swapped icon follows (Figma, Penpot: at most 300 characters).
  note: "Swap this placeholder for any icon component. A one-color icon is a single filled layer named Vector (flatten it, outline its strokes): it takes the slot's color. A multicolor icon has no layer named Vector, so it keeps its own colors.",
  root: {
    type: 'frame',
    bind: { size: 'container.size' },
    context: (v) => (v.props.color === 'current' ? { props: { color: 'neutral' } } : {}),
    children: [
      {
        type: 'vector',
        name: 'Vector',
        path: PLACEHOLDER,
        fillRule: 'NONZERO',
        absolute: { x: 'center', y: 'center' },
        constraints: { horizontal: 'SCALE', vertical: 'SCALE' },
        derive: { size: ['container.size', 1] },
        bind: { fill: 'container.color' },
      },
    ],
  },
  notDrawn: [
    { slot: 'container.font-family, container.font-weight, container.fill, container.grade, container.optical-size', reason: 'The placeholder is a vector, and a swapped icon brings its own shape: no icon font is drawn.' },
    { slot: 'container.size (other than medium), container.color (other than neutral on base)', reason: 'One placeholder: its size and color are set by the slot that uses it, or by the designer.' },
  ],
};
