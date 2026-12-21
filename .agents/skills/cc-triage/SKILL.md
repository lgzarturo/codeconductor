---
name: cc-triage
description: Classify a request into type, risk, and the destination CodeConductor command.
---

# triage

Invoke as `$cc-triage`. The user request follows the skill mention.

## Native agents and bounded context

Use the installed native `cc-<role>` agents in `.codex/agents/`; their model
and reasoning settings are authoritative. Compile the current CCEP phase and
pass only its compiled `prompt`, relevant paths, acceptance criteria and a short
handoff. Do not replay the session transcript or pass raw arguments to planners.
Start a dependent phase only after its dependencies complete. Keep the accepted
Technical Plan, test-before-implement order, receipt and review gates below.

# Triage Workflow

Triage request: $ARGUMENTS

## Step 0 — CCEP Bootstrap

Command: `triage` (fixed for this workflow — do not infer from user text)

1. Run: `npx cc-codeconductor ccep profile triage --output json` to get the phases and their roles.
2. Run once: `npx cc-codeconductor ccep bundle --command triage "$ARGUMENTS" --output json` (profile + every phase prompt in one call). Use per-phase `ccep compile` only to recompile a single phase.
3. After planner/intake JSON is available, run: `npx cc-codeconductor ccep evaluate --command triage --input <planner.json> --output json`. If `stop` is true, show questions or risks and wait for human input.
4. Pass each subagent only the compiled `prompt` for its phase — never forward raw `$ARGUMENTS` to planners.

---

## Step 1 — Classify (task-coach)

Spawn the native `cc-task-coach` agent with the compiled prompt for this phase. Produce: title, type (`feature` | `fix` | `refactor` | `review` | `docs` | `test`), risk, named scope, and the destination command (`feature`, `fix`, `refactor`, `review`, `explore`, …).

Ask one question per unresolved branch. If the human is unavailable, emit a Markdown questionnaire and stop at ConfirmationGate.

**STOP here. Show the classification and wait for confirmation before running the destination workflow.**

---

## Completion

Do not implement. Hand the human a destination slash command and a partial Task Card.
