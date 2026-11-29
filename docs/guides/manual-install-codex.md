# Codex installation and migration

CodeConductor installs Codex skills in `.agents/skills` and fourteen native
agents named `cc-<role>` in `.codex/agents`. A short root `AGENTS.md` selects
`.codex/AGENTS.md` for Codex sessions; Pi and Muse share that bootstrap and read
their own `.pi/AGENTS.md` and `.muse/AGENTS.md`. Installing these runners in a
different order produces the same shared entrypoint.

## Install and authenticate

Install a current Codex CLI using the [official setup guide](https://learn.chatgpt.com/docs/codex-cli).
Run `codex --version` and `codex login`, choosing the ChatGPT account or API-key
authentication supported by your account. CodeConductor does not manage login,
credentials, subscriptions, or model entitlements. Never put keys in agent or
skill instructions.

From your project root:

```sh
npx cc-codeconductor install preset --target codex
```

For a user installation add `--global`. Check `--dry-run` before reconciling an
existing installation. Local maintainers use `bun run dev` in this repository.

The installed layout is:

```text
AGENTS.md                         # conditional shared entrypoint
.codex/
  AGENTS.md                       # short Codex routing instructions
  config.toml                     # defaults, created only if absent
  agents/cc-<role>.toml            # 14 native roles
  workflows/cc-<name>.md           # bodies for shared workflow names
  prompts/v1.0.0/                 # versioned role output contracts
.agents/skills/<name>/SKILL.md     # public workflows and domain skills
```

Use `$cc-feature`, `$cc-fix`, `$cc-review`, or `$cc-openspec`. Skills keep CCEP
bootstrap, compiled phase prompts, test-before-implementation dependencies,
review gates and RDD verification. Native roles receive the current TaskCard,
relevant files and acceptance criteria; dependency results must exist before
the next phase starts. Role instructions express read-only responsibilities;
agent permissions remain bounded by the parent session's actual permissions.
CodeConductor installs no Codex hooks or MCP configuration in this preset.

## Models and customization

The default model is `gpt-6.2-sol` with `medium` effort. Native roles derive their
models from `src/presets/models/roles.yml`: demanding roles use
`gpt-6.2-astra`, implementation/testing/coordinating roles use `gpt-6.2-sol`, and
light intake/planning/exploration/docs roles use `gpt-6-luna`. See the
[dated sources and access limits](../reports/2026-11-model-sources.md).
Availability depends on your authentication and account; the installer does not
make inference calls or silently substitute unavailable models.

Existing `.codex/config.toml` is preserved, including during `--force` installs.
Personalize a role's TOML if needed; an update must report a conflict and preserve
a customized role rather than silently replacing it. There is no new model
override loader. Canonical maintainers update `roles.yml` and regenerate native
roles and workflows with `bun run render:commands`; consumer role edits remain
local customizations.

## Coexistence and migration

Codex and Antigravity share ten public `cc-*` skill names. Each shared entry is
identical and loads the workflow for the active runner from `.codex/workflows`
or `.agents/workflows`. Determine the active runner from session context: file
existence cannot distinguish runners in a shared installation. Workflow bodies
live outside skill discovery, so the selector contains one entry per name.
Pi and Muse retain their own runner contracts behind the shared root bootstrap.

Legacy `.codex/skills` files are retired only when
`.codeconductor/install-state.json` proves Codex ownership and the installed
hash still matches. Unknown or modified legacy files cause a conflict before
writes, including under `--force`. Review the reported files and preserve your
changes before retrying; do not delete a whole skill directory to clear a
warning. Installation state is evidence, not proof that a user edit is safe to
discard. Files outside verified migration candidates remain user-owned.

For manual installation copy `presets/shared/AGENTS.md` to the root (merge its
managed block), `presets/codex/AGENTS.md` to `.codex/AGENTS.md`, the complete
`presets/codex/skills/` tree to `.agents/skills/`, and Codex agents/workflows to
the corresponding `.codex` directories. Include auxiliary resources. Prefer
the CLI for migration because manual copies cannot verify ownership or hashes.

## Verify

Run `npx cc-codeconductor doctor --static` after initializing project config.
Check `/skills` or the `$` selector for `cc-feature`, then inspect `/subagents`
and the native `cc-architect` role in the installed client. Skill lists can
truncate descriptions when many skills are installed; restart the client if a
change is not visible. Native availability and model access must be checked in
the actual authenticated client; TOML parsing alone does not prove inference.

Sources checked 2026-11-28:
[OpenAI native agents](https://learn.chatgpt.com/docs/agent-configuration/subagents),
[skill discovery](https://learn.chatgpt.com/docs/build-skills), and
[AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md).
