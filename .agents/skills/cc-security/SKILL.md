---
name: cc-security
description: Run the authorized defensive security workflow — domain security-* skills, authorization gate, risk-based routing, hardening, and review.
---

# security

Invoke as `$cc-security`. The user request follows the skill mention.

## Native agents and bounded context

Use the installed native `cc-<role>` agents in `.codex/agents/`; their model
and reasoning settings are authoritative. Compile the current CCEP phase and
pass only its compiled `prompt`, relevant paths, acceptance criteria and a short
handoff. Do not replay the session transcript or pass raw arguments to planners.
Start a dependent phase only after its dependencies complete. Keep the accepted
Technical Plan, test-before-implement order, receipt and review gates below.

# Defensive Security Workflow

Security objective: $ARGUMENTS

Provide the following information in $ARGUMENTS:

- What must be reviewed or hardened, and why
- Domain: a `security-*` skill id (recon, vuln-assessment, web, cloud, IR,
  hunting, GRC, …) or `web-app` / `api` / `cloud-config` /
  `dependency-supply-chain` / `secrets`
- Authorization: who authorized this work on this target, and the scope boundary
- Risk classification (`low`, `medium`, or `high`), if known
- Scope: which files, modules, repos, or environments are in and out of bounds

## User override (highest priority)

An explicit user instruction beats this workflow: "do it directly", "no
questions" or "skip X" collapses the affected gates without asking.
`--fast` in $ARGUMENTS runs the whole flow with zero STOPs and one summary.
Iteration budget by risk (see §Budgets in `using-cc-skills`): at 100%, write
a handoff and escalate — never start another repair loop on your own.

---

## Scope and authorization

This workflow performs **authorized defensive security work only**: threat
modeling, hardening, secure configuration, dependency and supply-chain review,
secret hygiene, and detection coverage.

Refuse outright and offer the defensive equivalent instead (threat model,
hardening, detection coverage, dependency audit):

- Exploit or proof-of-concept development
- Malware authoring, or malware analysis intended for reuse
- Reverse engineering aimed at bypassing a control
- Red-team playbooks
- Any unauthorized-access procedure

Scope is limited to the repository under analysis. Do not scan, probe, or
perform reconnaissance against third-party hosts.

The request to review local code or supplied artifacts is authorization for
that read-only review. Record the request and scope in the Task Card; do not ask
for a separate authorization statement or time window. Active testing and
operational changes still require the named systems and allowed actions to be
clear. Do not produce exploit payloads, malware, or attack procedures.

---

## Step 0 — CCEP Bootstrap

Command: `security` (fixed for this workflow — do not infer from user text)

1. Run: `npx cc-codeconductor ccep profile security --output json` to get the phases and their roles.
2. Run once: `npx cc-codeconductor ccep bundle --command security "$ARGUMENTS" --output json` (profile + every phase prompt in one call). Use per-phase `ccep compile` only to recompile a single phase.
3. After planner/intake JSON is available, run: `npx cc-codeconductor ccep evaluate --command security --input <planner.json> --output json`. If `stop` is true, show questions or risks and wait for human input.
4. Pass each subagent only the compiled `prompt` for its phase — never forward raw `$ARGUMENTS` to planners.
   Canonical delivery order is test-before-implement whenever both phases apply.

---

## Step 1 — Wayfinding (repo-explorer)

If `graphify-out/graph.json` exists, run `graphify query "$ARGUMENTS"` (and
`graphify path` / `graphify explain` when needed). Then spawn the native `cc-repo-explorer` agent with the compiled prompt for this phase
to map modules, conventions, and impact radius. Do not write code in this step.
Record a Repo Map artifact before intake. Load the matching `security-*` skill
for the named domain (see `.agents/skills/security-*/SKILL.md`). Keep the OWASP
`security` skill for application-security reviews.

---

## Step 2 — Task Card validation (task-coach)

