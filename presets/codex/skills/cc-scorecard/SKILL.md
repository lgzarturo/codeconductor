---
name: cc-scorecard
description: Evaluate deliverable quality — scorecard, outcome tracking, regression checklist, and aggregate stats.
---

# scorecard

Invoke as `$cc-scorecard`. The user request follows the skill mention.

## Native agents and bounded context

Use the installed native `cc-<role>` agents in `.codex/agents/`; their model
and reasoning settings are authoritative. Compile the current CCEP phase and
pass only its compiled `prompt`, relevant paths, acceptance criteria and a short
handoff. Do not replay the session transcript or pass raw arguments to planners.
Start a dependent phase only after its dependencies complete. Keep the accepted
Technical Plan, test-before-implement order, receipt and review gates below.

# Scorecard Evaluation Workflow

Scope: $ARGUMENTS

---

## Step 0 — CCEP Bootstrap

Command: `scorecard` (fixed for this workflow — do not infer from user text)

1. Run: `npx cc-codeconductor ccep profile scorecard --output json` to get the phases and their roles.
2. Run once: `npx cc-codeconductor ccep bundle --command scorecard "$ARGUMENTS" --output json` (profile + every phase prompt in one call). Use per-phase `ccep compile` only to recompile a single phase.
3. After planner/intake JSON is available, run: `npx cc-codeconductor ccep evaluate --command scorecard --input <planner.json> --output json`. If `stop` is true, show questions or risks and wait for human input.
4. Pass each subagent only the compiled `prompt` for its phase — never forward raw `$ARGUMENTS` to planners.

---

## Step 1 — Identify task

Use `$ARGUMENTS` as task id (e.g. `BC-001`) or read active item from `npx cc-codeconductor openspec status`.

If a change folder exists, run `npx cc-codeconductor openspec analyze --output json` first. `--from-diff` overlays FR/SC coverage onto `acceptance` and TDD evidence onto `tests`.

---

## Step 2 — Create scorecard with auto-signals

```bash
npx cc-codeconductor scorecard create --task <id> --agent reviewer --from-diff
```

Review auto-suggested criteria (minimal diff, cc-gain). Complete remaining scores 0–3 per [`docs/agent-scorecard.md`](docs/agent-scorecard.md).

---

## Step 3 — Regression (optional)

```bash
npx cc-codeconductor scorecard regression
```

If required checks fail, **STOP** and report failures.

---

## Step 4 — Record outcome

```bash
npx cc-codeconductor scorecard record --task <id> --agent reviewer --model <model> --verdict PASS --score 2.5
```

Include `--cost` and `--tokens` when available from session metrics.

---

## Step 5 — Aggregate

```bash
npx cc-codeconductor scorecard aggregate
```

Report pass rate and average weighted score.

---

## Routing on verdict

- **PASS** — accept deliverable; update backlog if applicable
- **REVISE** — return to implementer/tester with findings
- **REJECT** — route to task-coach for re-scoping

Apply skill `evaluation`.
