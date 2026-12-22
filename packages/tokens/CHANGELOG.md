# Changelog

All notable changes to this project will be documented in this file.

> [!NOTE]
> 1.10.0 is the first open source version of `@quantum-ds/tokens`. Previous versions were only released internally at Thales and are not publicly available.

## 2.0.0-alpha.0 (unreleased)

The tokens are rewritten for the next major version of Quantum. The package is built from the monorepo's token pipeline (`scripts/build-tokens.mjs`, which checks the tiers, overlays and modes and writes the CSS read by the docs site) and from Style Dictionary (`style-dictionary.config.mjs`, every other format). `dist/` is built, not committed.

### Breaking changes

- The tokens are reorganised in three tiers, raw (hidden primitives), semantic (what products and components read) and component (one file per component), with per-platform (`ios`, `android`) and per-mode (`light`, `dark`) overlays. Every token path, so every CSS variable, Sass variable, JavaScript export and Android resource name, changes.
- The outputs of version 1 are generated from the new tokens, with the same file names: `dist/tokens*.css`, `dist/tokens*.scss`, `dist/tokens-es6*.js` and `.d.ts`, `dist/variables-css.js`, `dist/resources*.xml`, `dist/penpot/tokens.json`, `dist/tokens_studio/` and `dist/dtcg/` (the DTCG sources, with `quantum.resolver.json`). A `-dark` file holds every token whose value differs in the dark mode, a component token aliasing a changed semantic token included. Typography tokens are split into `font-family`, `font-size`, `font-weight`, `line-height` and `letter-spacing` everywhere, the CSS variable names of `dist/css/`. The Android resources apply the `android` platform overlay.
- New outputs: `dist/css/` (CSS custom properties per tier and component, with one rule per mode context and an `index.css` entry point), `dist/platforms/<platform>/<mode>.tokens.json` (resolved DTCG trees) and `dist/shiki-theme.json` (syntax highlighting theme).
- Removed: `dist/json/` (the Figma artboard exports) and `dist/tokens.js`, generated from them, both deprecated since 1.x. `dist/figma/` (never packaged) is not built any more: the Figma variables come from the plugin of `@quantum-ds/figma`, which names the collections and modes, keeps light before dark and leaves raw tokens without scope, what Figma's own variable import cannot do. The package entry point is now `dist/tokens-es6.js` (with `dist/tokens-es6.d.ts`).
- Color modes are selected with `data-theme="light"`, `data-theme="dark"` or `data-theme="auto"` with `dist/css/`, or with the `-dark` files (`.dark` in `dist/tokens-dark.css`).
- The color tokens follow the Figma library's POC2 export (2026-11-05). Renamed: `brand.light.*` and `brand.dark.*` are `brand.palettes.core-colors.light.*` and `.dark.*`; `brand.identity-base.*` is `brand.identity.core-colors.*`, `brand.identity.neutral.*` and `brand.identity.tint-colors.*`; `branded-extended.*` is `brand.palettes.tint-colors.*`; `brand-identity.marine-blue` and `light-blue` are `brand-identity.logo.color.primary` and `secondary`; `dataviz.role.extended.sand.*` is `dataviz.role.extended.wood.*`. Removed: `extended.sand.*`, and the mapped roles of the extended hues amber, azure, orchid, sand, purple, yellow, green and beige (`global.*.extended.<hue>.*`). Added: `extended.wood.*` and its roles, hover and active steps for the accent and subtle borders of lavender, lime, coral and forest, `brand-identity.logo.black-and-white.accent`, `brand.identity.tint-colors.*`. Values: the neutral ash ramp is a pure grey, slate is retuned, forest, lavender and lime follow the brand tints, coral and error 500 are retuned, and several functional text and icon roles move to other steps in each mode (see the Color foundation 3.1.0 changelog).
- The data visualization tokens follow the Figma library's spelling: `subtile` is `subtle` in every `dataviz.role.*` path (`dataviz.role.brand.bg.subtile.*` is `dataviz.role.brand.bg.subtle.*`, `…on-subtile.*` is `…on-subtle.*`), and `dataviz.role.functionnal.*` is `dataviz.role.functional.*`. Values are unchanged.
- Every data visualization token aliases a color of the Figma library, so none is kept as a literal any more. Removed: `dataviz.role.extended.lavender.on-accent.*` and `dataviz.role.extended.lavender.on-subtle.*`. Values: the other `dataviz.role.extended.*`, `dataviz.role.functional.*` and `dataviz.structural.*` tokens that aliased colors the library no longer contains take the color of their new alias (see the Color foundation 5.0.0 changelog).
- The colored sunken fills and their roles follow the Figma library, which deletes them: removed `global.bg.sunken.*`, `global.text.on-sunken.*` and `global.icon.on-sunken.*` (brand, functional and extended families, both modes). The sunken surface level, `global.bg.level.sunken.*`, and its edge stay (see the Color foundation 6.0.0 changelog).
- The brand group names follow the Figma library, which drops `-colors` from them: `brand.palettes.core-colors.*` is `brand.palettes.core.*`, `brand.palettes.tint-colors.*` is `brand.palettes.tint.*`, `brand.identity.core-colors.*` is `brand.identity.core.*` and `brand.identity.tint-colors.*` is `brand.identity.tint.*`. No value changes (see the Color foundation 7.0.0 changelog).
- `global.border.accent.functional.warning.default` is functional warning 500 / 600 / 700 (default, hover, active; #BD8107 for the default) in light mode, where the Figma library maps warning 400 / 500 / 600 (#DFA700), and `global.border.accent.functional.error.default` is functional error 400 / 500 / 600 (#EE5248 for the default) in dark mode, where it maps error 600 / 700 / 800 (#C01619) (the role had no dark value), so the accent borders of the warning and error intents reach 3:1 on every surface level; dark warning keeps warning 400 as its default and is 400 / 500 / 600 as a dark value. The light warning border stays at 2.95:1 on the subtle warning fill (issue #119). See the Color foundation 7.1.0 changelog.
- In dark mode `global.border.base.neutral.5` is dark base 300 (#9C9C9C), where the Figma library maps dark base 400 (#767676), so the border of the text fields reaches 3:1 on every dark surface level (see the Color foundation 7.2.0 changelog). Light mode is unchanged.
- The stroke scale has three values named by thickness: `stroke-width.none`, `stroke-width.default` (1 px) and `stroke-width.thick` (2 px). `stroke-width.sm` (0.6 px) and `stroke-width.md` (1.2 px) are `stroke-width.default`, `stroke-width.lg` (2.4 px) is `stroke-width.thick`, and `focus.ring.width` is 2 px. The borders that were 0.6 px draw 2 device pixels instead of 1 on a 2x screen, and 3 on a 3x one (see the Shape foundation 0.3.0 changelog).

### Added

- `global.bg.code.surface`, the background of a block of code, from the Figma library: it aliases the translucent `global.bg.subtle.neutral.default` in both modes. `dist/shiki-theme.json` paints its editor background with it. In dark mode, `global.text.code.comment` moves from `dark-switch.base.300` to `dark-switch.base.200` so comments reach 4.5:1 on it over every surface level (see the Code foundation 0.3.0 changelog).

### Fixes

- The colors no longer carry float32 noise (`"alpha": 0.10000000149011612` is `0.1`): sRGB components have five decimals, the fewest that keep every hex, and alpha four. Every hex stays the same. The 70 % colors were `b2` (69.8 %) in `dist/css/`, against `B3` (70.2 %) in `dist/resources*.xml` and `0.7` everywhere else: they are `b3` in `dist/css/` too. The token build refuses a color with more decimals, or a hex its components do not give.
- `dist/penpot/tokens.json` writes a token's description under `$description`, the key Penpot's Tokens panel imports, instead of `description`, which it dropped.

## 1.10.0

### Added

- Added Dataviz tokens to the DTCG source:
  - `color.extended.tokens.json`, including Dataviz raw colors.
  - Dataviz semantic tokens for light and dark themes:
    - `dtcg/component/dataviz.tokens.json`
    - `dtcg/component/dataviz-dark.tokens.json`
  - Registered Dataviz tokens in the build configuration and Quantum resolver.

### Fixes

- Fixed token JSON generation for nested paths with repeated segment names.

### Deprecated

The following legacy outputs, deprecated since 1.8.0, are still available for backward compatibility and will be removed in a future major version:

- `dist/json/`, the original JSON tokens exported from Figma, previously used as the source of truth.
- `dist/tokens.js`, the JavaScript module still generated from `dist/json/`.

For new integrations, use the DTCG tokens in `dist/dtcg/` or the formats generated from them.
