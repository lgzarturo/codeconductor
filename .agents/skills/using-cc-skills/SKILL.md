---
name: using-cc-skills
description:
  Maps incoming work to the CodeConductor slash command and workflow skill.
  Use when starting a session or deciding which /cc-* command applies.
---

# Using CodeConductor skills

## Overview

Pick one slash command. Follow its skill. Invoke CLI for gates. Do not invent
a parallel process. An explicit user instruction always beats this router.

## When to Use

- Start of a session, ambiguous request, or "which /cc should I run?"

## Process — canonical commands

Three entries cover all mutating work. Everything else is a flag (mode),
not a separate command:

| Intent | Command | Skill |
| --- | --- | --- |
| Bug fix | `/cc-fix` | `testing-tdd` |
| New feature or refactor | `/cc-feature` | `openspec` + `testing-tdd` |
| Deliver a BC-xxx backlog item | `/cc-openspec` | `openspec` |
| Review a diff | `/cc-review` | `evaluation` |
| Investigate without implementing | `/cc-plan` | command only |
| New backlog item | `/cc-backlog` | `backlog` |
| Scorecard / suites | `/cc-scorecard` | `evaluation` |
| Secure a diff before review | `/cc-code-secure` | `cc-code-secure` |
| Build a plan file end to end | `/cc-build` | `testing-tdd` |

Modes (append to the canonical command, do not switch command):

| Mode | Flag | Effect |
| --- | --- | --- |
| Strict TDD cycle | `--tdd` | RED→GREEN→REFACTOR with runner evidence |
| Council review | `--council` | 3-role review (security, architect, devil) |
| Spec lock + mutation gate | `--spec-lock` | Frozen Gherkin contract, kill-rate gate |
| Disposable spike | `--spike` | Isolated worktree, not a merge candidate |

Legacy names still resolve to canonical + flag: `cc-tdd-cycle` →
`/cc-fix --tdd`, `cc-spec-mutation` → `/cc-feature --spec-lock`,
`cc-iterative` → `/cc-openspec`, `cc-prototype` → `/cc-feature --spike`,
`cc-review` keeps its command (add `--council` for the 3-role panel).

Then run the matching CLI (`openspec validate`, `code-secure scan`,
`scorecard create --from-diff`, `hook pre-tool`, `scorecard suite-run`).

## §UI-Scope

Single definition referenced by every workflow (`## UI scope`):

- Web layout, component states, feedback, motion, or a requested UI audit:
  apply skill `web-design-engineering` during intake, design,
  test/implement, and review. Framework presence alone does not activate
  it; backend-only and native mobile work are excluded.
- Concrete Jetpack Compose phone UI or a requested UI audit: apply skill
  `android-ui-design` during design, test/implement, and review. Kotlin,
  Compose, or dependency presence alone does not activate it; non-UI
  Android work stays with the general `android` skill.
- Record unavailable visual checks as pending, never as complete. Keep
  findings in the existing Review Report (contract failures in Spec Axis,
  technical issues in existing subchecks, aesthetic notes as suggestions;
  never add an axis).

## §worktree

Single definition referenced by every workflow: work directly on the
branch. Create a Git worktree only for high-risk work, medium-risk
touching 3+ files, a `--spike` run, or when the user asked for isolation.

## §Budgets

Iteration budget by risk (iterations = agent/tool loops, tokens estimated
with `prompt-metrics`):

| Risk | Max iterations | Max tokens | At 100% |
| --- | --- | --- | --- |
| low | 5 | 50k | stop, report, done or escalate |
| medium | 12 | 150k | write a handoff, escalate |
| high | 25 | 400k | write a handoff, escalate |

Rules: at 80% warn the user once. At 100% write
`.codeconductor/sessions/handoff.md` and stop — never start another
repair loop on your own. Every Completion reports iterations and tokens
spent. Mutation testing runs only on high-risk, sampled to top-risk files.

## Common Rationalizations

| Rationalization | Reality |
| --- | --- |
| I'll skip the slash and just code | Skipping the workflow without a user request is a defect. |

## Red Flags

- Two slash commands in parallel that mutate the same files
- Implementing before `openspec analyze` when a change folder is active
- A repair loop past its §Budgets row without a handoff

## Verification

- [ ] One command selected and shown to the user
- [ ] Matching skill loaded before edits
- [ ] Iteration budget stated for the task risk
