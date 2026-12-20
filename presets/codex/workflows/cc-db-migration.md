---
name: cc-db-migration
description: Run the database migration workflow for schema/data changes, operational sequencing, tests, and review.
---

# db-migration

Invoke as `$cc-db-migration`. The user request follows the skill mention.

## Native agents and bounded context

Use the installed native `cc-<role>` agents in `.codex/agents/`; their model
and reasoning settings are authoritative. Compile the current CCEP phase and
pass only its compiled `prompt`, relevant paths, acceptance criteria and a short
handoff. Do not replay the session transcript or pass raw arguments to planners.
Start a dependent phase only after its dependencies complete. Keep the accepted
Technical Plan, test-before-implement order, receipt and review gates below.

# Database Migration Workflow

Migration request: $ARGUMENTS

## User override (highest priority)

An explicit user instruction beats this workflow: "do it directly", "no
questions" or "skip X" collapses the affected gates without asking.
`--fast` in $ARGUMENTS runs the whole flow with zero STOPs and one summary.
Iteration budget by risk (see §Budgets in `using-cc-skills`): at 100%, write
a handoff and escalate — never start another repair loop on your own.


## Step 0 — CCEP Bootstrap

Command: `db-migration` (fixed for this workflow — do not infer from user text)

1. Run: `npx cc-codeconductor ccep profile db-migration --output json` to get the phases and their roles.
2. Run once: `npx cc-codeconductor ccep bundle --command db-migration "$ARGUMENTS" --output json` (profile + every phase prompt in one call). Use per-phase `ccep compile` only to recompile a single phase.
3. After planner/intake JSON is available, run: `npx cc-codeconductor ccep evaluate --command db-migration --input <planner.json> --output json`. If `stop` is true, show questions or risks and wait for human input.
4. Pass each subagent only the compiled `prompt` for its phase — never forward raw `$ARGUMENTS` to planners.
   Canonical delivery order is test-before-implement whenever both phases apply.

---

## Step 0b — OpenSpec quality gates

If `openspec status` reports an active change folder:

1. Run: `npx cc-codeconductor openspec validate --output json`
2. Run: `npx cc-codeconductor openspec analyze --output json`
3. If analyze `stop` is true or any finding is CRITICAL, stop. Do not delegate to implementer.
4. Next command spelling on this runner: `$cc-db-migration`

Run the CLI as `npx cc-codeconductor <same argv>`.

---


## Step 1 — Task Card validation (Task Coach role)

Spawn the native `cc-task-coach` agent with the compiled prompt for this phase.

The Task Card must classify the task as high risk and include affected schema,
model, and migration files; data backfill needs; deployment ordering;
rollback/forward-fix strategy; lock risk; data risk; and verification commands.

Show the completed Task Card and continue: low/medium-risk uses a single approval gate after the Technical Plan. High-risk still stops here for confirmation.

---

## Step 2 — Migration Plan (Architect role)

Spawn the native `cc-architect` agent with the compiled prompt for this phase.

Define the schema/data plan, operational sequencing, compatibility strategy,
rollback/forward-fix notes, and test approach.

**STOP here. Show the Technical Plan and wait for explicit human approval.**

---

## Step 3 — Migration Tests (Tester role)

Spawn the native `cc-tester` agent with the compiled prompt for this phase.

Cover migration-sensitive behavior where the stack supports it, including
existing-data edge cases and rollback/forward-fix notes when automated rollback
tests are not practical.

---

## Step 4 — Implementation (Implementer role)

Spawn the native `cc-implementer` agent with the compiled prompt for this phase.

Keep model and migration changes together, avoid unrelated refactors, and
preserve the deployment order specified by architect.

---

## Step 5 — Review (Reviewer role)

Spawn the native `cc-reviewer` agent with the compiled prompt for this phase.

Block on missing migration tests, missing data-risk notes, undocumented
deployment sequencing, or model/migration drift.

## Next

Run `$cc-review` on the diff before merging.
