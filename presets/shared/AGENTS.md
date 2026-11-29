<!-- CODECONDUCTOR:BEGIN managed -->

# CodeConductor entrypoint

Use the instructions for the runner active in this session. Determine the runner
from the host/session context, never from the presence of another runner's files:

- Codex: read `.codex/AGENTS.md`. Skills: `.agents/skills`; native roles: `.codex/agents/cc-<role>.toml`.
- Pi: read `.pi/AGENTS.md`. Prompt commands: `.pi/prompts`; skills: `.agents/skills`.
- Muse: read `.muse/AGENTS.md`. Skill commands: `/cc:<name>`; skills: `.agents/skills`.

Only load the active runner's instructions and the current workflow. If the host
is ambiguous, clarify the runner before executing a runner-specific workflow.
Respect accepted plans, scoped TaskCards, test-before-implementation dependencies,
CCEP bootstrap, review gates and current candidate RDD receipts. Personal
instructions outside this managed block remain in force.

<!-- CODECONDUCTOR:END managed -->
