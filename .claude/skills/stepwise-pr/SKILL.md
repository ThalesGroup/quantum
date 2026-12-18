---
name: stepwise-pr
description: Run a long piece of work as a draft pull request whose description is the plan and the memory (a TODO list of steps, decided outcomes, ground rules), so that every step can be done in a fresh session. Use when the user wants to go through differences, decisions or improvements "one step at a time", asks to "continue step N" of a pull request, or starts work that needs several team decisions in a row.
---

# Step-by-step pull request

A piece of work that needs a series of team decisions (aligning a component with its Figma
export, reworking a component, going through review findings) runs as **one draft pull
request**, one step at a time. The pull request description is the only state a new session
needs: anyone, or any new session, can pick up the next step by reading it. This keeps every
session short and cheap, and keeps the history readable on GitHub.

Proven on an earlier step-by-step pull request (the button against its Figma export, 13 steps
across four sessions). Read the description of such a pull request for a full example:
`gh pr view <n> --repo ThalesGroup/quantum --json body -q .body`.

Repository rules still apply in full: `agents/workflow.md` (decision loop), `agents/impact.md` (impact), `agents/accessibility.md`
(accessibility sources), `agents/git.md` (branches, commits, pull requests).

## 1. Set up (first session only)

1. Create a worktree and a branch from the latest base branch, the one the work lives on and
   the pull request targets (`nextgen` for Quantum NextGen, `main` otherwise), named after the
   main commit to come (`feat/button-improvements`):
   `git fetch origin && git worktree add .claude/worktrees/<name> -b <branch> origin/<base>`.
   Run `pnpm install` in it.
2. Put any input material in place (an export goes to `raw_content/components/`, `agents/token-sources.md`).
3. Push and open a **draft** pull request right away, even before the first change, with the
   labels that fit (its commit type and its areas, `agents/git.md` "Labels"), `nextgen` always
   when the work concerns Quantum NextGen (`gh pr create --draft --repo ThalesGroup/quantum …`).
4. Start a preview of the worktree (skill `worktree-preview`) so steps can be shown.
5. Write the plan into the description (template below), then stop and let the team read it.

## 2. The description is the state

Keep these sections, in this order, and rewrite them at the end of every step:

```markdown
> **Status:** steps 1 to 4 decided; next: step 5 (label typography).

## Why
The request and its source, in two sentences.
Ground rules for every step: what is the reference for what (e.g. variants: the repository;
rendering: the export), which tokens may change (e.g. component tokens only), what needs asking first.

## What already matches
What needs no step, including values that differ only by export noise.

## TODO: the differences, one step each
- [x] **1. Height.** Reference 20 / 28 / 36 / 44 px, repository 24 / 32 / 40 / 48 px.
  **Decided:** 24 / 28 / 36 / 44 px (`space.24` / …), why in one sentence, decision id.
- [ ] **2. Padding next to an icon.** Reference …, repository …
- [ ] **N. Close** (the closing step: recheck, docs, ready for review).

## What changes so far
Per step: decision ids, spec version, tokens (paths, old → new aliases), CSS/template, docs,
contrast ratios (`agents/workflow.md` step 8), what was measured unchanged.

## Departures from <reference> so far
Every point where the decision differs from the reference, with both values, for the record.
(Only when there is a reference. Nothing is reported back to Figma: the repository is the
source of truth and the Figma side is generated from it.)

## Left unchanged on purpose
## How to review
Newest step first: the exact pages, tables, states and modes, and the judgement calls.
## Checks
## Follow-ups
Issues opened along the way.
```

- A step found during review gets its own entry (`3b. Block padding (added during review)`).
- A step's outcome says **Decided** with the values and tokens, never just "done".
- Keep history honest: when a commit is reverted by the next one, say so in "What changes".

## 3. One step

1. **Resume.** In a new session, read only what the step needs: the pull request description,
   `git -C <worktree> log --oneline origin/<base>..`, the files the step touches. Check the
   worktree preview is up (skill `worktree-preview`) and give its URL. Check that every
   source the step will cite has its URL prefix in `packages/components/specs/a11y/sources.json`.
   When one is missing, add it to the plan while preparing (`agents/accessibility.md`), never
   halfway through applying the step.
   **No wait between two questions.** Before the first question of a session, prepare every
   step that does not depend on an open answer, in parallel, one session each, so the next
   question is ready when the team answers. A prepared step leaves its sheet and its hand-over
   note, and changes nothing in the branch until its turn. A step whose question depends on the
   answer being discussed is prepared as soon as that answer is given.
   **Mechanical steps.** A step whose answer is already decided (an earlier decision of a
   foundation or of a component of the same family on the same part, a spec or docs fix that
   changes no decision) is applied without a question: the plan marks it "applied, no
   question", its decision cites the one it follows, and its comment says so. Whatever differs
   from that earlier decision, even slightly (another shape, another role, a platform that
   behaves differently), is a question. When in doubt, it is a question.
