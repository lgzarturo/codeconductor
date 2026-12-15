# Codex Preset for CodeConductor

This preset adapts the CodeConductor multi-agent workflow for **OpenAI Codex
CLI** — the terminal-based coding agent from OpenAI.

---

## Installation

Run `npx cc-codeconductor install preset --target codex` from the project
root. See the [installation and migration guide](../../docs/guides/manual-install-codex.md)
for existing projects and verification.

## On-demand context

The shared root `AGENTS.md` selects `.codex/AGENTS.md`. Keep routing and
delivery gates there. A known skill such as `$cc-feature` opens its workflow
in `.codex/workflows/`. Consult `$using-cc-skills` in `.agents/skills/` when
choosing a workflow. Load only the selected procedure and prerequisites.

Codex discovers native contracts under `.codex/agents/cc-<role>.toml`.
Alongside the roles in the routing table, the preset includes
`cc-orchestrator`, `cc-goal-planner`, `cc-planner`, `cc-security-reviewer`
and `cc-devil`. Wait for prerequisite phases before delegating. Pass the
compiled phase prompt, Task Card, scoped paths, acceptance criteria and a
concise handoff. Native roles inherit the session's permissions.

## How to Use

Codex does not load custom slash commands from this preset. Use these natural
language trigger phrases:

| Workflow     | Trigger phrase                                    |
| ------------ | ------------------------------------------------- |
| Full feature | `Run the feature workflow for: [description]`     |
| Bug fix      | `Run the fix workflow for: [description]`         |
| Refactor     | `Run the refactor workflow for: [scope]`          |
| API contract | `Run the API contract workflow for: [change]`     |
| DB migration | `Run the database migration workflow for: [scope]` |
| Code review  | `Run a structured review of: [target]`            |
| Test plan    | `Create a test plan for: [scope]`                 |
| Task intake  | `Help me define a Task Card for: [vague request]` |
| Codebase map | `Explore the codebase and produce a Repo Map`     |

---

## Runtime Notes

- For `context_scope: isolated` tasks, start a new Codex session before
  beginning the task.
- The workflow contract remains the same as the rest of CodeConductor: Task Card
  first, then risk classification, routing, implementation, verification, and
  human review.
