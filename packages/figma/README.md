# @quantum-ds/figma

[![npm version](https://img.shields.io/npm/v/@quantum-ds/figma)](https://www.npmjs.com/package/@quantum-ds/figma)

> [!WARNING]
> **Experimental: Quantum NextGen.** This package belongs to Quantum NextGen, the next major version of the Quantum Design System, developed on the [`nextgen`](https://github.com/ThalesGroup/quantum/tree/nextgen) branch. It is experimental: what the plugin draws, and how, may change or break in any release, without notice. Do not use it in production.

The Quantum components in Figma: a Figma plugin that draws every component of the design system
as a Figma component set bound to Figma variables recreated from
[`@quantum-ds/tokens`](../tokens), following the specifications of
[`@quantum-ds/components`](../components). It is also the way to get the tokens into Figma as
variables without the components: `@quantum-ds/tokens` has no file for Figma's own import.

## Usage

```sh
pnpm add @quantum-ds/figma@alpha
```

Then, in the Figma desktop app: **Plugins > Development > Import plugin from manifest…**, pick
`node_modules/@quantum-ds/figma/dist/manifest.json`, open a design file and run **Quantum
components** > **Variables and components**, or **Variables only** to create every token's
variable without drawing anything. Its window, built with the design system, shows the progress of the run (the
variables, then each component, with its status) and the warnings at the end; close it when it
is done. Both commands create or update three variable collections (`Quantum / 1. Raw`, `Quantum / 2. Semantic` with a
Light and a Dark mode, `Quantum / 3. Component`) and a text style per text style of the
Typography foundation (`Display`, `Heading/1`, `Paragraph/md/Regular`, `Code/md`…), and
**Variables and components** draws each component on its own page, its texts set with those
styles, creating only the variables the components and the text styles bind.

Running the plugin again updates everything in place. A variable keeps its id, so the layers
bound to it stay bound, even when it was renamed by hand (it gets its token's name back, with a
warning). A component set keeps its id, and so do its variants and their layers: the instances
in your designs keep their main component, the overrides you made on them and the values of its
properties. A component the design system has not changed since the last run is left as it is
("Up to date"), and an update writes only what differs, so a re-run is quick. A variable of the
Quantum collections that no token produces any more, and a variant
the design system no longer has, are listed in the warnings and left as they are: delete them
once nothing uses them.

To update a published library, run the plugin in a branch of the library file, review the
branch, merge it, then publish from the main file. A Figma branch and its merge keep the id and
the key of every variable, component set and variant, and the data the plugin tags them with
(a variable created in the branch keeps in the main file the id and key it had there), so the instances in the files that use the library stay
linked and keep their overrides when they accept the update (#148 step 4).

The package ships the plugin only: `dist/manifest.json`, `dist/code.js` (the plugin, with every
component and variable it draws) and `dist/ui.html` (its window).

The Dark mode needs a Figma plan that allows several modes per collection.

## Icons

No icon font is needed: every icon is an instance of a component.

- **An icon that is content** (a Button's leading and trailing icons, an Icon button's icon, a
  Text field's leading icon, a Dropdown item's icon) is an instance of the **Icon** component, a
  placeholder (a dashed square around a question mark). Swap it for any icon component: through
  the component's instance swap property (`Leading icon swap`, `Icon`…), or by selecting it (a
  Dropdown item's icon). The slot sets its size, and its color on the icon's layer named `Vector`.
- **An icon that is part of the component** (a chevron, a severity icon, the Breadcrumb's
  separator, the Pagination's arrows) is an instance of the **Material Symbols** Figma library,
  imported by the key of its component (`src/material-symbols.json`, every glyph of the
  library). The library must be published and your account must have access to it; it need not be
  enabled in the file. Where an icon cannot be imported, the Icon placeholder stands in and the
  plugin says so.

An icon you swap in follows one convention, so that it takes the slot's color:

- **One color:** a single filled layer named `Vector`, Figma's name for a flattened shape. Draw
  it, outline its strokes (Outline stroke) and flatten it: a stroke would not take the color,
  which is set on the fill.
- **Several colors** (a logo): no layer named `Vector`, so that every layer keeps its color.
- **A component:** an instance swap takes components only; paste an SVG, then make it a
  component first.

## Development

From the root of the monorepo, the plugin is built into `packages/figma/dist/` from the
specifications, the tokens and one blueprint per component (`src/blueprints/`):

```sh
pnpm install
pnpm figma:export            # every component
pnpm figma:export button     # some of them (and the components their instances use)
```

`pnpm build` builds it too, and `dist/plan.json` holds what the plugin draws, to read. The
rules of the package are in [AGENTS.md](AGENTS.md); the change workflow is in the root
[AGENTS.md](../../AGENTS.md) and [`agents/`](../../agents/).

## License

[MIT](LICENSE)
