---
name: cc-iterative
description: Run the advanced iterative workflow — Wayfinding AST discovery, Relentless Grilling, contract and spec design, TDD, council review, and docs.
---

# iterative

Invoke as `$cc-iterative`. The user request follows the skill mention.

## Native agents and bounded context

Use the installed native `cc-<role>` agents in `.codex/agents/`; their model
and reasoning settings are authoritative. Compile the current CCEP phase and
pass only its compiled `prompt`, relevant paths, acceptance criteria and a short
handoff. Do not replay the session transcript or pass raw arguments to planners.
Start a dependent phase only after its dependencies complete. Keep the accepted
Technical Plan, test-before-implement order, receipt and review gates below.

# Advanced Iterative Workflow

Iterative request: $ARGUMENTS

## User override (highest priority)

An explicit user instruction beats this workflow: "do it directly", "no
questions" or "skip X" collapses the affected gates without asking.
`--fast` in $ARGUMENTS runs the whole flow with zero STOPs and one summary.
Iteration budget by risk (see §Budgets in `using-cc-skills`): at 100%, write
a handoff and escalate — never start another repair loop on your own.

---

## Step 0 — CCEP Bootstrap

Command: `iterative` (fixed for this workflow — do not infer from user text)

1. Run: `npx cc-codeconductor ccep profile iterative --output json` to get the phases and their roles.
2. Run once: `npx cc-codeconductor ccep bundle --command iterative "$ARGUMENTS" --output json` (profile + every phase prompt in one call). Use per-phase `ccep compile` only to recompile a single phase.
3. After planner/intake JSON is available, run: `npx cc-codeconductor ccep evaluate --command iterative --input <planner.json> --output json`. If `stop` is true, show questions or risks and wait for human input.
4. Pass each subagent only the compiled `prompt` for its phase — never forward raw `$ARGUMENTS` to planners.
   Canonical delivery order is test-before-implement whenever both phases apply.

---

## Step 0b — OpenSpec quality gates

If `openspec status` reports an active change folder:

1. Run: `npx cc-codeconductor openspec validate --output json`
2. Run: `npx cc-codeconductor openspec analyze --output json`
3. If analyze `stop` is true or any finding is CRITICAL, stop. Do not delegate to implementer.
4. Next command spelling on this runner: `$cc-iterative`

Run the CLI as `npx cc-codeconductor <same argv>`.

---


## Step 1 — Wayfinding (repo-explorer)

If `graphify-out/graph.json` exists, run `graphify query "$ARGUMENTS"` (and
`graphify path` / `graphify explain` when two modules or one concept need a
scoped subgraph). Then spawn the native `cc-repo-explorer` agent with the compiled prompt for this phase
with that graph output.

repo-explorer maps directory trees, conventions, god nodes, and affected
modules. Do not write code in this step. Write a short phase handoff (scope,
files, open questions) before the next phase — do not chain agents on unspoken
context.

---

## Step 2 — Relentless Grilling & Task Card (task-coach)

Spawn the native `cc-task-coach` agent with the compiled prompt for this phase.

Produce a complete Task Card. The Task Card is ready when it contains: title,
type, risk classification, scope, context, acceptance criteria, and
constraints, and every assumption behind it has survived one grilling
question (Grilling protocol).

If any field is missing or ambiguous, ask one clarifying question at a time and
wait for the answer. Do not proceed with an incomplete Task Card.

Show the completed Task Card and continue: low/medium-risk uses a single approval gate after the Technical Plan (the ConfirmationGate still halts on unresolved grilling questions). High-risk stops here.

---

## Step 3 — Contract & Technical Plan (contract-builder & architect)

Spawn the native `cc-contract-builder` agent with the compiled prompt for this phase; after it completes, spawn the native `cc-architect` agent with the compiled prompt for this phase.

1. Define API contracts, JSON Schemas, or TypeScript interfaces.
2. Formulate the Technical Plan (chosen approach, affected files, trade-offs).
3. Apply YAGNI, Simplicity First, and Stdlib-First.

**STOP here. Show the Technical Plan and wait for explicit human approval. Do
not proceed to tests until the plan is approved.**

---

## Step 4 — Test coverage (Tester role)

Spawn the native `cc-tester` agent with the compiled prompt for this phase.

1. Write or extend failing tests for the new behavior before implementation (RED).
2. Ensure all acceptance criteria from the Task Card have at least one test.
3. Produce a Test Report: test files added or modified, cases covered.

---

## Step 5 — Implementation (Implementer role)

Spawn the native `cc-implementer` agent with the compiled prompt for this phase.

Use the approved Technical Plan, contracts, and the failing tests.
Implementer works directly on the branch. Create a Git worktree only for high-risk work, medium-risk touching 3+ files, or when the user asked for isolation.

1. Read the Technical Plan before touching any file.
2. Apply the minimal diff — only what the plan specifies.
3. Run the project test suite and make the previously written failing tests pass.
4. If tests fail, run up to 3 repair cycles (`implementer` → `tester`).
5. Produce an Implementation Summary: what changed, which files, how to verify
   locally.

---

## Step 6 — Multi-Perspective Council Review

Invoke the `council` skill on the generated diff (`council-review` phase).

The council evaluates Security, Architecture, and Devil only (Product, Delivery, and DataOps join for high-risk changes). `security-reviewer` may set `securityVeto: true`; that REJECTED verdict
overrides majority consensus.

If ANY agent votes CRITICAL:
- The Review Report status is **BLOCKED**.
- Return to Step 5 with the feedback.

If APPROVED (no CRITICAL findings), continue.

---

## Step 7 — Documentation (Docs role)

Spawn the native `cc-docs` agent with the compiled prompt for this phase when a public API, public module,
or user-visible behavior changed.

Update: README (if applicable), OpenAPI spec (if applicable), CHANGELOG
(always when implementation changed), ADR (if an architectural decision was
made).

If `graphify-out/` is in use, run `graphify update .` (AST-only).

---

## Completion

The iterative workflow is complete only when: all tests pass, the council
approves the spec and the diff, no CRITICAL findings remain, and documentation
and the knowledge graph reflect the implemented behavior.
