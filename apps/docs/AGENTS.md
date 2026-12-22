# apps/docs/ — the docs site (Astro viewer)

Astro 7 static site, the private pnpm package `docs` (`pnpm --filter docs dev`; not published).
**A viewer, not a source**: it renders the specs, docs, tokens and web
implementation from the packages (`@quantum-ds/tokens`, and `packages/components/`: its specs and
its unpublished web implementation `src/`, imported by relative path since `@quantum-ds/components`
exports only the specs) and from its own `content/` and `screens/` directories, and must never hold
design decisions.
**Built with the design system**: its own chrome is a product of the design system, made of its
semantic tokens and its components (see below), so every new token or component can change how
the docs look. `pnpm dev` and `pnpm build` at the repository root build the tokens first, then
run this package.

```
astro.config.mjs               base/site from env (SITE_BASE, SITE_URL); outDir ./dist; vite fs.allow ['../..'] (the whole monorepo); compressHTML false; Markdown Shiki theme imported as @quantum-ds/tokens/shiki-theme.json; optimizeDeps.include = every client-side dependency: @component-anatomy/core + the Shiki modules of src/lib/highlight.ts (keep in sync, see below)
integrations/repo-sources.mjs  dev only: watches the specs (packages/components/specs), the content (content/), the tokens package (packages/tokens), the screens (screens/), AGENTS.md and agents/ (paths from scripts/lib/paths.mjs) on the current Vite watcher; on change bumps the memo generation (Symbol quantum.docs.generation), re-syncs content, reloads the browser (see below); integration name quantum:repo-sources
src/content.config.ts          collections: docs (./content/components/*.md), specs (../../packages/components/specs/components/*.spec.json), foundationDocs (./content/foundations/*.md), foundations (../../packages/components/specs/foundations/*.spec.json)
src/lib/repo.ts                repoRoot (the directory holding pnpm-workspace.yaml and packages/tokens/tokens.config.json) / repoPath / readRepoFile (build-time fs access, repository-relative paths from scripts/lib/paths.mjs); memo(): cache of repository data, dropped when the dev server sees a source change
src/lib/tokens.ts              loads tokens through scripts/lib/dtcg.mjs; TokenRow with resolved value (+ every other mode's when it differs) + CSS names; getModes (modes + web context attribute), modeTokens, platformTokens; hasOverlay, platformComponentTokens (a component's tokens resolved on a platform, with the base value each overlay change replaces), WCAG criteria, publishers)
src/lib/platforms.ts           reads packages/components/specs/platforms.json: names, inputs, onWeb/onPlatform/stateOn (a state's platforms and inputs)/scopeLabel helpers for scoped items
src/lib/guidelines.ts          the `### <Platform name>` sections of a component's rendered guidelines: guidelinesFor (the shared guidance + one platform's sections), platformSections (count per platform)
src/lib/themes.ts              the framework themes (packages/*-theme): package, framework (from the package description) and the Quantum components each mapping maps (import.meta.glob of their src/mapping.mjs)
src/lib/coverage.ts            coverageOf(spec, guidelines, inherited): per platform, guideline sections and accessibility statements of its own (plus the foundation guidelines it follows for that platform), examples, states, where the token values come from, how the docs draw it, the native control recorded; per framework theme, what it maps the component to
src/lib/web.ts                 import.meta.glob of ../../../../packages/components/src/components/*/*.template.mjs; defaultProps(spec)
src/lib/matrix.ts              states matrix (see "States matrix" below): matrixCoverage (one matrix per part taking states, state `parts`; the component as a whole otherwise: its axes, the properties changing the rendering; its rows, the stable rows plus the full cross product up to MATRIX_ROW_CAP, else crossed groups plus all pairs through scripts/lib/all-pairs.mjs; its right-to-left rows, the stable ones; the properties it does not vary, with the reason), cellProps (forces a state on a part, through the entry of a list property for a repeated part), cellKey and keyPairs (the `data-matrix-cell` key)
src/lib/backdrop.ts            the fill a rendering sits on (scripts/lib/backdrop.mjs): backdropData(spec) (every token and the CSS variable of the fill of those read on a fill the component does not draw; null for most components, memo), onBackdrop(spec, html, props, state) (the rendering in a `site-backdrop` span on that fill), used by ExampleExplorer, the states matrix page, Playground (in the browser too), the Modes page and the foundations' examples
src/lib/inspector.ts           token inspector data: every component token read through scripts/lib/token-map.mjs (part, options, state, kind), its alias chain (semantic, then raw), resolved values and the decisions naming it or a token it aliases
src/lib/format-html.ts         formatHtml(html): pretty-prints the one-line template output (one element per line, text-only elements on one line, attributes one per line past 72 columns); server and client
src/lib/highlight.ts           Shiki (sync core, JS regex engine, fixed grammars): highlight(code, lang) -> inner HTML of <code>; server and client
src/lib/tabs.ts                component pages: SHARED_TABS (specification, decisions: one page per component) and PLATFORM_TABS (by id: on the web Examples, Guidelines, Playground, Tokens, Code; elsewhere Guidelines, Tokens, Develop: one page per platform), platformTabs (a platform's tabs, the first with no slug: its first page), componentHref (a platform tab by id, so a link to a platform's Guidelines lands on its first page), matrixHref (the states matrix page); foundation tabs (FOUNDATION_TABS, the index being Overview: specimens, then examples)
src/lib/screens.ts             screens (screens/, i.e. apps/docs/screens): modules through import.meta.glob of ../../screens/*/*.screen.mjs, sections, sources and licence texts through fs (memo), originLinks (original and code at the recorded commit), componentsOf (through scripts/lib/screens.mjs)
src/lib/foundations.ts         foundation tokens (tokensOf), contrast in every platform x mode through scripts/lib/contrast.mjs (contrastOf), components following it (followersOf: the ones aliasing its tokens, or, for a scope read from the role profiles such as Forms' `input-components`, the components in scope with the rules each follows and the tokens each aliases when the foundation also owns tokens, the Forms family), specimens (specimenOf: each token's value, alias and inline style in every mode and on every platform overlay, through scripts/lib/specimens.mjs), icon names the component examples use (iconNamesOf)
src/layouts/Layout.astro       chrome (`wide`: no outline column, for a page that is one wide table), laid out like the docs of quantum.thalesdigital.io minus what that site brings itself (header, breadcrumb): a top strip across the whole width (experimental banner: Alert) + a static sidebar (Mode switch: sets the design system's data-theme on <html>, remembered in localStorage, applied before paint; the areas of the site; then the pages of the current area: components, foundations in their docs `order`, screen sections of screens/sections.json, token tiers) + main (the page) + outline ("On this page": the h2/h3 of main listed by a client script, current one marked aria-current="location"; its column stays reserved, empty, on pages with fewer than two headings so main never moves; hidden under 1200 px) + footer (licences, links); its head is SiteHead
src/layouts/SiteHead.astro     the <head> content of every page: imports src/styles/site.css AND the design system (@quantum-ds/tokens/css/index.css first, then packages/components/src/index.css, relative import), title, description, and the remembered mode restored before paint (`followMode`, on by default)
src/layouts/Bare.astro         a page alone: SiteHead (no mode restored, `noindex`) and the page, no banner, sidebar, outline or footer; <html> in the default mode
src/pages/index.astro          summary strip + component list, each with its blueprint as thumbnail (filter appears past 6 components)
src/pages/components/[id]/[...tab].astro  agnostic first: a compact split head (name, status, version, summary, description in an "About this component" disclosure, blueprint alongside on every page, direct web playground link), then a Reference bar linking the shared Specification (incl. cited accessibility contract, then "From the <Foundation> foundation": the guidelines of the tiers it follows, derived by `lib/foundations.ts` `inheritedOf`) and Decisions pages, the Coverage disclosure and web states matrix; the anatomy is on the Specification page. Labelled platform navigation (Web: /components/<id>, the others: /components/<id>/<platform>), then the tabs of the current one (web links without an active tab on shared pages), each its own static page with only that platform's content (see "Platform pages")
src/pages/components/[id]/matrix.astro  the states matrix of a component with a web template, a Bare page (see "States matrix"); linked from its web pages ("States matrix", next to the Coverage button)
src/pages/coverage.astro       every component x every platform: guideline sections and accessibility statements of its own, then the framework themes mapping it (lib/coverage.ts); a `wide` page
src/pages/tokens/[...tier].astro  one static page per tier (/tokens = first tier), tokens grouped by first path segment, filtered by TokenFilter
src/pages/platforms.astro      platform vocabulary + per-platform token overrides (platformTokens in lib/tokens.ts)
src/pages/modes.astro          mode vocabulary, web usage, every component's web examples once per mode context, per-mode token overrides (modeTokens)
src/pages/foundations/index.astro  foundation list in docs `order` (tokens, specimens, rules, lowest required contrast, followers)
src/pages/foundations/[id]/[...tab].astro  one static page per tab, like components: overview (index: specimens, then examples: code samples of `source` examples in an ExampleExplorer following the page mode with a Mode context select, then component renderings once per mode), guidelines, spec (rules with per-mode values, computed contrast, cited accessibility, changelog), decisions, tokens (owned tokens + components following it: for a scope foundation, its role and tiers, and the component tokens aliasing the foundation's tokens when it owns some)
src/pages/screens/index.astro  screens overview: per section, a card per screen with a scaled-down, inert preview (iframe of its frame page)
src/pages/screens/sources.astro  every source: links, commit, licence, shared changes, the full licence text (anchor = source id)
src/pages/screens/[source]/[block]/index.astro  one screen: attribution (ScreenAttribution), preview iframe with Frame width, Mode context and Direction context selects (the direction is the `dir` of the frame's root, preset by `?dir=rtl` and carried by the link) and a link to open it alone, components it renders, gaps (issue links when the gap names issues), changes, formatted HTML
src/pages/screens/[source]/[block]/frame.astro  the screen alone in a bare page: only @quantum-ds/tokens/css/index.css, packages/components/src/index.css (relative import) and ../../../../../screens/screens.css, mode from ?mode= or the remembered docs mode (follows the Mode switch through the storage event), right to left with ?dir=rtl
src/pages/about.astro          renders the root AGENTS.md, then each guide of agents/ (links to a guide jump to its section)
src/components/*.astro         CoverageTable (a component's coverage per platform, in its Coverage disclosure), CoverageShared (the dash of a coverage cell with nothing of its own), ScreenAttribution (source, original, code at the commit, licence and copyright of a screen), DecisionLog and A11yStatements (shared by component and foundation pages; on a foundation's own page, a guideline naming a tier shows it as a chip, with a line saying those are listed again on the pages of the components following that tier), Specimen (one foundation specimen drawn by its display; Play button for motion, see below), Anatomy (live rendering linked to the parts table by @component-anatomy/core, on the Specification page), Blueprint (a component's blueprint, `content/components/<id>.blueprint.json`, drawn as SVG by `scripts/lib/blueprint.mjs` on blueprint paper: `thumb` in lists at 10 px a cell, a sheet at 20 px a cell with centre marks and a title block in the head of every page of a platform; sets the mode context attribute to the default mode so the paper stays the brand blue in every mode), ExampleExplorer (examples tab: tabs + stage + props + playground link; with `samples`, a foundation's code examples: tabs + highlighted block + source, and the playground's Mode context select, shared by every block of the explorer), Playground (client script, presets props from the query string; a mode context select sets data-theme on the stage; vision and text size simulations and a Direction context select of the stage (see Rules); dispatches `playground:render` { props, state } after each render; the formatted HTML spans the bottom of the playground, scrolls inside 400px and has a Copy button), TokenInspector (playground panel, see below), TokenTable, TokenFilter (client script filtering the TokenTables of its section; ?q= keeps the query), Status (text badge, including in the sidebar)
public/samples/picture.svg     a neutral stand-in picture (greys, no third-party image) the states matrix draws in a part whose role is `media` (Avatar's image)
src/styles/site.css            chrome only; every class is site-*; reads semantic tokens only (no literal color or font value), spacing from --space-* where the chrome is laid out; --site-* = layout constants (--site-top: the offset of sticky elements, 0 until a host header sits above the pages; sidebar and outline widths, content width), except the blueprint's `--site-bp-*` (its paper, ink and line tints: aliases and `color-mix()` of semantic tokens); `site-bp__*` = the classes coloring the blueprint's SVG (see Rules)
```

## Built with the design system

The docs consume the design system exactly like a product would. `pnpm validate` enforces both
rules (`scripts/lib/site-check.mjs`):

1. **Tokens.** Colors, typography, radii, border widths, the focus ring and motion in
   `src/styles/*.css` (and any `<style>` in a `.astro` file) read **semantic** tokens:
   `var(--color-*)`, `var(--text-<style>-<property>)`, `var(--radius-*)`,
   `var(--border-width-*)`, `var(--focus-ring-*)`, `var(--motion-*)`. No literal color (hex,
   `rgb()`, `light-dark()`, named), no literal font family, size, weight, line height or letter
   spacing, no literal border width, radius or outline width, no raw token, no component token.
   `--site-*` variables hold layout constants only (the blueprint's `--site-bp-*` tints of semantic colors aside). Layout lengths (padding, gap, widths) stay
   literal until the semantic tier has layout tokens. When the docs need a meaning the semantic
   tier lacks, read the Figma library's scales or ask for a decision (`packages/tokens/AGENTS.md`), never a site literal.
2. **Components.** A native control that a component covers (same element as the one carrying
   the component's role: `implementations.web.element`, or the `rolePart`'s element inside a
   wrapper root, such as a text field's `<input>`; same ARIA role, implicit or explicit) is that
   component, rendered by its template (`set:html={template.render(props)}`) or carrying its root
   class (or the role part's class). A site look-alike fails. So
   **a new component can require a site change**: when it lands, `pnpm validate` lists every
   control of the chrome it now covers, and `pnpm impact` adds `apps/docs/src/` to the checklist.
   Switch those controls to the component in the same piece of work and update the table below.
   A control only becomes a component when the semantics match: a link that navigates stays a
   link even if it looks like a button.

| Chrome element | Design system | Today |
| --- | --- | --- |
| Colors, text, radii, borders, focus ring, motion | Semantic tokens | Everywhere in `site.css`; the global focus ring follows the Focus ring foundation (`focus.ring.width`, `focus.ring.offset`, `color.focus.ring`) |
| Action buttons | Button, Icon button | Button: the Coverage disclosure of the component pages (`aria-expanded`), the playground's "Inspect tokens" toggle, its Copy button (rendered by the template, `content_copy` icon) and the inspector's kind filters (`aria-pressed`, accent when pressed, subtle otherwise). Use them for any new action (copy, reset, menu) |
| Menus of actions | Dropdown | None in the chrome yet: use it for any button opening a list of actions |
| Example list (`role="tab"`) | No Tabs component yet | `site-explorer__tab` |
| Disclosures of the chrome (`<details>`: token inspector details, superseded decisions, raw source files) | Accordion exists, but a single disclosure is not an accordion, and `summary` has no role the check can match: left native | `site-source`, `site-inspector__more` |
| Navigation landmarks (`<nav>`: tabs, platforms, shared pages, tables of contents, the outline, the footer links) | Breadcrumb and Pagination are navigation landmarks, but a landmark component does not cover every `nav` (`COVERING_ROLES` in `scripts/lib/site-check.mjs`) | `site-tabs`, `site-platforms`, `site-component-bar__shared`, `site-toc`, `site-outline`, `site-footer__nav` |
| Mode switch (top of the sidebar), mode context selects (explorer, playground), direction context selects (playground, screen preview), playground enum, icon, forced-state, vision and text size selects | Select | Rendered by the Select template (`size: "small"`, its own label; `attrs` carries `name`, `data-mode-switch`, `data-mode-context`) |
| Playground boolean props | Checkbox | Rendered by the Checkbox template (`attrs.name` = the prop) |
| Playground string props | Text field | Rendered by the Text field template |
| Playground list props (JSON) | Textarea | Rendered by the Textarea template (`attrs['data-json']`; the hint is its description; invalid JSON sets `aria-invalid` on the control, which the component's CSS shows) |
| Playground number props | Number field | Rendered by the Number field template (`attrs.name` = the prop) |
| Token filter, component filter (`type="search"`) | Search field | Rendered by the Search field template (`size: "small"`, its own label; `attrs` carries `data-filter`, `autocomplete`); the scripts find the input inside the bar |
| Experimental banner (a strip across the whole width on top of every page, above the sidebar and the content) | Alert | Rendered by the Alert template in `Layout.astro` (`intent: "warning"`), in `site-banner`. It is in the page at load, so it is not announced as a live region (see the Alert docs); it stays until Quantum NextGen is no longer experimental |
| Status and tier badges | Semantic intents, no Badge in the chrome yet (the Badge component exists; the chrome's `site-status` and `site-tier` are spans with no role, so the rule does not force the switch) | `site-status`, `site-tier` |
| Links ("Open in playground", "States matrix" next to the Coverage button, navigation, footer) | No Link yet | Native `<a>`, semantic tokens |
| Code highlighting | Code foundation (`global.text.code.*`) | Shiki with the generated theme `@quantum-ds/tokens/shiki-theme.json`, in `src/lib/highlight.ts` and the Markdown docs |

## Rules

- The chrome mirrors the docs of the public Quantum site (https://quantum.thalesdigital.io/docs/)
  without what that site brings itself when it embeds these pages (its header, search, breadcrumb):
  a static 260 px sidebar whose first list is the areas of the site and whose second is the pages
  of the current area, a centred content column and a sticky "On this page" outline on the right.
  The look comes from the design system (semantic tokens, components), never from the public
  site's own stylesheet: the goal is for that site to take these pages as they are (`README.md`).
- Color modes: the chrome follows the design system's mode without knowing the mode ids. The
  Mode switch sets `data-theme` on `<html>`, the semantic tokens take that mode's values, and
  the chrome reads them. Stages read `--color-surface-level-0` directly (a `--site-*` variable
  holding it would resolve on the root, not in a nested mode context); the anatomy's `--ca-*`
  variables are declared on `:root, [data-theme]` for the same reason. Code blocks use the
  design system's single Shiki theme (`@quantum-ds/tokens/shiki-theme.json`), whose colors are CSS variables:
  they follow the `data-theme` of their context, in `src/lib/highlight.ts` and `astro.config.mjs`
  alike. `pre` sets `color: var(--global-text-on-base-neutral-primary)` so plain code follows a nested
  context too.

- Screens render in an iframe of their bare frame page, unlike components: a screen is a whole
  page (its own `main`, `nav`, `header` landmarks, `h1` and ids) that must not nest in the docs
  page, and the docs chrome must not reach it. Its layout reads container queries, so the Frame
  width select resizes the iframe to review it at other widths. Every screen page shows where it
  comes from and its licence (ScreenAttribution); the full licence text is on Screens → Sources
  and licences. In dev, a new `*.screen.mjs` file appears after the next edit of a site file
  (Astro caches `getStaticPaths`); touching `src/lib/screens.ts` is enough.
- Keep the `site-` / `--site-` prefixes so nothing collides with `ds-*` / `--<component>-*`.
  The components render in the same document as the chrome on purpose (no iframes): if the
  chrome leaks into a component, fix the chrome selector, never the component.
- Everything rendered comes from the collections, the tokens library or the templates. Adding
  a component needs no change here to *render* it; the chrome may still need to *use* it
  ("Built with the design system" above).
- Astro 7: close every tag, `compressHTML` is off, the native Markdown processor renders docs
  (no remark plugins). Client scripts are bundled; the playground loads templates via
  `import.meta.glob` on the client too.
- Every code block goes through `src/lib/highlight.ts` (Shiki, the design system's theme
  `@quantum-ds/tokens/shiki-theme.json`, the notation transformers of `@shikijs/transformers`); Markdown docs
  use the same theme and transformers through `markdown.shikiConfig`. Grammars: CSS, diff, HTML,
  JavaScript, JSON, Markdown, shell, YAML. Marked lines are drawn by
  `packages/components/src/foundations/code.css` (imported by `packages/components/src/index.css`).
  Never a third-party theme: syntax colors are a design decision (Code foundation).
  Add a grammar there when a new file type is displayed. The highlighter chunk is large (the
  HTML grammar embeds CSS and JS): import it dynamically in client scripts, as the playground does.
- The anatomy rendering finds parts through `implementations.web.partSelectors`, tags them with
  `data-part` (what @component-anatomy/core reads) and shows the web example exposing the most
  parts. It is `aria-hidden` and out of the tab order; keyboard users reach parts through the
  table rows. Overlay colours come from the `--ca-*` variables mapped to semantic tokens in site.css.
- Platform scopes are labels only: the site shows `inputs`/`platforms` from the spec, keeps
  each platform's states (`platforms`, and `inputs` against the platform's inputs) on that
  platform's pages (the web's states matrix, the others' Develop), draws the examples on the web
  only and lists those that exclude it with their props (the reference rendering cannot draw
  them), groups accessibility guidelines by platform, and never decides itself what applies
  where.
- Platform pages. A reader of one platform finds only that platform's content; the
  specification and the decisions are shared pages, and the Coverage disclosure of the head (and
  the Coverage page) show everything that is covered, for every platform. The Guidelines tab
  shows the shared guidance and the `### <Platform>` sections of its platform only
  (`lib/guidelines.ts`). Only the web is drawn: its Examples, Playground and states matrix are
  the reference rendering in color, the only rendering these docs have, and Code shows which
  framework theme maps the component, then the reference CSS and template, never presented as
  something to install (Quantum ships tokens, specs and framework themes; themes are linked,
  never drawn). The other platforms have no implementation to draw and none is approximated: their
  pages are Guidelines (the first page, saying so), Tokens (the values on that platform and the
  base value an overlay replaces, without CSS names) and Develop (where its resolved token trees
  are, the native control recorded in `implementations.<platform>` or that none is, and the
  parts, properties, states and keyboard entries to map). The platform is
  followed from one component to the next: the layout remembers the platform of the last
  component page visited (`site-platform` in `localStorage`, the web by default) and points the
  links to a component's web page (its first page, or a tab every platform has, wherever it
  sits there: a web Guidelines link leads to another platform's first page) at that platform; links that name their platform carry `data-platform` and are left as they are.
- A component page's head puts the introduction beside a compact blueprint on wide screens,
  stacked below it when the header has at most 44rem of available width (a container query).
  The drawing fits within its stage without clipping. The summary reserves three lines,
  two when the header has at least 56rem available, four at 24rem or less, so its following
  controls stay aligned between components. Text can grow beyond that space rather than
  being clipped. The full description is
  in an "About this component" disclosure on every page, including Specification and Decisions.
  Status and version sit below the title, every page has explicitly labelled web reference links, and separate
  Reference and Platform labels distinguish shared documentation from platform-specific pages.
  Every page keeps the blueprint and web playground and states matrix links in place.
  Shared pages also keep the web tab row in
  place, without marking a platform tab current, so switching from a web page changes only
  the content below the header. Explicit platform links do not follow the remembered platform.
  Examples lead with the explorer; the reference-rendering and framework-theme note follows it.
- The example explorer labels its list with a count. Component lists scroll within 22rem
  vertically on desktop and horizontally below 760 px, keeping the live rendering near the
  selected example's name, description and playground link. Props are in a native Properties
  disclosure under the stage; the foundation code samples keep their source and mode controls.
  The stage keeps its own content-based height (at least 20rem on desktop, 220px on mobile),
  without flexing into the list's available height. Opening Properties extends the panel
  below the stage instead of resizing it or moving the component.
- Blueprints. The head of every component page (including the shared Specification and Decisions)
  and the component list draw the component's blueprint, never a rendering: a sketch that tells
  which component it is, drawn like a circuit board on blueprint paper (the component's surfaces
  the brand accent of the default mode, drawn in white and edged in a darker blue, never a white
  line against the paper; the paper a light mix of it with the surface, what no surface holds
  drawn on it in blue and neutral ink, as its grid; the title block in the paper's tints, so the
  component stands out; text as traces from pads, hatching for filled surfaces; flat, no shadow).
  Each component places generic pieces (boxes, text, glyphs, checks, radios, switches, tracks, a
  ring, a rule, media, vias) on a grid of cells in `content/components/<id>.blueprint.json`
  (`content/AGENTS.md` "Blueprint"); `scripts/lib/blueprint.mjs` draws it as one SVG in screen
  pixels, its grid from the drawing's corner and its outlines one-pixel hairlines on the pixel
  grid, so every outline lies crisp on a grid line at any page width; centre marks outside it on a
  sheet. site.css only colors it (`site-bp__*`). The pieces know shapes, never a component; a new
  piece goes in `PIECES` with a test, reads no component token and draws no realistic size. The
  anatomy (its parts on the live rendering) is on the Specification page only.
- States matrix (`pages/components/[id]/matrix.astro`, `lib/matrix.ts`): a page of its own at
  `/components/<id>/matrix` (Bare layout, no chrome), linked from the component's web pages, for
  every component with a web template. Every web state (columns) against enough configurations
  (rows) that a visual regression test on the page catches any change of the rendering:
  - one matrix per part taking states when states name `parts` (Dropdown: `trigger`, `item`),
    the component as a whole otherwise;
  - its axes, in spec order: every enum property affecting a part; every boolean; every optional
    string, icon or number filling a part with no default (not one the web maps to an `aria-*`
    attribute), drawn left out (`-`) and set (`set`: for a part whose role is `media` the site's
    own picture `public/samples/picture.svg`, else the first value the web examples give it, else
    a value derived from the spec: the template's first icon, the property's name, the middle of
    the component's `min`/`max`); every number with a default that has another value (the first
    other value of the examples and, for one filling a part, the component's `min` and `max`),
    keyed by its values; then the instance properties of the part when a list property repeats it
    (`<part>.<property>`). A component property goes to the matrices of the parts it affects or
    fills, their ancestors and descendants included; one naming no such part goes to the first.
    What no matrix varies is listed under the page's intro with the reason ("Not varied":
    required, a list, an ARIA name, a constraint filling no part, a default with no other value,
    an instance of a part taking no state);
  - its rows: the stable rows (the row at rest, then each other value of each axis alone, the
    others at their default), plus the full cross product while it stays within `MATRIX_ROW_CAP`
    (400) rows; above, the enum properties whose options appear together in one component token
    path (`button.container.background.<emphasis>.<intent>.<state>`) stay crossed in full, as one
    factor, and every other pair of values appears in at least one row (all pairs,
    `scripts/lib/all-pairs.mjs`, deterministic). Every value of every axis appears;
  - one block per mode of `tokens.config.json` (the mode attribute on the block, which draws its
    own surface), then one block right to left (`dir="rtl"`, default mode) with the stable rows,
    then in each block the web examples as they are (lists with several entries);
  - the machine contract the visual regression script reads: `<main data-matrix-page="<id>">`;
    each rendering (with its fill) in exactly one `data-matrix-cell="<key>"` element, padded so
    focus rings and shadows stay inside; the key `mode=<mode>|dir=<ltr|rtl>|part=<part or ->`,
    then `<axis>=<value>` for the axes away from their default only, in axis order (booleans
    `true`/`false`, content `-`/`set`, a number its value), then `state=<state>` (an example:
    `…|part=-|example=<example id>|state=default`), values from the spec only, unique in the page;
    nothing animates or transitions on the page. Leaving the defaults out keeps every key when a
    property is added, and the stable rows keep theirs when a matrix switches between the full
    cross product and all pairs; the other all-pairs rows may change with the spec, and changing a
    default renames the cells that name it. Cells sit at the start and the top of their table
    cell, so a rendering that changes size moves the others only by whole rows and columns.
    Nothing clips a cell: it holds its whole rendering (text wraps at 24rem, what cannot wrap,
    such as a wide table, widens the cell past it) and the page scrolls instead of a wrapper, so a
    component wider than the window is still screenshot whole.
- Token inspector (playground only for now): "Inspect tokens" is a disclosure (`aria-expanded`,
  `aria-controls`) opening a panel next to the stage (under it below 1280 px). The playground's
  first row is at least 720 px tall; its side panels (props, inspector) take the height of the row
  without setting it (`contain: size`) and scroll inside it, so the stage decides the height. The
  code of the rendering is the last row, across every column, at most 400px tall with its own
  scroll; Copy writes it with the Clipboard API, falls back to the copy command, and failing both
  selects it, saying so in a `role="status"` next to the button. Below 900 px the single column is
  `minmax(0, 1fr)` so long code lines scroll inside the code block instead of widening the page.
  Under the stage the inspector scrolls inside 32rem; below 900 px the props keep their natural
  height. The panel renders
  every component token at build time and hides those the rule of `packages/tokens/AGENTS.md` "Which
  token applies" does not select for the current props and forced state; the client imports
  `activeTokens` from `scripts/lib/token-map.mjs`, the same code `pnpm validate` uses. Tokens
  are grouped by part and filtered by kind (`?kinds=color,border`; `?inspect=1` opens it). A row
  shows the property, the options and state of its path and the semantic alias; the raw chain,
  the values per mode, the CSS variable, the link to the Tokens tab and the decisions sit in a
  "Details" disclosure. Part groups are `data-anatomy-item`s of @component-anatomy/core on the
  stage: hovering or focusing inside a group outlines the part, hovering the stage marks the
  group. "from default" marks a slot without a token for the current state. The rule reads the
  forced state and the enum and boolean properties, not the entries of a list: a state an entry
  sets (`checked` through a group's `options`, `expanded` through an Accordion's `items`) shows
  only when forced, and a note under the header says so for every such state of the spec.
- Foundation specimens (`Specimen.astro`) draw token values as data: the value is set inline
  (`--_value`, `--swatch`, font declarations), never in `site.css`, and the chrome around it
  reads semantic tokens. One branch per display of `scripts/lib/specimens.mjs`; a new display
  needs its branch here, its `$type`s there and the schema enum (the validator compares them).
  Values that differ per mode are shown side by side (`color`) or listed; values an overlay
  changes are labelled with the platform (bars per platform for `length`). Motion specimens
  play on request with the design system's Button (`play_arrow`), at the token's duration and
  easing (easings over one second); under `prefers-reduced-motion: reduce` the dots jump and a
  note says why. Icons are drawn with the `--font-icon-*` variables (`site-icon`).
- Fills behind a component. A component placed on a fill it does not draw (the Icon with
  `surface: accent`) reads that fill's roles, and drawn on the stage's level 0 it would show a
  glyph meant for a fill on the page. Wherever the site renders a component (examples, states
  matrix cells, the playground after each render, the Modes page, the foundations' examples),
  the rendering whose active tokens read a role on a fill (`global.icon.on-accent.brand.default`)
  sits in a `site-backdrop` span on that fill at rest (`global.bg.accent.brand.default`, set
  inline like a specimen's value): `scripts/lib/backdrop.mjs` pairs them, the site knows no
  component. A component that draws the fill itself (a Button's accent background) gets none.
  The playground's code shows the component alone.
- Forced states use the template's `state` prop, which the CSS matches through
  `[data-state="…"]`. The disabled column also sets the real `disabled` prop. A repeated part
  (an item of a `list` property) is rendered as a single entry carrying the forced `state`, and
  the `visibleIn` state of the part or its ancestors (`expanded`) is forced on the component so
  the part shows.
- The anatomy renders every candidate in the `visibleIn` states first (the opened dropdown),
  so a part hidden at rest still shows and can be outlined.
- Playground simulations sit in the toolbar above the stage (they are not props) and apply to the stage only, never to the chrome (the controls stay usable)
  and never to the code shown. **Vision**: SVG filters copied as they are from Chromium's own
  "Emulate vision deficiencies" (`vision_deficiency.cc`: blurred vision, reduced contrast, and
  the Machado et al. 2009 color matrices for protanopia, deuteranopia, tritanopia,
  achromatopsia), with the default linearRGB `color-interpolation-filters` the matrices are
  derived for; an open popover is filtered on its own, the top layer escaping the stage's
  filter. A simulation shows what a reader may lose; it proves nothing passes. **Text size**
  (150%, 200%): after each render, every element of the stage gets its computed font size times
  the factor, like a browser's text-only zoom (one of the mechanisms the Understanding of
  WCAG 1.4.4 Resize Text names): px lengths stay, so clipped, truncated or overlapping text
  shows (failure F69). Icons keep their size: glyphs of the icon font (`--font-icon-family`)
  are sized by dimension tokens, not text sizes.
- Reading direction: the site is in English and stays left to right; only a preview takes a
  direction of its own. The playground (in its toolbar, next to the simulations) and the screen
  preview (next to its Mode context) have a Direction context select that sets `dir` on the stage
  or on the frame's root, so directional parts mirror and directional glyphs flip (Iconography
  rule `direction`); `?dir=rtl` presets it, and the link to a screen alone carries it. The labels
  are not translated, and the code shown has no `dir`. The Examples tab and the Modes page stay left to
  right: a direction is checked one preview at a time. The states matrix has a right-to-left
  block of its own.
- The playground edits a `list` property as JSON in a textarea (invalid JSON keeps the last
  valid value and sets `aria-invalid`); examples pass list values to it as JSON in the query.
- For a build under a subpath, set `SITE_BASE=/<path>` at build time; links use
  `import.meta.env.BASE_URL`. The site is never deployed from this repository (`agents/git.md`
  "No deployment").

## Dev server: pre-bundled client dependencies

Vite discovers the dependencies of client scripts only when a page first requests them. It then
re-optimizes and leaves open pages requesting stale hashes (`504 Outdated Optimize Dep`): their
script never runs (the anatomy stops reacting to hover, the playground stops updating).
`astro.config.mjs` lists every client-side dependency in `vite.optimizeDeps.include` so they are
bundled at startup: `@component-anatomy/core` (Anatomy) and the Shiki modules of
`src/lib/highlight.ts` (transformers included) (imported dynamically by the playground). When a client script imports a
new package, or `highlight.ts` a new grammar or theme, add it there too.

## Dev server: reloading the sibling sources

The site reads its data outside Vite's module graph: the collections
(`../../packages/components/specs`, `./content`), and through `fs` the tokens, the accessibility
and platform registries, `AGENTS.md` and `agents/`. Two things kept `pnpm dev` from showing
edits to them:

- Astro's content layer keeps the watcher it was created with. An edit to `astro.config.mjs`
  restarts the Vite server in place with a new watcher, and the collections stopped reloading
  until `pnpm dev` was restarted.
- `src/lib` cached the tokens and the registries in module variables for the lifetime of the
  server.

`integrations/repo-sources.mjs` fixes both. `astro:server:setup` runs again on every restart,
so it watches the sources on the current watcher, and on any change bumps a generation that
`memo()` in `src/lib/repo.ts` compares against, re-syncs the content layer and reloads the
browser. Cache any value derived from repository files through `memo()`, never in a module
variable. When the site starts reading a new directory outside `apps/docs/` (not through an import),
add it to `SOURCES` in the integration (as a `PATHS` entry of `scripts/lib/paths.mjs`).
