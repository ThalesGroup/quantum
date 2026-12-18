---
name: component-refinement
description: Refine an existing component end to end - challenge its component tokens against the semantic tier, its accessibility contract and its platform agnosticity, compare it with its Figma export (raw_content/components/<id>-variants-raw.json) when there is one, and decide every finding with the team one step at a time in a draft pull request, down to the Figma blueprint and the framework themes, closing with the Figma and Penpot drawings generated from the repository (nothing is reported back to Figma). Use when the user asks to refine, review, rework, challenge or improve a component, to align or compare it with Figma, adds a component export, or continues such a pull request ("continue step N").
---

# Refine a component

A refinement goes through **everything** a component is made of and asks, for each part, whether
the current answer is still the right one: the tokens, the spec and its accessibility contract,
how it holds on every platform, the web implementation, the docs, the Figma blueprint, the
framework themes and the screens. When the component has a Figma export, every difference with
it is part of the run. The repository is the source of truth: nothing is reported back to the
Figma prototype or the Figma library; the run ends by generating the Figma and Penpot drawings
from the repository. It runs as a
step-by-step pull request (skill `stepwise-pr`), one question per step, each shown on a review
sheet (skill `review-sheet`). Reference runs: an earlier step-by-step pull request (Button and
Icon button against their Figma export) and ThalesGroup/quantum#62 (Icon, without an export).

Repository rules apply in full: `agents/workflow.md` (decision loop, definition of done),
`agents/impact.md`, `agents/accessibility.md`, `agents/conventions.md`, `agents/git.md`,
`agents/token-sources.md` ("Component exports"), and the directory `AGENTS.md` of every
directory touched.

## Ground rules (write them in the pull request's "Why")

- **Agnostic first.** Every finding is asked for every platform (`web`, `ios`, `android`,
  `desktop`): a statement holds everywhere unless a platform's own trusted source says it
  differs (`agents/conventions.md` "Platforms and inputs"). The web CSS is a reference rendering,
  not the deliverable: a question is never "how does the CSS do it" but "what is the decision",
  then how each platform carries it.
- **Variants** (axes, option names, defaults): the repository is the reference. **Rendering**:
  the export, when there is one, is the candidate; the team decides each difference.
- **Tokens.** Every component token aliases the semantic token whose *meaning* fits the part,
  not just its value. Change only the component's tokens (add, repoint, delete). Never raw or
  semantic tokens. An addition (`packages/tokens/src/additions/`) is asked for explicitly and
  confirmed before it is written, even when an option mentions it; prefer options that need
  none. What the semantic tier lacks becomes an issue (skill `backlog`), unless the team
  asks for it in this run.
- **Raw values** of an export map to the semantic token that carries them. Values a couple of
  RGB units apart (about 3 or less per channel) are export noise and count as matching; say so
  in "What already matches".
- **Mirrors**: a component that renders the same as this one (`scripts/lib/mirrors.mjs`: the
  Icon button mirrors the Button) changes in the same step, or `pnpm validate` fails. The
  mirror check covers rendering only: a contract decision (keyboard, target size, text size,
  default) is asked for the mirrored component too, so plan its `b` step with the step itself.
- **Accessibility wins** over the existing values and over the export: WCAG 2.2 AA in every mode,
  on every surface level the component can sit on, on every platform. A failure (target size
  2.5.8, contrast 1.4.3 / 1.4.11, focus 2.4.7…) is shown with its criterion and the source you
  opened, and a compliant option is recommended.
- **One question at a time**, with its context, a review sheet when rendering is involved, and a
  recommendation. Only real options (`review-sheet`, "How many options"): a step with one
  defensible answer is asked Yes / No, a throwaway option is set aside in one line, never
  analysed. Nothing is applied before the answer. A step with several independent parts
  becomes points (`1`, `2`, `2b`…), each asked, applied and committed alone.
- **Native first on the web.** Prefer a script-free HTML and CSS answer when it gives the same
  result (`:placeholder-shown`, a grid, an attribute), and show the no-script option on the sheet
  whenever one exists.
