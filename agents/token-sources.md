# Where the tokens come from

The Figma library, its local export, the additions, the Figma component exports, how to
plug another export, and how to draw a component in Figma. Part of the agent guide: start from the root `AGENTS.md`.

## The local export

The Figma library is private. Its export lives in `raw_content/` at the repository root, on the
machines that have it: git ignores the directory, so it is **never committed**, never quoted,
and never named in a spec, a token, the docs, the site or a commit message. Those say "the Figma
library". Nothing in `pnpm check` or CI reads it: `pnpm tokens:figma-library` and the tests that
read it skip without it. When the work needs it (a comparison with Figma, the origin of a token)
and it is missing, ask for it rather than guessing. A new worktree starts without it: copy it
from the main checkout.

## The repository leads

The repository is the source of truth; Figma follows it. Nothing is reported back to the Figma
prototypes or to the Figma library: no issue lists departures, variables to bind or values for
the designers to change, token issues included (since 2026-12-09). A decision taken here
(a component token, a raw or semantic addition asked first, a dark value) stays here, and the
Figma side is generated from the repository: the Figma token format and the Figma plugin, which
draws the components bound to variables recreated from the tokens (`pnpm figma:export`, "Drawing
a component in Figma" below). The exports in `raw_content/` remain read-only reference material:
a candidate rendering to compare with, never a target to converge to.

## Where the tokens come from

The raw and semantic tokens have two origins, kept in separate directories so that the origin
of any token shows in its path:

- **The Figma library.** Its design tokens export (`raw_content/`: Colors / Base, Colors /
  Palette Switch, Colors / Mapped light and dark, Dimension, Effect, Typography) is **read-only**
  reference material: nothing reads it at build time. `scripts/figma-library.mjs --write`
  recreated it once as clean DTCG: Colors / Base and the Palette Switch in
  `packages/tokens/src/raw/` (hidden primitives), Colors / Mapped, Dimension, Effect and
  Typography in `packages/tokens/src/semantic/` (read by components and the site), the dark
  mapping in `packages/tokens/src/modes/dark/`: the same paths, the same values (lengths in px,
  opacity as 0-1), the same aliases, errors and limitations included (typos, aliases to colors it does not contain, kept
  as literals, contrast failures recorded as known issues of the Color foundation). Colors the
  library composes from a step and an opacity are written as the resulting color. The Palette
  Switch is in its Ash mode; Slate is not recreated yet.
- **Additions.** `packages/tokens/src/additions/{semantic,modes/dark}/` and `packages/tokens/src/platforms/` hold the few
  tokens the design system adds because the Figma library lacks them to render the components
  and lay out a form: line heights, letter spacing, motion, the icon font, `transparent`, the
  focus ring, the Forms family (`form.*`, Forms foundation: the defaults every form control
  aliases and the gaps of a form's layout), the text styles (`text.*`, Typography foundation:
  the typography composites designers set text with, #148 step 8), and the iOS and Android font
  families. Their directory says so; their `$description`, like every token's, says what they are
  and never names Figma (`packages/tokens/AGENTS.md` "Rules"). Nothing else is added: no semantic
  layer of sizes or radii over the library's scales. The one exception is the Forms family's dimensions (its font
  sizes per control size and its part gap, `form.<part>.font-size.<size>`, `form.container.gap`),
  approved by the team with decision `forms-token-family`, and the rhythm of a group of choices
  (`form.options.*`, decision `forms-option-gaps`); it covers that family only. A new
  addition is a decision to ask for, never a convenience.
- **Component exports.** `raw_content/components/<id>-variants-raw.json` is the Figma export of
  a component set of the Figma library, made with figma-cli: its variant properties and their
  defaults, then every variant with its auto layout (padding, gap, radius, size), fills,
  strokes and children (label text, icon instances). It holds no tokens: `scripts/figma-library.mjs`
  does not read it and nothing reads it at build time. Like the rest of the export, it is
  read-only and local. It is a **candidate rendering** a component is compared with, one difference at a
  time, through the decision loop (`agents/workflow.md` "Compare a component with its Figma export").
  Cite what it shows (values, variant names) as "the Figma prototype", never its path.

These files are the starting point the system evolves from, by decisions (`agents/workflow.md`): edit them like
any token file. `pnpm tokens:figma-library` reports every token of the library that has since
been added, removed or changed; `--write` would undo that evolution, so it is not run again.

### Plugging another export

1. Drop the exported files into a tier directory (any file names, any nesting; every `*.json`
   under a tier's `sources` in `packages/tokens/tokens.config.json` is loaded and deep-merged). Delete the
   files they replace. Figma exports lengths as `$type: "number"` and opacity as a
   percentage: convert them to `dimension` (`{ "value", "unit": "px" }`) and to a 0-1 number,
   or the CSS gets unitless lengths. `scripts/figma-library.mjs` shows one way to do it.
2. If the export puts raw and semantic tokens in one file, split them by top-level group into
   the two directories, or point both tier `sources` in `packages/tokens/tokens.config.json` at distinct
   subfolders.
3. Run `pnpm tokens:build`. The only coupling between the tokens and the components is the set
   of semantic paths referenced by `packages/tokens/src/components/*.tokens.json`. The build lists every
   unresolved alias; repoint those aliases to the equivalent semantic tokens.
4. Supported value shapes: legacy strings (`"#2563eb"`, `"16px"`) and DTCG 2024+ objects
   (`{ "colorSpace", "components", "alpha", "hex" }`, `{ "value", "unit" }`), `$type`
   inherited from groups, composites `typography`, `shadow`, `border`, and aliases anywhere,
   including inside composites. Add a case to `scripts/test/dtcg.test.mjs` if you extend it.
5. Font families: `packages/components/src/fonts.css` loads every family the tokens name from Google Fonts. If the
   tokens name another family, update its URL (the validator checks it).
6. Platform values: anything that differs per platform (system font family, touch target
   heights) goes to `packages/tokens/src/platforms/<id>/` with the same paths as the base tokens. The build
   refuses an overlay that adds a path or touches a component token.
7. Modes: Figma exports one file per mode of a collection (`light.tokens.json`,
   `dark.tokens.json`). The default mode's file goes to `packages/tokens/src/semantic/`, every other one to
   `packages/tokens/src/modes/<id>/` with a `modes` entry in `packages/tokens/tokens.config.json` (`scheme`, `sources`).
   Keep only the semantic tokens whose value differs from the default mode; the build refuses a
   mode that adds a path, overrides a raw or component token, or overrides a token a platform
   overlay also overrides.

## Drawing a component in Figma

`pnpm figma:export [id…]` goes the other way: from the repository to a Figma file. It builds the
Figma development plugin of `@quantum-ds/figma` into `packages/figma/dist/` (not committed; `pnpm
build` builds it too; run it again after any change to a spec or a token). In the Figma desktop
app, **Plugins > Development > Import plugin from manifest…** with
`packages/figma/dist/manifest.json`, then run **Quantum components** > **Variables and
components** in a design file (**Variables only** creates the same variables, every token's, and draws
nothing: the one way to get the tokens into Figma, `@quantum-ds/tokens` has no Figma format,
#148 step 1b): its window
(built with the design system) shows the progress of each component and the warnings, and stays
open until closed. The package's own rules are in `packages/figma/AGENTS.md`.
Without ids it draws every component; with ids, those and the components their instances use.

- **Variables.** One collection per token tier: `Quantum / 1. Raw` (no scope, so in no picker,
  but published like the others so that projects can alias it from their own semantic variables), `Quantum / 2. Semantic` (scoped from a word of each path, `semanticScopes`, so that the pickers
  offer a text color for text and a gap for a gap; a `Light` and a `Dark` mode, from the token modes; a second mode
  needs a paid Figma plan) and `Quantum / 3. Component`. Both commands create the
  variable of every token, bound by a drawn component or not, the slots a blueprint lists in
  `notDrawn` included: designers use the tokens in their pages too, and a scale with missing steps
  reads as an error. Only the types Figma has no variable for (durations, easings) are left out. Figma lists the collections by name, so the number keeps the tier order; in the pickers,
  where Raw never shows, Semantic comes before Component (#148 step 7). A variable is named after its token path (`button/container/gap/medium`), a
  typography token gives one variable per member (`button/label/typography/medium/font-size`),
  aliases stay aliases, and the web code syntax is the token's CSS variable. These are the
  repository's tokens, not the Figma library's own collections: the plugin never edits those.
  Running it again updates the values in place, so a variable keeps its id and every layer stays
  bound to it (#148 step 2): each variable is tagged with its token path (shared plugin data
  `quantum`/`token`, `button.container.gap.medium`) and found by that tag first, then by its name;
  one renamed by hand is found and given its token's name again, with a warning (the repository
  names it, and the name is what Dev Mode shows). A variable of the Quantum collections that no token
  produces any more (a token deleted or renamed in the repository) is reported in the window and
  the console, and left as it is: the designers delete it once nothing uses it. The web values are
  exported: platform overlays are not.
- **Text styles** (#148 step 8). Every text style token (`text.*`, Typography foundation) is a
  Figma text style, drawn by a component or not, since designers set text with them in pages
  too: named after its path in folders (`text.label-compact.md.medium` is `Label compact/md/Medium`),
  its family, size, weight and letter spacing bound to its members' variables, its line height a
  percentage. A drawn text carries the style its typography token aliases, and binds no
  typography variable of its own: Figma would put them in the style's place (team, #148 step 8).
  The component's typography variables (`button/label/typography/medium/font-size`) stay in the
  library for designers. Both commands create or update the styles in place, found by name.
- **Blueprints.** A component is drawn from its blueprint, `packages/figma/src/blueprints/<id>.mjs`:
  its Figma layer tree, read from the web implementation, naming the token slot that drives each
  field (format in `packages/figma/src/plan.mjs`). A blueprint holds no value: in each variant,
  the engine binds the token the slot makes active for that configuration (`activeTokens`,
  `scripts/lib/token-map.mjs`), the one the CSS reads. A new component needs a blueprint
  (`pnpm test` fails without one; `pnpm new:component` writes a starter one, rewritten from the
  real CSS and template), and every token slot of a component is bound by its blueprint or listed
  in its `notDrawn` with the reason; a changed CSS structure changes the blueprint.
- **The component set.** On a page named after the component: one variant per option of every
  enum property and per state (a state a boolean property sets, such as `disabled` or `checked`,
  is a value of State, as in the spec's state list), plus the axes a blueprint adds when the layout
  depends on something else (the button's icon slots, whose padding differs). A state an enum
  property sets (`error`, set by `severity: "error"`) is left out of State when that enum is an
  axis: the axis already draws it, and State crosses it (`Severity=error, State=focus-visible`)
  instead of naming it twice or contradicting it (`Severity=error, State=warning`). State takes
  one value at a time, so two states at once are not drawn (hover with focus, or a focused
  read-only field, whose ring the web draws over its read-only fill): accepted for every component,
  a designer overrides the variant (#103 step 23, Q3). A blueprint
  takes an enum out of the axes with `fixed` (`fixed: { markedFields: 'optional' }`: every variant
  draws that option, and a state it sets stays in State), and sets a value computed from a token
  without a variable with `derive` (`['mark.typography', 0.25]`: a quarter of its font size;
  `['message.typography', 1, 'line']`: one line, font size x line height). The default
  variant is the top-left one. Text properties carry the texts, instance swap properties the icons
  that are content (**Icons** below), BOOLEAN properties show the optional parts, a row whose children
  wrap takes `wrap` and a part that hugs up to a width `maxWidth` (the fields' label wraps at the
  field's width, its mark then on its own line, #103 step 23 Q2), the set's description is the spec's
  summary followed by the blueprint's `note` (guidance for the designer), focus rings are frames
  outside the border in `focus-visible`, or, for a part without an `outline-offset` slot (the
  text-entry controls), flush over the border, in focus and in every severity state too (the
  severity's color and width, the focus width when focused through its token for two states
  `outline-width.focus-visible-<severity>`, none when disabled), and a part that is another component (the
  dropdown's trigger) is an instance of it. A component set that already exists is updated in
  place (#148 step 3), found by its tag (shared plugin data `quantum`/`component`) then by its
  name: the set, each variant (tagged `quantum`/`variant` with its name) and each layer of the
  same name and type are redrawn, not replaced, so they keep their ids; the instances of every
  file keep their main component and the overrides designers made on its layers, and each
  property keeps its key, so the values instances set survive. A layer or a property the plan no
  longer has is removed; a variant it no longer has is kept below the others, with a warning,
  for the instances that may still show it: the designers delete it once nothing uses it. A set
  whose fingerprint has not changed is left as it is ("Up to date"): the build hashes each
  component's plan, the values it computes from and the plugin's code (`withFingerprints`,
  `src/plan.mjs`), and the plugin keeps the hash on the set. An update writes only the fields
  whose value differs, since every write to a component in use costs Figma a layout and an
  update of its instances (a first Button update took about 10 minutes when every field was
  rewritten).
- **What Figma cannot hold** is set without a variable or left out. A slot it cannot draw is
  listed in its blueprint's `notDrawn` and exports no variable: durations and easings (no
  variable type), the icon font (family, weight and axes: an icon is an instance), the web's line floor
  (`control.line-height`), the animations' low opacities, a visually hidden label's clip, and the
  parts drawn on other platforms only (the fields' asterisk, Android and Windows: a mock of those
  binds the semantic error text color and `space.*` directly). A unitless line height is kept
  (Figma reads a number variable as pixels, so the text sets it as a percentage), and values
  computed from a token (the outline radius, a check mark's size, a message line) and the widths
  the web takes from its container (a literal width) are set without a variable. A color the web inherits has no token: its blueprint
  binds a stand-in the spec decides (the Icon's `current` is drawn as `neutral`, decision
  `current-drawn-as-neutral`), and the designer overrides it on the instance.
- **Icons** (#148 step 1c). No icon font: every icon is an instance, sized by its slot (`bind:
  { size }`) and colored on its layer named `Vector` (`overrides: { Vector: { fill } }`), an
  override Figma keeps on a swap when the new icon has a layer of that name. The team's rule:
  - an icon that is **content** (the Button's and the Icon button's icons, the Text field's
    leading icon, a Dropdown item's icon) is an `instance` of the Icon component, a placeholder (a
    single flattened `Vector`, a dashed square around a question mark), exposed as an instance swap
    property (`swap`), except a Dropdown item's, which designers swap by selecting it;
  - an icon that is the component's **anatomy** (the Accordion's, Dropdown's and Select's chevrons,
    the severity icons, the Breadcrumb's separator, the Pagination's arrows) is a `symbol`: an
    instance of the team's Material Symbols Figma library, imported by the key of its component set
    (`packages/figma/src/material-symbols.json`: glyph -> key, every glyph of the library, so a new
    one needs no new export). The library must be published and the account have access to it; it
    need not be enabled in the file. A glyph a nested instance shows is swapped in through its
    property (`swaps`, the Dropdown's trigger). The variant drawn is Fill off, Grade normal, the
    library's smallest size not under the slot, resized. A glyph that cannot be imported is drawn
    as the Icon placeholder, with a warning.

  An icon a designer swaps in is a component, a single filled layer named `Vector` when it has one
  color (strokes outlined, then flattened: the color is set on the fill), no layer named `Vector`
  when it has several (a logo keeps its colors). The Icon component's description says so.
- **Fonts.** The plugin loads every family the tokens name.

## Drawing a component in Penpot

`pnpm penpot:export [id…]` does the same for Penpot. It builds the plugin of `@quantum-ds/penpot`
into `packages/penpot/dist/` (not committed; `pnpm build` builds it too) and `pnpm penpot:serve`
serves it at http://localhost:4400, since Penpot loads a plugin over HTTP. In Penpot (2.18 or
later: the plugin API of tokens and variants), open a file, open the plugin manager (Ctrl + Alt + P),
install `http://localhost:4400/manifest.json` and run **Quantum components**: its window, the Figma
plugin's window with Penpot's theme, shows the progress and the warnings and stays open until
closed. The package's own rules are in `packages/penpot/AGENTS.md`. Without ids it draws every
component; with ids, those and the components their copies use.

- **Tokens.** The plugin writes `packages/tokens/dist/penpot/tokens.json`, the Penpot token file
  the token build publishes, into the file's tokens: the sets `Foundation`, `Component`,
  `Mode/Light` and `Mode/Dark`, and the themes `Mode / Light` and `Mode / Dark`, the default one
  active. It keeps the tokens the drawn components reach and every token they reference; a token is
  named after its path (`button.container.gap.medium`), keeps its Penpot type (`spacing`, `sizing`,
  `borderRadius`… from the property its path names) and its references, so switching the theme
  switches every component. A `number` or `opacity` value (`1.5`) is written as text (`"1.5"`): the
  token file keeps DTCG numbers, which Penpot's Tokens panel imports, but its plugin API takes only
  text for them. Running it again updates the values in place (a number the Tokens panel imported
  equals its text and is left as it is); a token of another type under the same name is left
  alone, with a warning.
- **Blueprints.** Penpot draws the Figma blueprints (`packages/figma/src/blueprints/`), expanded by
  the same engine: the same variants, bound to the same tokens. The plan then translates each Figma
  field to the Penpot token property that drives it (a padding, a gap along the layout direction,
  each corner radius, the stroke width, a minimum size of a layout child, the typography token of a
  text). A blueprint change is a change of both drawings; nothing is written for Penpot alone.
- **The component.** On a page named after the component: every variant drawn as a board with a
  flex layout, laid out in the Figma grid, made a component, then all of them combined into one
  component with variants whose properties are the Figma variant properties. Penpot components have
  no text or boolean properties: a copy overrides its texts directly, and an
  optional part is shown or hidden as the boolean's default says, which a copy changes. A wrapping
  row is a flex layout with `wrap`, a maximum width the layout child's; a blueprint's `note` is the
  annotation of the default variant (Penpot has no component description). Focus rings
  are rectangles drawn as in Figma: outside the border in `focus-visible`, or flush over the border
  of a text-entry control, in focus and in every severity state too, and a part that is another component
  (the dropdown's trigger) is a copy of it. A component that already exists is kept as it is.
- **What Penpot cannot hold** is set to the token's value, and `dist/plan.json` lists it per
  component (`unbound`, with the tokens, and `approximations`): the divider's thickness (a border width as a
  size), the minimum size of a component itself (Penpot honours it inside a layout only: the
  component is given that size when its content is smaller), a border on one side (a line along it,
  until the plugin API has per-side strokes), a baseline alignment (aligned to the end), an arc
  (an open path) and a glyph of the Material Symbols library (a copy of the Icon placeholder: the
  plugin API imports no library component by key). A slot listed in `notDrawn` writes no token, as
  in Figma (durations, easings, the icon font, the asterisk…), unless a drawn token references it.
- **Icons.** Every icon is a copy of the Icon component, a placeholder whose filled path, named
  `Vector`, scales with it: sized by its slot's token and colored with its slot's color token.
- **Fonts.** Penpot's fonts are its own catalog (Google Fonts, where Inter comes from) and the
  team's fonts: the plugin finds each family by name, and a text whose family is missing keeps
  Penpot's default font, with a warning.