Spawn the native `cc-task-coach` agent with the compiled prompt for this phase with the security objective above.

task-coach must produce a Task Card that includes:

- Objective: what must be reviewed or hardened, in one sentence
- Domain: which `security-*` skill applies, or `web-app` / `api` /
  `cloud-config` / `dependency-supply-chain` / `secrets`
- Authorization: who authorized this work on this target, and the scope boundary
- Risk classification: `low`, `medium`, or `high`
- Scope: which files or modules are likely affected

For a local read-only review, use the existing request as authorization.
If active testing or changes have missing or ambiguous authorization, ask for
the scope before proceeding. Refuse unauthorized access to third-party systems.

Redact secrets, tokens, and credentials from any evidence before it enters the
Task Card. Summarize logs; do not paste env files.

Show the Task Card. Continue a requested local read-only review when its scope
is clear and the CCEP gate permits it; do not request duplicate confirmation.
For hardening or operational changes, preserve the applicable confirmation gates.

---

## Step 3 — Route by risk

Read the risk field from the Task Card and follow the corresponding route.

### Low-risk route

Applies when: the weakness is isolated, not exploitable in the current
configuration, and no authentication, secret, or dependency boundary is
involved.

Route: `task-coach` → `tester` → `implementer`

Proceed directly to Step 4 (tests), then Step 5a.

### Medium or high-risk route

Applies when: the work touches authentication, authorization, secrets,
cryptography, trust-boundary input validation, or a dependency upgrade.

Route: `task-coach` → `architect` → `tester` → `implementer` → `reviewer`

Spawn the native `cc-architect` agent with the compiled prompt for this phase before implementation. architect must:

- Identify the weakness and the affected trust boundary
- Define the hardening approach and affected files
- Flag any regression risk to adjacent components
- Produce a Technical Plan

On **high** risk, also spawn the native `cc-security-reviewer` agent with the compiled prompt for this phase before Reviewer.

**STOP here if high-risk. Show the Technical Plan and wait for human approval
before continuing.**

---

## Step 4 — Tests (tester)

Spawn the native `cc-tester` agent with the compiled prompt for this phase for all risk levels.

tester must:

1. Write a regression test that proves the weakness exists and confirm it fails
   before any change (RED)
2. Verify that existing tests still pass
3. Produce a Coverage Summary: test added, case covered

---

## Step 5a — Implementation, low-risk (implementer)

Spawn the native `cc-implementer` agent with the compiled prompt for this phase with the Task Card.
Implementer works directly on the branch. Create a Git worktree only for high-risk work, medium-risk touching 3+ files, or when the user asked for isolation.

implementer must:

1. Apply the minimal hardening change — no unrelated changes
2. Run the suite and make the RED regression test pass
3. Produce an Implementation Summary: weakness, change applied, files changed

---

## Step 5b — Implementation, medium/high-risk (implementer)

Spawn the native `cc-implementer` agent with the compiled prompt for this phase with the approved Technical Plan and the Task Card.
Implementer works directly on the branch. Create a Git worktree only for high-risk work, medium-risk touching 3+ files, or when the user asked for isolation.

implementer must follow the plan exactly. Any deviation requires a new Technical
Plan approval. After implementation, run the full test suite. No exploit code.

---

## Step 6 — Review (Reviewer role) — medium/high-risk only

Spawn the native `cc-reviewer` agent with the compiled prompt for this phase with the diff and Task Card. The Reviewer must apply the OWASP
rules in the `security` skill.

reviewer produces a Review Report with CRITICAL / WARNING / SUGGESTION findings.
If any CRITICAL findings exist, **STOP**. Do not close the task until they are
resolved.

---

## Completion

Report: Task Card, Implementation Summary, regression test added, Review Report
(if applicable). The task is complete only when: the regression test passes, the
full suite passes, and no CRITICAL review findings remain.

## Next

Run `$cc-review` on the diff before merging.