- **Form-wide questions** (validation states, required marks, the message) are decided once for
  every component of the kind in the foundation's own pull request; the refinement stacks on it
  and applies each decision as a mechanical step, without a question.
- **One component per run.** Close siblings (the Text field's derivatives) are still refined
  one at a time: each can raise its own accessibility questions, and the later runs inherit the
  earlier decisions anyway. Mirrors stay the exception (above).

## 1. Set up (first session)

1. **Input.** Look for the export in `raw_content/components/<id>-variants-raw.json` (main
   checkout, worktrees). When it is missing, ask for it once (one question: add it, or go on
   without it). Without it, the references are the foundations the component follows, the
   semantic tier and the platforms' guidelines; the export can still come later as its own step.
   Git ignores `raw_content/`, so copy the export into the new worktree. It is read-only, local
   and never committed; the pull request cites it as "the Figma prototype", never
   by path (`agents/token-sources.md`).
2. **Branch.** Worktree and branch `feat/<id>-improvements` from the branch the component lives
   on (`origin/nextgen` for Quantum NextGen, `origin/main` otherwise), `pnpm install`,
   `pnpm tokens:build`. The pull request targets that same branch.
3. **Audit** (the checklist below), with measurements and scripts, never by eye. Record what
   already holds.
4. **Plan.** One step per finding, in an order where later answers do not undo earlier ones:
   dimensions and scale (height, padding, gap, icon size, typography), then colors and contrast
   (borders across states, fills, labels, ghost and disabled), then the focus ring, then the
   accessibility contract, then platform behaviours, then variants the repository models
   differently, then defaults, then the spec and docs fixes, then the Figma blueprint, then the
   framework themes, and last the closing step. A step lists only its real options; when one
   answer is the only defensible one, write it as a proposal ("Proposal: …; set aside: …"), asked
   Yes / No, rather than inventing alternatives. A step already answered by an earlier decision
   (a foundation rule, the same part of a component of the same family: the Forms rules for
   every form control) is marked "applied, no question" with the decision it follows
   (`stepwise-pr` §3, "Mechanical steps"); only what departs from it is asked. Write "What
   already matches". Push, open the
   draft pull request with the plan as its description (`stepwise-pr` §2), with the labels that
   fit and `nextgen` when it applies; with an export, keep a **Departures from Figma so far**
   section.
5. Stop and let the team read the plan; then ask the first step's question, and follow
   `stepwise-pr` §3 for every step.

## 2. The audit checklist

For each item: today's value and the token that carries it, what the foundations and the
semantic tier offer, the export's value when there is one, and whether it holds on every
platform and in every mode.

- **Properties and options.** Is every option used, is one missing that the semantic tier
  already offers (an intent, a size step), do the names match the sibling components (Badge,
  Button)? Is the default right? Variants the repository models differently (the export's
  `icon=only` became the Icon button component).
- **Dimensions** per size: height, padding (with and without icon), gap, radius, border width,
  icon size, typography of the label (size, line height, letter spacing, weight).
- **Component tokens.** For every token: the semantic token it aliases, whether that token's
  role fits the part (an `icon` role for a glyph, `on-base` for a glyph on a level), tokens that
  nothing reads, values hard-coded in the CSS that should be tokens, tokens the CSS reads that
  are not in the spec. A token that borrows another group for its value (a size or a height on
  `space`, a background on an `icon` role, a border color on a `bg` role) is a finding: when no
  semantic role fits, the team decides between a new semantic token, a close group, or a literal
  component token citing the decision (`agents/conventions.md`); never decide it alone. Resolved values and aliases:
  `packages/tokens/dist/platforms/ios/light.tokens.json` (each alias in the token's
  `$extensions` entry, keyed by `EXT` in `scripts/lib/dtcg.mjs`).
- **Colors and contrast** of every fill, stroke and label in every state, on every surface level
  (0 to 3 and sunken), in every mode and platform:
  [reference/contrast-levels.mjs](reference/contrast-levels.mjs)
  (`node .claude/skills/component-refinement/reference/contrast-levels.mjs . '^<id>\.' 3`). The
  same script lists candidate semantic tokens (`'^global\..*warning'`) for an option. Against an
  export: [reference/button-figmadiff.py](reference/button-figmadiff.py) compares every color of
  the `medium` variants with the resolved light tokens and prints the differences above the noise
  threshold; adapt its part and property names to the component. The script measures each color
  against the surface levels, not against the component's own fill (a glyph on an accent fill
  reads 1.00 there): the glyph-on-fill pairs are the ones `pnpm validate` checks and warns about.
