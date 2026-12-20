---
name: cc-handoff
description: Compact the session into gitignored `.codeconductor/sessions/handoff.md` (redact secrets).
---

# handoff

Invoke as `$cc-handoff`. The user request follows the skill mention.

## Native agents and bounded context

Use the installed native `cc-<role>` agents in `.codex/agents/`; their model
and reasoning settings are authoritative. Compile the current CCEP phase and
pass only its compiled `prompt`, relevant paths, acceptance criteria and a short
handoff. Do not replay the session transcript or pass raw arguments to planners.
Start a dependent phase only after its dependencies complete. Keep the accepted
Technical Plan, test-before-implement order, receipt and review gates below.

# Handoff Workflow

Handoff request: $ARGUMENTS

## Step 0 — CCEP Bootstrap

Command: `handoff` (fixed for this workflow — do not infer from user text)

1. Run: `npx cc-codeconductor ccep profile handoff --output json` to get the phases and their roles.
2. Run once: `npx cc-codeconductor ccep bundle --command handoff "$ARGUMENTS" --output json` (profile + every phase prompt in one call). Use per-phase `ccep compile` only to recompile a single phase.
3. After planner/intake JSON is available, run: `npx cc-codeconductor ccep evaluate --command handoff --input <planner.json> --output json`. If `stop` is true, show questions or risks and wait for human input.
4. Pass each subagent only the compiled `prompt` for its phase — never forward raw `$ARGUMENTS` to planners.

---

## Step 1 — Compact (docs)

Spawn the native `cc-docs` agent with the compiled prompt for this phase. Write **only** `.codeconductor/sessions/handoff.md` (gitignored).
Do not write `.codeconductor/handoff.md` or any tracked path.

Before writing, redact secrets, tokens, API keys, passwords, connection strings,
`.env` contents, and log/stack-trace lines that embed those values. Summarize
errors instead of pasting dumps. If unresolved credential material remains, stop
and wait for a human (CCEP `stopOnHighRisk`).

Include: goal, Task Card status (no secret fields), files touched, test
pass/fail (not log dumps), open questions, the next `$cc-` command, plus links
to the Delivery Ledger and verification evidence when they exist. Do not repeat
the original request or transcript.

If a Delivery Ledger exists, run `npx cc-codeconductor odd handoff --id <ledger-id> --output json`
and use its `handoff` envelope as the source for these fields. Secret redaction
still applies.

Do not edit source or tests.

---

## Completion

Report the handoff path. Another session should be able to continue from that file alone.
