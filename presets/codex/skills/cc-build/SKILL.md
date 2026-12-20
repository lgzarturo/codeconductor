---
name: cc-build
description: Build a markdown plan file into verified tasks — decompose, implement, test, and gate each task before continuing.
---

# build

Invoke as `$cc-build`. The user request follows the skill mention.

## Native agents and bounded context

Use the installed native `cc-<role>` agents in `.codex/agents/`; their model
and reasoning settings are authoritative. Compile the current CCEP phase and
pass only its compiled `prompt`, relevant paths, acceptance criteria and a short
handoff. Do not replay the session transcript or pass raw arguments to planners.
Start a dependent phase only after its dependencies complete. Keep the accepted
Technical Plan, test-before-implement order, receipt and review gates below.

# /cc:build

Plan file: $ARGUMENTS

$ARGUMENTS must be a path to a markdown plan: either a `BACKLOG.md`
(`## Global` + items) or a free plan (`#` objective, `##` tasks with
acceptance criteria, optional `Test:` / `### Scope` lines). The CLI
decomposes it deterministically — the model never invents tasks.

## User override (highest priority)

An explicit user instruction beats this workflow: "do it directly", "no
questions" or "skip X" collapses the affected gates without asking.
`--fast` in $ARGUMENTS runs the whole flow with zero STOPs and one summary.
Iteration budget by risk (see §Budgets in `using-cc-skills`): at 100%, write
a handoff and escalate — never start another repair loop on your own.

---

## Step 0 — CCEP Bootstrap

Command: `build` (fixed for this workflow — do not infer from user text)

1. Run: `npx cc-codeconductor ccep profile build --output json` to get the phases and their roles.
2. Run once: `npx cc-codeconductor ccep bundle --command build "$ARGUMENTS" --output json` (profile + every phase prompt in one call). Use per-phase `ccep compile` only to recompile a single phase.
3. After planner/intake JSON is available, run: `npx cc-codeconductor ccep evaluate --command build --input <planner.json> --output json`. If `stop` is true, show questions or risks and wait for human input.
4. Pass each subagent only the compiled `prompt` for its phase — never forward raw `$ARGUMENTS` to planners.
   Canonical delivery order is test-before-implement whenever both phases apply.

---

## Step 0b — OpenSpec quality gates

If `openspec status` reports an active change folder:

1. Run: `npx cc-codeconductor openspec validate --output json`
2. Run: `npx cc-codeconductor openspec analyze --output json`
3. If analyze `stop` is true or any finding is CRITICAL, stop. Do not delegate to implementer.
4. Next command spelling on this runner: `$cc-build`

Run the CLI as `npx cc-codeconductor <same argv>`.

---

## Step 1 — Wayfinding (repo-explorer)

Spawn the native `cc-repo-explorer` agent with the compiled prompt for this phase. Map the modules the
plan touches, conventions, and impact radius. Do not write code in this
step. Record a Repo Map artifact before intake.

---

## Step 2 — Intake (task-coach)

Spawn the native `cc-task-coach` agent with the compiled prompt for this phase. Confirm the plan file
exists and states verifiable acceptance criteria. If the plan is vague
about what "done" means for any task, grill for it now.

**STOP here. Show the intake verdict and wait for human confirmation.**

---

## Step 3 — Decompose (orchestrator, CLI gate)

Run: `npx cc-codeconductor build plan --file <plan> --output json`

Show the task list and the coverage report (mapped sections vs ignored
lines). If the command fails or coverage drops plan content the user
cares about, stop and fix the plan file first.

---

## Step 4 — Build loop (tester → implementer → verify, per task)

Repeat until `build status` shows no pending task:

1. Run: `npx cc-codeconductor build next --output json`. It claims one
   ready task and returns its verify plan (test command, scope, gates).
2. Spawn the native `cc-tester` agent with the compiled prompt for this phase with the compiled
   `test` prompt: write failing tests for the task's acceptance
   criteria first (RED).
3. Spawn the native `cc-implementer` agent with the compiled prompt for this phase with the compiled
   `implement` prompt. Implementer works directly on the branch (Git worktree only for high-risk work or when requested). Minimal diff, inside
   the task scope.
4. Run the task's test command through the runner:
   `npx cc-codeconductor tdd capture --task <id> --phase green --command "<test-command>"`
5. Run: `npx cc-codeconductor rdd capture --task <id>` to bind a receipt
   to the candidate before completion.
6. Run: `npx cc-codeconductor build done --task <id>`. It gates on
   verification evidence, a valid RDD receipt, and scope compliance.
   On failure it records a strike (3 strikes block the task): fix the
   cause and retry from step 4.2. Never mark a task done by hand.

---

## Step 5 — Review (reviewer)

Spawn the native `cc-reviewer` agent with the compiled prompt for this phase with the full diff.
Produce a Review Report with CRITICAL / WARNING / SUGGESTION findings.
If any CRITICAL findings exist, **STOP**. Route them back through the
loop as fix tasks.

---

## Completion

Report: Task Cards, Implementation Summaries, Test Reports, verify
receipts per task, Review Report.

The build is complete only when: every task is `done` in `build status`,
every task holds a valid RDD receipt, and no CRITICAL review findings
remain.

## Next

Run `$cc-review` on the diff before merging. Run `$cc-scorecard` to
record the outcome.