- **Focus ring** (width, color, offset) against the Focus foundation.
- **Accessibility contract** (`packages/components/specs/a11y/roles.json` profile, the spec's
  `accessibility`): name, role per platform, states announced, target size (2.5.8), focus
  (2.4.7), meaning by color alone (1.4.1), text resize (1.4.4) and reflow; every statement cited.
- **Platforms.** What each platform's guidelines say about this kind of component: scaling with
  the system text size (Dynamic Type, font scale), right-to-left mirroring, native controls, input
  methods (touch, pointer, keyboard). Platform-scoped guidelines cite that platform's source.
- **Web implementation.** CSS reading only component tokens, every option and state ruled,
  template defaults and fallbacks, attributes matching `implementations.web`.
- **Docs.** Tables and guidance in step with the spec, typos, the Accessibility section linking
  its sources, the platform sub-headings; the docs blueprint still telling the component apart.
  The docs describe the component as it is after the step: a departure from the Figma prototype,
  a value it had before or an export that changed it goes to the decision and the pull request,
  never to the page nor to the spec's other prose (rules, statements, descriptions;
  `apps/docs/content/AGENTS.md` "Content rules").
- **Figma blueprint** (`packages/figma/src/blueprints/<id>.mjs`): exists (create it from the CSS
  and template when missing, `packages/figma/AGENTS.md`), every slot bound or listed in
  `notDrawn` (a `notDrawn` slot exports no Figma variable and no Penpot token), open design tool
  issues touching it (`gh issue list --label figma`).
