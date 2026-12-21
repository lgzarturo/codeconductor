---
name: cc-prototype
description: Disposable spike in an isolated worktree. Not a merge candidate.
---

# prototype

Invoke as `$cc-prototype`. The user request follows the skill mention.

## Native agents and bounded context

Use the installed native `cc-<role>` agents in `.codex/agents/`; their model
and reasoning settings are authoritative. Compile the current CCEP phase and
pass only its compiled `prompt`, relevant paths, acceptance criteria and a short
handoff. Do not replay the session transcript or pass raw arguments to planners.
Start a dependent phase only after its dependencies complete. Keep the accepted
Technical Plan, test-before-implement order, receipt and review gates below.

# Prototype Workflow

Prototype request: $ARGUMENTS

## User override (highest priority)

An explicit user instruction beats this workflow: "do it directly", "no
questions" or "skip X" collapses the affected gates without asking.
`--fast` in $ARGUMENTS runs the whole flow with zero STOPs and one summary.
Iteration budget by risk (see §Budgets in `using-cc-skills`): at 100%, write
a handoff and escalate — never start another repair loop on your own.


## Step 0 — CCEP Bootstrap

Command: `prototype` (fixed for this workflow — do not infer from user text)

1. Run: `npx cc-codeconductor ccep profile prototype --output json` to get the phases and their roles.
2. Run once: `npx cc-codeconductor ccep bundle --command prototype "$ARGUMENTS" --output json` (profile + every phase prompt in one call). Use per-phase `ccep compile` only to recompile a single phase.
3. After planner/intake JSON is available, run: `npx cc-codeconductor ccep evaluate --command prototype --input <planner.json> --output json`. If `stop` is true, show questions or risks and wait for human input.
4. Pass each subagent only the compiled `prompt` for its phase — never forward raw `$ARGUMENTS` to planners.

---

## Step 1 — Bounds (architect)

Spawn the native `cc-architect` agent with the compiled prompt for this phase. Define what the spike may touch, time-box, and what must not leak into main. Do not treat this as a production Technical Plan.

**STOP here. Wait for approval of the spike bounds.**

---

## Step 2 — Spike (implementer)

Spawn the native `cc-implementer` agent with the compiled prompt for this phase in a Git worktree that is not a merge candidate. Label the Implementation Summary as disposable. Do not open a PR against protected branches.

---

## Completion

Report bounds, worktree path, and what was learned. Recommend `$cc-feature` or `$cc-fix` if the spike should become real work.
