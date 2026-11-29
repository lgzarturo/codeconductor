<!-- CODECONDUCTOR:BEGIN managed -->

# CodeConductor — Codex

{{LANGUAGE_INSTRUCTIONS}}

Use `$cc-*` workflows discovered from `.agents/skills/`. Start with
`.agents/skills/using-cc-skills/SKILL.md` to select the workflow, then read its
instructions. Native role contracts live in `.codex/agents/cc-<role>.toml`;
Codex discovers these files automatically. Spawn the named native agent with
only its compiled phase prompt, Task Card, scoped paths, acceptance criteria,
and a concise handoff. Wait for prerequisite phases before delegating.

## YAGNI

Implement only the accepted scope; do not add speculative features or abstractions.

## Stdlib-First

Prefer the standard library and existing dependencies.

For a PageSpeed audit use `$cc-pagespeed` and its `pagespeed-perf` skill.

## Routing

| Task | Native role order |
| --- | --- |
| Feature | `cc-architect` → `cc-tester` → `cc-implementer` → `cc-reviewer` |
| Bug fix, low risk | `cc-tester` → `cc-implementer` |
| Bug fix, medium/high risk | `cc-task-coach` → `cc-tester` → `cc-implementer` → `cc-reviewer` |
| Refactor, low risk | `cc-implementer` |
| Refactor, medium/high risk | `cc-architect` → `cc-implementer` → `cc-complexity-auditor` → `cc-reviewer` |
| API change | `cc-architect` → `cc-implementer` → `cc-complexity-auditor` → `cc-reviewer` |
| Migration | `cc-architect` → `cc-tester` → `cc-implementer` → `cc-complexity-auditor` → `cc-reviewer` |
| Tests / docs / exploration | `cc-tester` / `cc-docs` / `cc-repo-explorer` |
| DDD→SDD→TDD | `cc-contract-builder` → `cc-architect` → `cc-tester` → `cc-implementer` → `cc-reviewer` |

The other available roles are `cc-orchestrator`, `cc-goal-planner`, `cc-planner`,
`cc-security-reviewer`, and `cc-devil`. Models come from the installed agent
files; report unavailable models instead of selecting a silent fallback.

## Delivery gates

- State assumptions and success criteria; keep changes within accepted scope.
- Require an accepted Technical Plan before implementation.
- Preserve CCEP bootstrap and `ccep evaluate` confirmation gates.
- For active OpenSpec changes, validate and analyze before implementation.
- Preserve test-before-implementation order, captured TDD evidence and mutation
  gates. Medium/high-risk changes require review.
- Verify the current RDD receipt for implementation, testing, review, handoff,
  and delivery decisions; refresh affected evidence when the candidate changes.
- Prefer standard-library solutions and make only the required changes.
- Do not store secrets in agent instructions or publish without authorization.

Native agents inherit the parent session's permissions. Role instructions
express behavior; their files do not establish a separate sandbox boundary.
Hooks are not installed by this preset.

<!-- CODECONDUCTOR:END managed -->
