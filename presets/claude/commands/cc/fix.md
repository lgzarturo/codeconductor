---
description: >-
  Run the bug fix workflow — risk-based routing through task
  validation, implementation, testing, and optional review.
---

# Bug Fix Workflow

Bug description: $ARGUMENTS

Provide the following information in $ARGUMENTS:

- What is the incorrect behavior (actual)
- What is the expected behavior
- Steps to reproduce
- Environment or version where the bug occurs (if known)
- Any relevant error messages or stack traces

---

## Web interface scope

When the task concerns web layout, component states, feedback, motion, or a
requested UI audit, apply skill `web-design-engineering` from the installed skill
library. Use it during intake/discovery, design, test/implement, and review as
applicable; keep this workflow’s gates and TDD order. Framework presence alone
does not activate it; backend-only and native mobile work are excluded. Record
required visual checks as pending when unavailable. Keep findings in the existing
Review Report: contract failures in Spec Axis, technical issues in existing
subchecks, and aesthetic preferences as suggestions; do not add an axis.

## Android phone interface scope

When the task concerns concrete Jetpack Compose phone layout, component states,
interaction, accessibility, visual behavior, or a requested UI audit, apply skill
`android-ui-design`. Use it during design, test/implementation, and review as
applicable while keeping this workflow's gates and TDD order. Kotlin, Compose,
framework, or dependency presence alone does not activate it; non-UI Android work
stays with the general `android` skill. Audit-only requests remain read-only, and
unavailable visual or emulator checks remain pending rather than claimed complete.


## Step 0 — CCEP Bootstrap

Command: `fix` (fixed for this workflow — do not infer from user text)

1. Run: `npx cc-codeconductor ccep profile fix --output json` to get the phases and their roles.
2. For each delegated phase, run: `npx cc-codeconductor ccep compile --command fix --phase <phase-id> "$ARGUMENTS" --view prompt --output json`
3. After planner/intake JSON is available, run: `npx cc-codeconductor ccep evaluate --command fix --input <planner.json> --output json`. If `stop` is true, show questions or risks and wait for human input.
4. Pass each subagent only the compiled `prompt` for its phase — never forward raw `$ARGUMENTS` to planners.
   Canonical delivery order is test-before-implement whenever both phases apply.

---

## Step 0b — OpenSpec quality gates

If `openspec status` reports an active change folder:

1. Run: `npx cc-codeconductor openspec validate --output json`
2. Run: `npx cc-codeconductor openspec analyze --output json`
3. If analyze `stop` is true or any finding is CRITICAL, stop. Do not delegate to implementer.
4. Next command spelling on this runner: `/cc:fix`

Run the CLI as `npx cc-codeconductor <same argv>`.

---


## Step 1 — Wayfinding (repo-explorer)

If `graphify-out/graph.json` exists, run `graphify query "$ARGUMENTS"` (and
`graphify path` / `graphify explain` when needed). Then invoke `repo-explorer`
to map modules, conventions, and impact radius. Do not write code in this step.
Record a Repo Map artifact before intake.

---

## Step 2 — Task Card validation (Task Coach role)

Adopt the **Task Coach** role as defined in `CLAUDE.md`.

Produce a Task Card that includes:

- A unique Task Card ID in the form `<project>-YYYYMMDD-NNN`. Reuse an assigned
  ID if one exists. Carry the same ID through both test captures and RDD.
- A clear statement of actual vs. expected behavior
- Reproduction steps (or a note that they are unknown)
- Risk classification: `low`, `medium`, or `high`
- Scope: which files or modules are likely affected

If reproduction steps are missing, ask for them before classifying risk. A bug
without a reproduction path cannot be classified reliably.

Capture evidence before tests: reproduction, logs or stack traces, and one
falsifiable hypothesis of the root cause. Do not patch without that evidence.
Redact secrets, tokens, and credential dumps from logs before they enter the
Task Card. Summarize stack traces; do not paste env files.

**STOP here. Show the Task Card and wait for human confirmation.**

---

## Step 2.5 — Red loop gate

