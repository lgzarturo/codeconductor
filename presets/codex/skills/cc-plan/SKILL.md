---
name: cc-plan
description: Investigate the code and write a consultable plan. No Task Card, no implementation, and no model or effort choice.
---

# plan

Invoke as `$cc-plan`. The user request follows the skill mention.

## Native agents and bounded context

Use the installed native `cc-<role>` agents in `.codex/agents/`; their model
and reasoning settings are authoritative. Compile the current CCEP phase and
pass only its compiled `prompt`, relevant paths, acceptance criteria and a short
handoff. Do not replay the session transcript or pass raw arguments to planners.
Start a dependent phase only after its dependencies complete. Keep the accepted
Technical Plan, test-before-implement order, receipt and review gates below.

# Plan Workflow

Plan request: $ARGUMENTS

Investigate the code, write one memo, and stop. This is not a delivery workflow.
Do not create a Task Card. Do not edit source or tests. Do not choose a model.
Do not choose a reasoning effort. Do not estimate calendar time. Do not write
`BACKLOG.md` or an OpenSpec change folder. Do not start another workflow.

## Step 0 — CCEP Bootstrap

Command: `plan` (fixed for this workflow — do not infer from user text)

1. Run: `npx cc-codeconductor ccep profile plan --output json` to get the phases and their roles.
2. Run once: `npx cc-codeconductor ccep bundle --command plan "$ARGUMENTS" --output json` (profile + every phase prompt in one call). Use per-phase `ccep compile` only to recompile a single phase.
3. After planner/intake JSON is available, run: `npx cc-codeconductor ccep evaluate --command plan --input <planner.json> --output json`. If `stop` is true, show questions or risks and wait for human input.
4. Pass each subagent only the compiled `prompt` for its phase — never forward raw `$ARGUMENTS` to planners.

---

## Step 1 — Investigate (repo-explorer)

If `graphify-out/graph.json` exists, run `graphify query "$ARGUMENTS"`. Spawn the native `cc-repo-explorer` agent with the compiled prompt for this phase. Cite the files and the behavior the code has today. Do not edit source or tests.

---

## Step 2 — Clarify (task-coach)

Spawn the native `cc-task-coach` agent with the compiled prompt for this phase. If two or more readings would change the suggested change, ask one question and stop. Do not create a Task Card. If the request is already specific, continue with `questionsForUser` empty.

---

## Step 3 — Draft (architect)

Spawn the native `cc-architect` agent with the compiled prompt for this phase. Write only `.codeconductor/plans/<slug>.md`.

Derive `<slug>` from the question: lowercase, replace each run of non-alphanumeric characters with a hyphen, trim hyphens, and keep at most 60 characters. If that is empty, use `plan`. Asking the same question again overwrites that file.

The memo uses these headings, in order:

- `## Question`
- `## What the code does today` — cite file paths
- `## Decision already in the code`
- `## Assumptions`
- `## Suggested change` — files and what would change; this is a suggestion, not an order
- `## Rejected alternatives`
- `## Open questions`
- `## If you implement later` — exactly one next slash command (`$cc-feature`, `$cc-fix`, `$cc-refactor`, `$cc-review`, `$cc-backlog`, `$cc-openspec`, `$cc-triage`, …) and the memo path. Do not start that command.

Do not choose a model. Do not choose a reasoning effort. Do not estimate calendar time. Do not set `needsConfirmation`.

---

## Completion

Report the memo path under `.codeconductor/plans/` and stop.