2. **Show.** Build a review sheet per question (skill `review-sheet`): before, after (each
   option), the reference, on the surfaces and in the modes where it matters, plus the real
   site pages and screens where the change shows.
3. **Ask one question at a time** (format in the `review-sheet` skill): the base use case
   first, in a few lines, then the full detail. Only the options someone could reasonably
   choose, each saying in one sentence when someone would choose it: an option for which that
   sentence cannot be written is dropped; one real option is asked Yes / No, the others are set
   aside in one line (`review-sheet`, "How many options"). A brief that hands a session a list of
   options does not oblige it to keep the weak ones.
   Wait for the answer. Follow-up requests on the sheet (another variant, a toggle, a
   checkerboard) come before the answer: update the sheet and re-ask. Once answered, ask the
   next question at once, and apply and record this one in the background (steps 4 to 7, an
   apply session): the record of a step may lag one question behind, never two (question N+2
   waits until step N's comment is posted).
4. **Apply** the answer through the decision loop (`agents/workflow.md` "Decisions"): decision in
   `decisions[]`, tokens, `pnpm tokens:build`, spec version + changelog, CSS, docs, mirrors
   (`scripts/lib/mirrors.mjs`), screens, contrast in every mode.
5. **Verify:** `pnpm check`, `pnpm impact --base origin/<base>`, and look at the site.
6. **Commit** the step alone: `feat(<component>): <decision as a noun phrase>` (`agents/git.md`); a step
   that records a "keep as is" decision is still a commit (decision + changelog). The decision
   is the session's, so every participant of `build/review/session.json` (skill `review-sheet`)
   signs it: after a blank line, `Signed-off-by:` for the committer then for each other
   participant, then `Co-authored-by:` for each other participant, then the agent's own
   `Co-Authored-By:` line (`Name <email>`, from the participant's `email`). Write the message to a
   file and commit with `-F`, not `-s`, which reorders the trailers.
7. **Record** on GitHub:
   - Rewrite the description (status line, tick the box with the outcome, "What changes",
     "Departures", "How to review"): `gh pr edit <n> --repo ThalesGroup/quantum --body-file <file>`.
     Write the body file from `gh pr view <n> --json body -q .body`, never from memory.
     Before you send it, check that every box ticked in the fetched body is still ticked in the
     new one (`grep -c '^- \[x\]'` on both files).
   - Post one comment for the step with the question asked, what was decided and its status
     (decision id, commit, versions), and the screenshot of the short view of the sheet (the base
     use case and the options, not the full detail) rebuilt with the chosen option marked (skill
     `review-sheet`, "Recording the decision"). That screenshot still shows the recommendation,
     so the decision can be reviewed later without the chat and no "before" screenshot of the
     sheet is posted. The full sheet follows, folded, so the thread stays short to scroll:

     ```markdown
     ![Step N, <option> chosen](./sheet.png)

     <details><summary>Full review sheet</summary>

     ![Step N, full review sheet](./sheet-full.png)

     </details>
     ```

     `gh pr comment <n> --repo ThalesGroup/quantum --body-file step-N.md --attach ./sheet.png --attach ./sheet-full.png`
     (run from the images' directory: `--attach` rewrites the `./` references in the body).
     Mechanical steps have no sheet: their comment lists what was applied and the decision it
     follows.
   - Push, then tell the session waiting for this push (the next step's session or the
     orchestrator) that the branch moved, with the commit. A waiting session is not woken by a
     push.
8. **Report** in the chat: what was decided, the commit, contrast ratios, and the exact line to
   start the next step in a new session:
   `Continue step N+1 from https://github.com/ThalesGroup/quantum/pull/<n>`.

A finding related to the work that should be fixed right away (a foundation the decision just
made contradicts, a failing value next to the one being fixed) is not out of scope: add it to
the plan as a step of its own, numbered after the step that found it (`3b`), and open no
issue. Anything else out of scope becomes an issue at once (skill `backlog`), listed under
Follow-ups. A rule the user states during a step that holds beyond it (a token policy, a way of
asking) goes to memory and, when it is a repository rule, to the guide in `agents/` (or the directory `AGENTS.md`) that owns it, in the same pull request.

## 4. Close

1. The last step rechecks the work against its reference and closes (for a component, skill
   `component-refinement` §4; nothing is reported back to Figma).
2. Document anything new the work introduced (directories, scripts, rules) in the
   guides of `agents/` and the directory `AGENTS.md` files.
3. Status line: "Every step is decided". Rebase on `origin/<base>` first (a branch behind its
   base shows the base's newer changes as its own in `pnpm impact`), then the final `pnpm check`
   and `pnpm impact --base origin/<base>`, then `pnpm visual` (`agents/git.md` "Pull requests"):
   every difference it reports must be one a step decided; list them in the description's checks.
4. Mark it ready: `gh pr ready <n> --repo ThalesGroup/quantum`. Never merge it.
5. Report: branch, commits, pull request link, labels, and the "How to review" list.
6. Keep the worktree until the merge (its `build/review/` holds the sheets); after the merge,
   offer to remove it.
