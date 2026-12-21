---
name: cc-odd
description: Create or resume an opt-in Delivery Ledger for substantial authorized work.
---

# odd

Invoke as `$cc-odd`. The user request follows the skill mention.

## Native agents and bounded context

Use the installed native `cc-<role>` agents in `.codex/agents/`; their model
and reasoning settings are authoritative. Compile the current CCEP phase and
pass only its compiled `prompt`, relevant paths, acceptance criteria and a short
handoff. Do not replay the session transcript or pass raw arguments to planners.
Start a dependent phase only after its dependencies complete. Keep the accepted
Technical Plan, test-before-implement order, receipt and review gates below.

# /cc:odd

## Step 0 — CCEP Bootstrap

```bash
npx cc-codeconductor ccep profile odd --output json
npx cc-codeconductor ccep bundle --command odd "$ARGUMENTS" --output json
# fallback: npx cc-codeconductor ccep compile --command odd --phase <phase-id> "$ARGUMENTS" --view prompt --output json
```

Pass each subagent only the compiled `prompt` for its phase.

Create a ledger only after authorization and tracked coordination. Read-only and small work do not create state.

When ODD has verification evidence, include its RDD receipt in the ledger
handoff. On resume, verify it against the workspace before relying on a prior
test or review result. If it is stale, keep the ledger and repeat only the
invalidated verification.