Create or select the implementation worktree now. Use its root for the RED and
GREEN runs, implementation, and RDD.

Use one deterministic test command that exercises the real bug path and asserts
the exact symptom from the Task Card. Add a reproducing test in this worktree
if needed. Run the command and inspect its output to confirm the target
assertion failed. A setup error or unrelated failure does not count. Keep the
command runnable against both candidates.

Run `npx cc-codeconductor tdd capture --task <id> --phase red --command "<reproduction command>" --output json`
with the Task Card ID. Record the returned `evidenceId` in the Test Report.
Use a command the runner can launch directly. If it is outside the test
allowlist, use `--allow-compile-check` only for a trusted project test command.
Do not proceed to Step 3 until the runner reports success and the command is
confirmed to reproduce the target failure. Evidence files are runner-owned.

---

## Step 3 — Route by risk

Read the risk field from the Task Card and follow the corresponding route.

### Low-risk route

Applies when: the bug is isolated to a single component, existing tests cover
the affected code, and no public API or shared state is involved.

Route: Task Coach → Tester → Implementer

Proceed to Step 4 (tests), then Step 5a.

### Medium or high-risk route

Applies when: the bug touches shared state, a public API, auth or payment paths,
database writes, or the root cause is not yet understood.

Route: Task Coach → Architect → Tester → Implementer → Reviewer

Adopt the **Architect** role before implementation. Architect must:

- Identify the root cause (or document that it is unknown)
- Define the fix approach and affected files
- Flag any regression risk to adjacent components
- Produce a Technical Plan

**STOP here if high-risk. Show the Technical Plan and wait for human approval
before continuing.**

---

## Step 4 — Regression tests (Tester role)

Adopt the **Tester** role as defined in `CLAUDE.md`. Apply for all risk levels.

1. Use the reproducer from Step 2.5 as the regression test if suitable.
   Otherwise, write a regression test and confirm it fails before any fix (RED).
2. Verify that existing tests still pass.
3. Produce a Test Report: test added, case covered.

---

## Step 5a — Implementation, low-risk (Implementer role)

Adopt the **Implementer** role as defined in `CLAUDE.md`. Use the Task Card
and the worktree selected in Step 2.5.

1. Locate the defect using the reproduction steps.
2. Apply the minimal fix — no unrelated changes.
3. Run the suite and make the RED regression test pass.
4. Produce an Implementation Summary: root cause, fix applied, files changed.

---

## Step 5b — Implementation, medium/high-risk (Implementer role)

Adopt the **Implementer** role as defined in `CLAUDE.md`. Use the approved
Technical Plan, Task Card, and worktree selected in Step 2.5.

Follow the plan exactly. Any deviation requires a new Technical Plan approval.
After implementation, run the full test suite.

---

## Step 5c — Green loop gate

Run `npx cc-codeconductor tdd capture --task <id> --phase green --command "<reproduction command>" --output json`
with the same Task Card ID and command from Step 2.5. Require success and
record the new `evidenceId` alongside RED in the Test Report. Use the same
runner options as RED.

---

## Step 6 — Review (Reviewer role) — medium/high-risk only

Adopt the **Reviewer** role as defined in `CLAUDE.md`. Use the diff and Task
Card.

Produce a Review Report with CRITICAL / WARNING / SUGGESTION findings. If any
CRITICAL findings exist, **STOP**. Do not close the fix until they are resolved.

---

## Completion

Report: Task Card, Implementation Summary, regression test added, Review Report
(if applicable).

The fix is complete only when: the regression test passes, the full suite
passes, and no CRITICAL review findings remain.

After the final verification, run `npx cc-codeconductor rdd capture --task <id> --output json`
with the same Task Card ID. Run `npx cc-codeconductor rdd verify --receipt <receiptId> --output json`
with the returned receipt ID and include the verified receipt in the report.
Repeat verification and capture if the candidate changes.

Skills: `testing-tdd`, `evaluation`. Record `scorecard create --task <id> --from-diff`.
A small fix still needs a Task Card and a failing regression test first.

## Next

Run `/cc:review` on the diff before merging.
