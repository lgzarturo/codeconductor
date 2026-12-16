<!-- CODECONDUCTOR:BEGIN managed -->

# CodeConductor — Codex

{{LANGUAGE_INSTRUCTIONS}}

Use the requested `$cc-*` skill directly. If unclear, consult
`.agents/skills/using-cc-skills/SKILL.md`. Load only the selected workflow
and required skills. Use one orchestrator. Reuse verified evidence for the same
candidate across workflows. Preserve all gates, handoffs and phase dependencies.
Use native `.codex/agents/cc-<role>.toml` models. Report unavailable models.

## YAGNI

Keep changes within accepted scope.

## Stdlib-First

Prefer the standard library and existing dependencies.

For a PageSpeed audit use `$cc-pagespeed` and `pagespeed-perf`.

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

## Delivery gates

- State assumptions and success criteria. Implement only with an accepted Technical Plan.
- Preserve CCEP bootstrap and `ccep evaluate` confirmations. Validate and
  analyze active OpenSpec changes before implementation.
- Test first. Capture TDD evidence and preserve mutation gates. Require
  medium/high-risk review and security review for sensitive changes.
- Verify candidate RDD receipts for implementation, tests, review, handoff
  and delivery. Refresh affected evidence after changes.
- Keep secrets out of instructions. Publish only with authorization.

Native agents inherit session permissions. Roles provide no isolation.
This preset installs no hooks.

<!-- CODECONDUCTOR:END managed -->