- **Figma variable scopes** (`semanticScopes`, `COMPONENT_SCOPES` and `COMPONENT_PART_SCOPES` in
  `packages/figma/src/plan.mjs`): a scope too narrow for a field the blueprint binds fails
  `pnpm test`, so what is left to challenge is a scope **too wide**. For the component's own
  variables and the semantic ones they alias, list the fields each scope offers it for against the
  fields a designer would really apply it to, and narrow what only adds noise to the pickers (an
  icon color offered for frame fills, a size for font sizes once icons are vectors). The scopes were
  set by rule before any refinement (#148 step 6) and the team adopted them without a row-by-row
  review (#150): every component refined since then, the ones drawn before the team reviewed them
  included, re-evaluates them once. A narrowed scope must still pass the test. Scopes widened only
  for a token or drawing problem wait for its fix: sizes on `space` (#151), lines drawn as filled
  frames (#152), parts on a role that does not fit (#153).
- **Framework themes** (`packages/*-theme/src/mapping.mjs`): the equivalence or the reason for
  none, and whether a decision of the run gives the framework something to map. What the
  framework's own theming API cannot carry goes to the theme README's "Not themable" list, with
  the measured gap, never to a restyled component.
- **Screens** rendering the component (`pnpm impact --files <its files>` lists them).

## 3. Each step

`stepwise-pr` §3, with these additions:

- With an export, each review sheet has a **Figma** row drawn from the export's own values (the
  export has no dark mode: say so on dark surfaces), a **today** row and the options. Every
  decision that differs from Figma adds a line to **Departures from Figma so far**: the
  repository value, the Figma value, the token, the decision id.
- A step that changes nothing still ends in a decision ("keep", with the reason) recorded in
  `decisions[]` (with an export, it records the departure), or in "Left unchanged on purpose"
  when it is not a design decision.
- A spec or docs correction that changes no decision is a `fix` (patch version) and needs no
  question; list it in the plan so the team sees it.
- Every step that touches the structure updates the Figma blueprint in the same commit, and
  every step that renames or removes something runs the theme tests in the same commit.
- Whatever the run reveals beyond the component (a foundation rule, a missing palette step, a
  semantic token, a sibling component that no longer lines up) is fixed in the run when it is
  related to a step and should be fixed right away: a step of its own after the one that found
  it (`1b`), no issue. A foundation that the step's decision makes out of date is always this
  case. The rest becomes an issue at once (skill `backlog`), in the step that finds it and never
  "at close" (siblings sharing the gap a step just closed are listed one by one in it), linked
  under Follow-ups. A token the semantic tier lacks is decided here (an addition, asked first),
  never asked of the Figma library: no issue is written for the Figma designers.

## 4. Close

1. Recheck the whole component against the audit checklist, variant by variant (every color of
   the final repository, resolved, against the export when there is one, and every dimension):
   the final list of what changed and of what was kept on purpose, not just the sum of the steps.
2. **No report back to Figma.** The repository is the source of truth for the Figma prototype
   and the Figma library alike: no issue lists the departures, the variables to bind or the
   library's limits for the designers. The departures stay in the decisions and in the pull
   request's "Departures from Figma" list, for the record.
3. `pnpm figma:export <id>` and `pnpm penpot:export <id>` build: they generate the component in
   Figma and Penpot from the repository, bound to variables named after the token paths
   (`agents/token-sources.md` "Drawing a component in Figma"). A check in the real tool that the
   team defers becomes an issue (skill `backlog`, labels `figma` or `penpot`), so it is run later. Rebuild the themes and look at their demos in light and dark
   (`pnpm themes:demo`). In a worktree, serve the worktree's demos instead
   (`pnpm --dir apps/theme-demos exec vite --port 4501 --open false`): `pnpm themes:demo` and the
   `theme-demos` launch configuration of the preview tools serve the main checkout's.
4. `stepwise-pr` §4: status line, checks (`pnpm visual` included: the cells of this component and of
   the ones drawing it that changed are the decided ones, nothing else), ready for review.
5. **Improve this skill**: add what went wrong or was missing to "Lessons learned" below, and fix
   the step it concerns (here, or in `stepwise-pr`, `review-sheet`), in the same pull request.

## Lessons learned

Newest first. Each entry: date, component, what was off, what changed in the process.

- **2026-12-14, after the Checkbox, how to go faster.** Looking back on the first runs, the team
  named what slowed the sessions: the wait between two questions, and questions that, even
  before the sheet, carried too much detail to grasp the context. Options padded to make a
  choice also came back, though a rule already forbade them. So: every step that does not depend
  on an open answer is prepared before the session, the next question is asked as soon as one is
  answered, and the record follows one question behind (`stepwise-pr` §3); a question and its
  sheet open with the base use case, the detail right under it, and the posted screenshot shows
  only that short view (`review-sheet`, "What a sheet shows", "Screenshots"); every option says
  when someone would choose it, and the shell refuses one that does not (`review-sheet`, "How
  many options"); a step already answered by an earlier decision is applied without a question
  (§1 plan, `stepwise-pr` §3). Grouping close siblings in one run was considered and refused
  (ground rules, "One component per run").

- **2026-12-11, Figma export (#148 step 6).** Semantic variables got scopes from a word of their
  path, and a test now fails on any scope too narrow for a bound field. The team asked that every
  refinement re-evaluates the scopes for the opposite case, too wide: the checklist item "Figma
  variable scopes".
  The widened scopes also showed tokens borrowing a group for its value (55 sizes on `space`,
  thumbs on `icon` roles): the "Component tokens" item now names that case, and the rule for a
  missing semantic role is in `agents/conventions.md` (decided with the team, never alone).

- **2026-12-10, Checkbox, close.** Five lessons from the run (24 steps over two days):
  - Preparing the independent steps in parallel sessions, while the team decided another
    step, sped the run up a lot. `stepwise-pr` §3 now says how.
  - Sessions waiting for their turn were not woken, and lost time. Every session that pushes
    now tells the next one (`stepwise-pr` §3, "Record").
  - One sheet mixed a simulated hover (`data-state="hover"`) with the real one, and the team
    misread it. A sheet that simulates a state now always has a "Live" variant (`review-sheet`,
    "What a sheet shows").
  - A box ticked in the description was later lost when the description was rewritten (10b). The
    rewrite is now checked against the box list (`stepwise-pr` §3, "Record").
  - Adding trusted sources blocked a step halfway. The sources a step will cite are now checked
    against `packages/components/specs/a11y/sources.json` while the step is prepared
    (`stepwise-pr` §3, "Resume").

- **2026-12-09, Checkbox, step 2.** The step's sheet said the closing Figma issue would record
  that the prototype's single size is the small. The team decided that nothing goes back to the
  Figma prototypes or the Figma library any more, token issues included: the repository is the
  source of truth and the Figma side is generated from it. §4 no longer opens a Figma issue,
  §3 sends a missing token to an addition asked here, and `stepwise-pr`, `backlog`,
  `agents/workflow.md`, `agents/git.md` and `agents/token-sources.md` say the same.
- **2026-12-09, Checkbox, step 1.** The plan and the session brief gave three options (mirror;
  the Checkbox only with a `b` step per decision; the Checkbox only with an issue) and the sheet
  analysed all three, though only the mirror was defensible: the team felt options were padded to
  three and that reading the throwaway ones wasted their time. Questions now list only real
  options; one real option is asked Yes / No and the others are set aside in one line
  (`review-sheet`, "How many options"; `stepwise-pr` §3; plan step 4 above).
- **2026-11-26, Text field, step 25.** Steps holding several questions were split into points
  as they came (12, 13, 15, 16, 19, 20, 23, 24): the ground rules now plan it. Steps 12 to 16
  concerned every field and waited on the Forms foundation's pull request, on which this one was
  stacked: the ground rules now send form-wide questions there first. The team took the
  script-free web answer each time one existed (the leading icon's color through
  `:placeholder-shown`, the severity icon placed by a grid, no wrapper): a ground rule now. The
  asterisk's variables were exported to Figma and Penpot though no layer drew them (step 23):
  the blueprint item says a `notDrawn` slot exports nothing. The first reading of the clipped
  accents (step 3c) used the fallback font, before the web font's Vietnamese subset loaded,
  which hid the clip: measure with the page's real fonts loaded, in Chromium and WebKit. Theme
  decisions the framework's API cannot carry went to each README's "Not themable" list (step
  24): the themes item says so. The check in real Figma and Penpot was deferred by the team: §4
  now carries such a check into the closing issue.

- **2026-11-12, Icon button, step 11.** Four things. The branch was one commit behind its base
  at close, and `pnpm impact` listed another pull request's semantic tokens as changed until
  the rebase: `stepwise-pr` §4 now rebases before the final checks. Every contract decision
  (keyboard, tooltip, touch target, text size, pressed state, default) had to be carried to the
  Button as its own `b` step, found one at a time, because the mirror check covers rendering
  only: the Mirrors rule now plans them with the step. Two findings shared by sibling components
  (the touch-target shortfall in seven specs, the web-only keyboard contract in fourteen) were
  kept "for the close" instead of becoming issues when found: §3 now says in the step that
  finds it. Without an export, the closing rule only named limits and additions, while the run's
  one departure from the Figma prototype (subtle by default) needed the issue: §4 now names it.

- **2026-11-06, Icon, step 11.** The closing issue was to be labelled `upstream-figma-ds`, a
  label the repository does not have: the skill and `agents/workflow.md` now say `figma`. The
  only library limit the run met (the light warning icon) was already an item of the designers'
  token issue (#66), so no Figma issue was opened: the closing step now checks the open issues
  first. The theme demos were first served from the main checkout, not the worktree (step 3
  now says how to serve the worktree's).
- **2026-11-06, Icon, step 10.** The team asked to see the generated diff of the theme (README
  row, demo) before the push. With a theme step, put the diff of the generated outputs in the
  question, not only the mapping.
- **2026-11-06, Icon, step 7.** Measured contrast figures for `current` went into the contract
  without being asked; the team kept them, but a statement added to a contract is a decision:
  ask first, even for a measured one. The topic (naming an icon on each platform) was hard to
  follow in the abstract: explain an accessibility question in plain words with a short code
  example per platform. Two sources were hard to read: Apple HIG pages are drawn by a script,
  and EN 301 549 is a PDF; `agents/accessibility.md` now says how to read and cite both.
- **2026-11-06, Icon, steps 6b and 9.** The team chose another option than the recommended
  one twice (a direction select in the playground and the screen preview; `current` drawn as
  neutral rather than as the primary text). Nothing went wrong, but keep each option complete
  enough on the sheet to be chosen as it is.

- **2026-11-06, Icon, step 8.** `reference/contrast-levels.mjs` rounded its ratios while the
  docs site and `pnpm validate` truncate them (`formatRatio` in `scripts/lib/contrast.mjs`), so
  the figures copied into the Icon's contract and the pull request were up to 0.01 higher than
  the site showed (1.55 against 1.54). The script now prints `formatRatio`: write every ratio
  truncated to two decimals, so a figure never rounds up past a threshold.
- **2026-11-05, Icon, step 4.** The first recommendation was to keep inheriting the text color
  (`currentColor`) on colored fills, because the icon roles of those fills resolve to the text
  roles almost everywhere. The team chose the icon roles (`global.icon.on-accent.*`, …): the
  semantic tier keeps them apart so they can differ, and they already do (warning). Weigh an
  option by the meaning of the role it reads, not by today's resolved value; equal values
  today are no reason to read another role. A component placed on fills it does not draw takes
  a `surface` property naming the fill (`base` by default). The site then drew those
  configurations on the page, where the glyph vanished (step 4b): look at every configuration a
  step adds on the site (examples, states matrix, playground) in the same step. The site now
  draws the fill paired with the role a rendering reads (`scripts/lib/backdrop.mjs`).

- **2026-11-05, Icon, steps 1 and 3.** Two findings tied to a step went to issues instead of
  being fixed: the foundations' icon sizes made out of date by step 1 (#63) and the warning
  text role failing next to the icon role fixed in step 3 (#64). The team then had them fixed
  in the pull request as steps 1b and 3b. A finding related to the work that should be fixed
  right away is a step of the run, not an issue; only what the run cannot fix becomes one.
- **2026-11-05, Icon, step 3.** `reference/contrast-levels.mjs` crashed on a pattern that also
  matched non-color tokens (`'^icon\.'` reaches the font family): it now skips them. When a
  semantic value fails WCAG and the team chooses to fix the value rather than repoint the
  component, the change goes to the mode or tier file with a `$description` naming the
  decision, the decision to the foundation that owns the token (Color), a contrast pair to that
  foundation so `pnpm validate` keeps checking it, and the departure to the closing Figma issue.
  (The Figma library's POC2 export then took the same dark value, #65: the departure was
  dropped on rebase. When a new export lands mid-run, rebase and drop what it already carries.)
- **2026-11-05, Icon.** A refinement skill was created while `figma-alignment` already covered
  the Figma part of it: `figma-alignment` is folded into this skill (one skill, with or without
  an export). Before creating a skill, read the existing ones end to end, not only their
  names. No Figma export existed: the skill now asks once and names the references to use
  without one. `stepwise-pr` branched from `origin/main`, but NextGen components live on
  `nextgen`: branch from, and target, the branch the component lives on. The resolved token
  trees exist only for iOS and Android (`packages/tokens/dist/platforms/`); the web reads the
  base tiers, and the platform overlays change only typography today, so the colors measured on
  either tree are the web's too.
