# CodeConductor

**Stop prompting. Start orchestrating.**

[![Socket Badge](https://badge.socket.dev/npm/package/cc-codeconductor/1.11.2)](https://badge.socket.dev/npm/package/cc-codeconductor/1.11.2)
[![Website](https://img.shields.io/badge/website-codeconductor.appsutiles.dev-0A66C2)](https://codeconductor.appsutiles.dev/)

CodeConductor is an open-source framework for building structured, reproducible
AI-assisted software engineering workflows.

It helps developers and teams coordinate specialized agents for planning,
implementation, testing, documentation, and review — using versioned agent
contracts, task cards, and risk-based routing.

> [!IMPORTANT]
>
> ## Current Scope
>
> Published package is **1.11.2** (current stable line: **1.11.x**). Limitations
> matrix:
> [docs/current-status.md](docs/current-status.md). This repository:
> `bun run dev …` (not `npx`) while iterating.
>
> Included in **1.7.0**: runner-captured TDD, persistent RED validation,
> OpenSpec completion fixes, shared skills, safer hooks and Claude
> installation, atomic Goal DAG claims, native delta specs, and scorecards
> that preserve unmeasured signals. See the
> [post-v1.6.1 guide](docs/post-v1.6.1.md) for the earlier commit range and
> upgrade steps.
>
> Shipped in the 1.11.x stable line:
>
> - `npx cc-codeconductor setup --target <target> --yes` — onboarding flow
> - `npx cc-codeconductor init` — detects project stack, writes
>   `.codeconductor/config.yml`, copies `council.yml` and `policy.yml` into
>   `.codeconductor/presets/`
> - `npx cc-codeconductor install council --target <opencode|claude|codex|gemini|cursor|agy|pi|all>`
> - `npx cc-codeconductor install preset --target <opencode|claude|codex|gemini|cursor|agy|pi|muse|all>`
> - `npx cc-codeconductor install lsp --target <…>`
> - `npx cc-codeconductor detect` / `status` / `version` / `doctor` / `update` /
>   `migrate`
> - `npx cc-codeconductor seo audit` / `seo llms` (SSRF-guarded fetch)
> - `npx cc-codeconductor help` / `cc-help` (distinct contracts — see breaking
>   changes below)
> - `npx cc-codeconductor ask "<problem>"` — recommends a `/cc:` slash command
> - `npx cc-codeconductor debt-harvest` (alias: `harvest`)
> - `npx cc-codeconductor ccep …` — CCEP is the canonical consumer workflow loop
>   (`parse` / `profile` / `resolve` / `compile` / `validate` / `evaluate` /
>   `consensus` / `taskcard`)
> - `npx cc-codeconductor openspec …` — OpenSpec delivery loop and backlog tool
>   (`validate` / `scan` / `plan` / `status` / `next` / `start` / `done` /
>   `block` / `archive`)
> - `npx cc-codeconductor scorecard …`
> - `npx cc-codeconductor build plan|next|done|status` — markdown plan →
>   verified tasks (implemented, unreleased; `/cc-build` after `install preset`)
> - `npx cc-codeconductor goal` / `ingest` / `product` / `orchestrate` /
>   `impact` / `verify` — Product OS (see
>   [docs/product-os.md](docs/product-os.md))
> - Slash commands after `install preset` — 25 CCEP workflows plus `/cc-ask`;
>   prefer `/cc-iterative`, `/cc-triage`, `/cc-handoff` for wayfinding;
>   `/cc-backlog` authors `BACKLOG.md`; `/cc-openspec` and `/cc-tdd-cycle`
>   for delivery and TDD
> - `/cc-pagespeed --url <url>` — PageSpeed Insights / Core Web Vitals after
>   `install preset`; `PAGESPEED_API_KEY` is optional but recommended for CrUX
>   field data (see [docs/pagespeed-usage.md](docs/pagespeed-usage.md))
> - `/cc-security` / `/cc:security` — authorized defensive security workflow
>   with domain `security-*` skills and an authorization gate
> - Stack-specific skill selection (`ts-next-drizzle`, `spring-kotlin-jpa`,
>   `laravel-tall`, `python-data-api`)
> - Council consensus: quorum, required confidence, `criticalFindingsPolicy`,
>   plus `securityVeto` / `complianceVeto`
> - 14 Conductor Agents, including `reviewer`, `security-reviewer`, and
>   `complexity-auditor`
>
> Experimental (library only, not a CLI runtime):
>
> - `runWorkflowPipeline()` — 8-phase loop in
>   `src/core/pipeline/workflow-loop.ts`
>
> What does not exist yet:
>
> - Runtime sandbox / OS-level isolation
> - Policy compiler / uniform target enforcement
> - Full stack-specific asset pruning
>
> Security note: policies are declarative. Agent execution depends on the target
> runner. `install preset --target cursor` overwrites runner command dirs;
> maintainer-only stubs (`cc-self-review`, `cc-update-preset-models`) are
> skipped so this repo can dogfood `install preset`.

## Recommended CLI flow

Start with the high-level onboarding command, then use the maintenance commands
to inspect and reconcile the installed harness:

```bash
npx cc-codeconductor setup --target claude --yes
npx cc-codeconductor status
npx cc-codeconductor version
npx cc-codeconductor doctor
npx cc-codeconductor update --check
npx cc-codeconductor migrate --dry-run
```

- `setup` detects the project, initializes the harness, installs the selected
  target, and runs `doctor`.
- `status` is the lightweight installation dashboard; `version` reports the CLI
  and project harness versions.
- `doctor` diagnoses configuration and managed files. `update` safely reconciles
  installed harness files, while `migrate` applies compatibility repairs.
- `init` and `install` remain available as lower-level primitives for automation
  and targeted installations.

---

## Why CodeConductor?

Most AI coding workflows fail because they treat the model as a developer.

CodeConductor treats models as **specialized workers** inside a controlled
engineering system. It defines:

- who plans
- who implements
- who tests
- who reviews
- when to escalate
- when to stop
- how agent contracts evolve over time

This is not a prompt collection. It is a workflow framework.

---

## Historical: v1.3.0

v1.3.0 was a **stable** release in the 1.3.x line. It retained the
v1.0.0 workflow contract baseline and adds cross-target preset fixes, centralized
skill versioning, runner parity improvements, and the contextual web design
engineering skill. Re-install presets after upgrading.

### Breaking changes vs v0.5.0

- **`help` vs `cc-help`.** `help` prints the CLI command list. Inventory of
  skills, subagents, and commands is `cc-help --target`. `help --target` no
  longer lists that inventory.
- **Canonical TaskCard.** Delivery intake is `ccep taskcard`. OpenSpec cards
  remain a phase view (`phase`, `backlogId`, `prompt`, `agent`) and are not
  collapsed into Canonical.
- **Council consensus.** Gate with `ccep consensus --input @verdicts.json` (exit
  `0`/`1`/`2` = APPROVED / REJECTED / ESCALATED). Majority requires quorum,
  explicit `confidence`, and `criticalFindingsPolicy` (default: escalate). There
  is no top-level `cc council` command.
- **OpenSpec state machine.** `start` / `done` / `block` / `archive` write
  `BACKLOG.md` and `openspec-state.json` atomically. Illegal transitions fail
  closed.
- **Schemas.** `ExecutionContext.ast.source` includes `product-graph`.
  `ReviewerOutput` finding `axis` is extended with Staff Engineer axes.
- **CCEP bootstrap.** Installed slash commands run `ccep profile` → `compile`
  (one role-scoped prompt per delegated phase) → `evaluate` before delegating
  to agents. Agent JSON must validate
  against Zod; unknown output schemas fail closed.

### Slash commands

After `install preset`, 25 CCEP workflows plus `/cc-ask` (26 total), tiered by
what they do rather than which subsystem they touch:

| Tier          | Commands                                                                                                    | Purpose                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Entry         | `/cc-ask`, `/cc-triage`, `/cc-explore`, `/cc-plan`                                                              | Recommend a next command, or record a plan memo, and stop. No source edits. |
| Delivery      | `/cc-feature`, `/cc-fix`, `/cc-refactor`, `/cc-tdd-cycle`, `/cc-api-contract`, `/cc-db-migration`, `/cc-spec-mutation`, `/cc-build` | Implement, test-before-implement where both apply. |
| Verification  | `/cc-review`, `/cc-council`, `/cc-scorecard`, `/cc-test-plan`, `/cc-security`, `/cc-code-secure`                  | Gate a diff or a decision before merge.         |
| Management    | `/cc-backlog`, `/cc-openspec`, `/cc-handoff`, `/cc-clarify`, `/cc-prototype`, `/cc-pagespeed`, `/cc-iterative`, `/cc-odd`   | Author BACKLOG.md, deliver it, or one-off ops.  |

Prefer `/cc-iterative`, `/cc-triage`, and `/cc-handoff` for wayfinding.
`/cc-ask` recommends a command from a natural-language problem; it does not
start the workflow.

### ODD adoption and escalation

ODD is opt-in until paired delivery evidence shows non-inferior acceptance,
tests, and findings with lower context than OpenSpec. Run
`bun run dev scorecard suite-run --suite odd-adoption` to keep that decision
reproducible. The [ODD adoption guide](docs/odd-adoption.md) explains route
selection, ledger-based resumption, and when to return to OpenSpec, TDD, or
Council.

### OpenSpec and TDD

OpenSpec is the delivery loop for `BACKLOG.md`:

```text
validate → scan → plan → status → next → start → done | block → archive
```

Agent phases: validate-backlog → discover → design → **test** → implement →
review. Test-before-implement is required whenever both phases apply.
`/cc-tdd-cycle` enforces Red → Green → Refactor (`tester` then `implementer`).

In the unreleased checkout, `tdd capture` runs and records RED/GREEN suites.
When `BACKLOG.md` Global requires TDD, closing a test card validates and persists
RED before implementation changes the candidate; GREEN must still match the
current candidate. `done` preserves
agent edits in `tasks.md`, and `archive` gates unchecked boxes. See
[the delivery and evidence guide](docs/post-v1.6.1.md#entrega-openspec-y-evidencia-tdd).

### Receipt-Driven Development

RDD binds local verification evidence to the exact code, tests, contracts,
lockfiles, and configuration it observed. Use `bun run dev rdd capture --task
<id>`, `bun run dev rdd verify --receipt <id>`, and `bun run dev rdd status` to
inspect that evidence. A changed candidate invalidates its receipt and requires
the affected verification to run again. RDD complements TDD and Mutation
Testing: it checks evidence freshness rather than behavioral coverage.
Run `bun run dev rdd install-hooks` in a Git repository to install preserving
pre-commit and pre-push checks; the hook runs `rdd git-check` against the latest
receipt.

### Review agents

For Codex, the shared `AGENTS.md` points to `.codex/AGENTS.md`. Invoke a known
workflow directly, for example `$cc-tdd-cycle`. When the workflow is unclear,
consult `$using-cc-skills`. Load the selected workflow and its prerequisites
on demand. Approval, testing, review and receipt gates still apply.

14 workflow role contracts ship in the preset agent sources; Codex installs them
as native `cc-<role>` TOML agents. Review path:

- `reviewer` — Review Report with CRITICAL / WARNING / SUGGESTION; CRITICAL
  blocks merge
- `security-reviewer` — dedicated security analysis; `securityVeto` overrides
  majority consensus
- `complexity-auditor` — bloat and non-native abstractions; runs before
  `reviewer` on refactor, API change, and database migration routes

The v1.0.0 contract baseline introduced `business-agent`,
`continuous-architect`, and `impact-analyst`.

### Deterministic TypeScript validation (CCEP)

CCEP is CLI + Zod, not extra prompts. Source: `src/core/ccep/` and
`src/validation/schemas.ts`.

```text
parseCommand → resolveContext → resolveWorkflowPhase → compilePrompt → validateAgentOutputBySchema
```

```bash
npx cc-codeconductor ccep parse --command review "PR #42" --output json
npx cc-codeconductor ccep profile tdd-cycle --output json
npx cc-codeconductor ccep validate --command feature --phase implement --role implementer --output json \
  '{"status":"success","confidence":0.9,"warnings":[],"artifacts":[],"next_actions":[],"filesChanged":[],"tests":{"runner":"bun test","result":"passed"}}'
npx cc-codeconductor ccep consensus --input @verdicts.json
npx cc-codeconductor ccep taskcard --command feature --input @card.json
```

`ccep validate` checks each role's JSON against the named schema
(`planner-output`, `implementer-output`, `review-report`, `technical-plan`,
`council-verdict`, …). See [docs/CCEP.md](docs/CCEP.md).

### Product OS

The stable line includes `goal` / `ingest` / `product` / `orchestrate` / `impact` /
`verify`, plus `.codeconductor/product-graph.json` and related artifacts.
Details: [docs/v1.3.0-release-notes.md](docs/v1.3.0-release-notes.md) and
[docs/product-os.md](docs/product-os.md).

### Migrate from v0.5.0

```bash
npx cc-codeconductor install preset --target=<opencode|claude|cursor|codex|gemini|agy|pi|muse> --force
```

---

## Core Concepts

| Concept            | Name in CodeConductor |
| ------------------ | --------------------- |
| Structured request | Task Card             |
| Flow decision      | Route                 |
| Specialized agent  | Conductor Agent       |
| Decision rules     | Routing Policy        |
| Versioned prompts  | Agent Contracts       |
| Reusable knowledge | Skills                |
| Evaluable output   | Deliverable           |
| Agent metrics      | Scorecard             |

---

## How It Works

```text
Task Card → Risk Classification → Routing Policy → Conductor Agent → Deliverable → Scorecard
```

1. Define the task using a structured Task Card
2. Classify risk (low / medium / high)
3. Route to the correct Conductor Agent
4. Implement with constraints
5. Validate with tests
6. Review before merge

---

## Current Support

- OpenCode, Claude, Codex, Gemini, Cursor, Agy, Pi, and Muse presets
- Claude Code-compatible preset (see
  [Claude Environment Options & Best Practices](docs/claude-env-options.md))
- Spring Boot / Kotlin workflow
- Python / Django workflow guidance
- **14 bundled workflow roles** — including `architect`, `tester`,
  `implementer`, `reviewer`, `security-reviewer`, and `complexity-auditor`
- 25 CCEP slash-command workflows plus `/cc-ask` after `install preset`
- OpenSpec delivery loop (`validate` … `archive`) with test-before-implement
- Deterministic CCEP validation (Zod schemas per agent role)
- Task Card template
- Scorecard template
- End-to-end example
- YAML-driven model configuration
- Provider-agnostic `AgentContract` abstraction with target renderers for
  Claude, OpenCode, Codex, and Agy
- Council consensus engine (`councilConsensus()`) for multi-agent governance
  with majority/unanimous algorithms, quorum, required confidence,
  `criticalFindingsPolicy`, security veto, and compliance veto
- Phase 5 runtime modules — scoped context injection, TDD history compaction,
  concise inter-agent messaging, and token budget enforcement in the compile-fix
  loop
- **Workflow Loop Core (experimental)** — 8-phase pipeline
  (`runWorkflowPipeline`) with wall-clock / files-modified / lines-changed
  guardrails and STOP gates at Design and Council Verdict (library-only; not a
  shipped CLI runtime)
- **Stack-specific presets** — `ts-next-drizzle`, `spring-kotlin-jpa`,
  `laravel-tall`, `python-data-api`
- **Specialized skills** — drizzle-schema-architect,
  tailwind-responsive-auditor, seo-analytics-injector, jpa-nplusone-detector,
  spring-auth-auditor, livewire-alpine-bridge, fastapi-pydantic-strict,
  tdd-mutation-tester, auth-token-inspector
- **Goal orchestration** — `goal` planner + `goal-state` writer feed the
  orchestrator's dependency-order delegation loop
- **Memory compression + escalation emitter** — keeps inter-agent context within
  token budget and surfaces guardrail breaches as escalation reports

---

## Supply chain

Published **1.11.2** declares two production dependencies (`package.json`
`dependencies`; same on
[npm](https://www.npmjs.com/package/cc-codeconductor)). Neither has further
npm transitive dependencies.

```mermaid
graph LR
  cc["cc-codeconductor@1.11.2"]
  zod["zod@^3.23.8"]
  yaml["yaml@^2.4.5"]
  cc --> zod
  cc --> yaml
```

Expected runtime capabilities (user-invoked CLI commands, **not** `npm
install`):

- **Network** — `seo audit` / `seo llms` (`safeFetch` with SSRF guards);
  `install lsp` binary downloads (pinned URL + SHA-256)
- **Process spawn (no shell)** — git (`scorecard`, OpenSpec, loop guards);
  `verify` / compile-check; `doctor`; `install lsp` (`tar` / `npm` / `pip`)

There are no `preinstall` / `postinstall` lifecycle scripts. Socket may still
flag network and shell **capability presence** in the published bundle; that is
expected for this CLI and is not install-time execution.

For live vulnerability scanning, dependency alerts, and runtime behavior
analysis, see
[Socket — cc-codeconductor dependencies](https://socket.dev/npm/package/cc-codeconductor/dependencies).

---

## Programmatic API

`cc-codeconductor` ships a library entry in addition to the CLI. The `bin`
commands still resolve to `dist/index.js`. Application code should import the
package root:

```ts
import {
  LoopEngine,
  runLoop,
  runVerification,
  getNextTask,
  startTask,
  completeTask,
  loopStateMachine,
  createInitialState,
} from 'cc-codeconductor';
```

Exported surface (stable for this minor):

- Orchestrator: `getReadyTasks`, `getNextTask`, `startTask`, `completeTask`,
  `goalTaskToCanonicalCard`, `buildTaskEnvelope`, `formatGoalStatus`
- Loop engine (TC3): `LoopEngine`, `runLoop`, `runLoopForProject`,
  `shouldRunAgentLoop`, `formatFeedback`
- Verification: `runVerification`, `gateTaskCompletion`, `validateEvidenceIds`
- Zod contracts: everything from `src/validation/schemas.ts`
- Domain loop: `createInitialState`, `loopStateMachine` and their types

`infrastructure/` and `*-internal` modules are not part of the public API.

```bash
bun run build   # CLI → dist/index.js, library → dist/library.js + .d.ts
```

---

## CLI Usage

### Install

```bash
# Requires Bun ≥1.0 or Node ≥20.11
bun run src/cli/main.ts --help
# or after build:
# node dist/index.js --help
```

### Commands

#### `init` — initialize CodeConductor in a project

```bash
npx cc-codeconductor init              # detect stack, write .codeconductor/config.yml
npx cc-codeconductor init --force      # overwrite existing config
npx cc-codeconductor init --global     # write to ~/.codeconductor/
npx cc-codeconductor init --dry-run    # preview without writing
npx cc-codeconductor init --locale=es  # set Spanish as the instruction language
npx cc-codeconductor init --locale=en  # set English (default)
```

On first run, `init` copies `council.yml` and `policy.yml` into
`.codeconductor/presets/` so you can customize them without touching framework
files. `install` reads from there first.

> [!IMPORTANT]
>
> **`--locale` is remembered.** Once you run `init --locale=es`, the value is
> saved to `.codeconductor/config.yml`. Every subsequent `install preset` will
> automatically use that locale — no need to repeat the flag. To change it, run
> `init --locale=en --force` or edit `defaults.locale` in your config.

#### `detect` — detect project stack

```bash
npx cc-codeconductor detect
npx cc-codeconductor detect --output json
```

Output:

```text
Detected:
  - languages: javascript, typescript
  - runtimes: node, bun
  - frameworks: ...
```

#### `install preset` — install full agent preset

```bash
npx cc-codeconductor install preset --target opencode     # project-level
npx cc-codeconductor install preset --target claude
npx cc-codeconductor install preset --target codex
npx cc-codeconductor install preset --target agy          # antigravity cli
npx cc-codeconductor install preset --target pi            # pi.dev coding agent
npx cc-codeconductor install preset --target all          # all targets

npx cc-codeconductor install preset --target claude --global   # write to ~/.claude/
npx cc-codeconductor install preset --target all --global

npx cc-codeconductor install preset --target claude --locale=es   # override locale once
npx cc-codeconductor install preset --target all --dry-run        # preview
npx cc-codeconductor install preset --target claude --force       # overwrite
```

Locale resolution order (first match wins):

1. `--locale` flag on the command line
2. `defaults.locale` in `.codeconductor/config.yml` (set by `init --locale`)
3. `en` (built-in default)

Files installed per target:

| Target     | Notable files                                                   |
| ---------- | --------------------------------------------------------------- |
| `claude`   | `.claude/CLAUDE.md`, `.claude/settings.json`, `.claude/agents/` |
| `opencode` | `.opencode/agents/`, `.opencode/commands/`, `.opencode/skills/` |
| `codex`    | root `AGENTS.md`, `.codex/AGENTS.md`, `.agents/skills/`, `.codex/agents/cc-*.toml`, `.codex/workflows/` |
| `gemini`   | root `GEMINI.md`, `.gemini/settings.json`, `.gemini/commands/` |
| `cursor`   | `.cursor/rules/`, `.cursor/commands/`, `.cursor/skills/` |
| `agy`      | `.agents/AGENTS.md`, `.agents/workflows/`, `.agents/skills/` |
| `pi`       | root `AGENTS.md`, `.pi/AGENTS.md`, `.pi/prompts/`, `.agents/skills/` |
| `muse`     | root `AGENTS.md`, `.muse/AGENTS.md`, `.muse/hooks.json`, `.agents/skills/` |

With `--global`, files are written under `~/` instead of `./`.

The Codex layout above ships in the 1.10.x line. Public invocations
remain `$cc-feature`, `$cc-review`, and the other `$cc-*` names. Codex discovers
skills in `.agents/skills` and 14 native role agents in `.codex/agents`; the
`cc-<role>` agent names are distinct from the workflow skill names. Runner-specific
workflow bodies live outside skill discovery. Shared dispatch entries choose the
active runner's workflow when Codex and Antigravity are installed together.
Codex, Pi, and Muse share a conditional root bootstrap that loads their own
instructions; the installer preserves text outside its managed block.

Authenticate with the runner's own login or supported API-key flow before using
it. Installing a preset does not authenticate a provider or grant model access.
Use the [Codex installation guide](docs/guides/manual-install-codex.md) for discovery,
subagents, and migration. Legacy Codex files migrate only when installer ownership
and the recorded content hash match; modified files remain in place with a
conflict report for manual reconciliation. Do not delete customized legacy files
or use `--force` to resolve those conflicts without reviewing them.

#### Stack-specific presets (v0.4.0)

Four stack-specific presets now ship in `presets/` and are registered in
`src/core/presets/preset-registry.ts`. Each one bundles a tuned `architect.md`
and `implementer.md` for a single stack, plus the matching specialized skills
(see below).

| Preset              | Stack                                                 | Contracts included         |
| ------------------- | ----------------------------------------------------- | -------------------------- |
| `ts-next-drizzle`   | Next.js / Astro, Tailwind, Drizzle ORM, Bun, Postgres | `architect`, `implementer` |
| `spring-kotlin-jpa` | Spring Boot, Kotlin/Java, Gradle, JPA, Hibernate      | `architect`, `implementer` |
| `laravel-tall`      | Laravel, Blade, Livewire, Alpine.js                   | `architect`, `implementer` |
| `python-data-api`   | Python, FastAPI, Django, uv                           | `architect`, `implementer` |

```ts
// Programmatic access via the registry
import { listPresets, getPreset } from 'cc-codeconductor/core/presets/preset-registry';

listPresets();
// [
//   { name: 'council',            version: '0.1.0', ... },
//   { name: 'seo-hotel',          version: '0.3.0', ... },
//   { name: 'ts-next-drizzle',    version: '0.4.0', ... },
//   { name: 'spring-kotlin-jpa',  version: '0.4.0', ... },
//   { name: 'laravel-tall',       version: '0.4.0', ... },
//   { name: 'python-data-api',    version: '0.4.0', ... },
// ]

const next = getPreset('ts-next-drizzle');
```

`init` / `detect` identifies the stack from the project and wires the matching
specialized skills onto the **generic** target workflow when you run
`install preset`. Full stack-specific asset pruning/replacement (swapping the
entire agent/command tree for a stack pack) is **not implemented yet** — the
registry and skill wiring are real; treat claims of a full stack install swap as
aspirational until that lands.

The full set of assets for a stack-specific preset is in
`presets/<preset-name>/agents/` — copy them manually if you need to apply a
preset by name.

#### `install council` — install council spec

```bash
npx cc-codeconductor install council --target opencode     # project-level
npx cc-codeconductor install council --target claude
npx cc-codeconductor install council --target codex
npx cc-codeconductor install council --target agy          # antigravity cli
npx cc-codeconductor install council --target pi            # pi.dev coding agent
npx cc-codeconductor install council --target all          # all targets

npx cc-codeconductor install council --target claude --global  # write to ~/.claude/
npx cc-codeconductor install council --target opencode --global
npx cc-codeconductor install council --target all --global

npx cc-codeconductor install council --target opencode --dry-run   # preview
npx cc-codeconductor install council --target opencode --force     # overwrite
```

#### `install lsp` — install and configure LSP servers

```bash
npx cc-codeconductor install lsp --target opencode          # auto-detect languages
npx cc-codeconductor install lsp --target all               # all AI tools
npx cc-codeconductor install lsp --target claude --lang typescript,python  # explicit languages
npx cc-codeconductor install lsp --target all --global      # global install + global configs
npx cc-codeconductor install lsp --target cursor --dry-run  # preview
npx cc-codeconductor install lsp --target all --force       # overwrite existing configs
```

Supported languages: TypeScript, PHP, Python via Pyright, Kotlin. Supported
targets: opencode, claude, codex, gemini, cursor, agy.

#### `doctor` — validate configuration

```bash
npx cc-codeconductor doctor
```

Checks config exists and is valid, reports runner directory status, validates
that `AGENTS.md` and `CLAUDE.md` do not exceed the 40KB size limit, and checks
if updates are available for installed presets, target runner configurations, or
skills.

#### `update` — smart update preset

```bash
npx cc-codeconductor update
npx cc-codeconductor update --force
npx cc-codeconductor update --dry-run
npx cc-codeconductor update --global
```

Smart updates all currently installed target presets, council configurations,
and skills (from `skills-lock.json`), preserving user edits outside managed
blocks. Also validates that `AGENTS.md` and `CLAUDE.md` do not exceed the 40KB
size limit.

#### `migrate` — repair a Claude Code settings.json

```bash
npx cc-codeconductor migrate               # ./.claude/settings.json
npx cc-codeconductor migrate --global      # ~/.claude/settings.json
npx cc-codeconductor migrate --global --dry-run
npx cc-codeconductor migrate --dry-run     # preview without writing
npx cc-codeconductor migrate --file .claude/settings.local.json
```

Converts `Write(path)` permission rules to Claude Code's `Edit(path)` syntax
and deduplicates the result. It replaces the legacy blanket `.codeconductor/**`
deny with rules for runner-owned state and evidence, so `/cc:plan` and
`/cc:handoff` can write their memos. Use `migrate` to replace the old rule
in existing settings. Install and update merge permission arrays by union.
Update the Claude preset to receive the revised `/cc:fix` workflow, which uses
`tdd capture` and one Task Card ID for RED, GREEN, and RDD.

#### `help` / `cc-help` — distinct help contracts

```bash
npx cc-codeconductor help                    # general CLI usage
npx cc-codeconductor --help                  # same general usage text
npx cc-codeconductor cc-help                 # preset inventory for active target
npx cc-codeconductor cc-help --target claude # inventory for a specific target
npx cc-codeconductor cc-help --output json   # machine-readable inventory
```

`help` prints the CLI command list. `cc-help` lists skills, subagents, commands,
and workflows for the active preset (or a specified `--target`). Reads inventory
from `presets/<target>/` in the project root.

#### `debt-harvest` — collect deferred debt items

```bash
npx cc-codeconductor debt-harvest            # scan src/ for // defer comments
npx cc-codeconductor debt-harvest --dir lib  # scan a different directory
npx cc-codeconductor harvest                 # alias
npx cc-codeconductor debt-harvest --output json
```

Scans source files for `// defer - [reason]` comments and consolidates them into
`.codeconductor/debt-ledger.md`, grouped by optional tag
(`// defer - reason --tag`). Read-only on source files; only writes the ledger.

Supported extensions: `.ts`, `.tsx`, `.js`, `.jsx`, `.go`, `.rs`, `.java`,
`.kt`, `.swift`, `.cs`, `.php`, `.scala`, `.dart`, `.c`, `.cpp`, `.h`, `.hpp`.

#### `goal` — decompose objective into task graph

```bash
npx cc-codeconductor goal "Add user authentication"
npx cc-codeconductor goal "Implement CRUD for invoices"
npx cc-codeconductor cc-goal "Add search with filters"   # alias
npx cc-codeconductor goal "Add user authentication" --output json
```

Matches the objective against built-in templates (auth, crud, search,
notification, migration) or falls back to a generic 4-task chain. Writes the
resulting task graph to `.codeconductor/current-goal.yml` with dependency
ordering. The orchestrator uses this file to delegate tasks in dependency order.

#### `ask` — recommend a slash command

```bash
npx cc-codeconductor ask "login fails on Safari"
npx cc-codeconductor ask "add invoice CRUD" --output json
```

Recommends a `/cc:` slash command from a natural-language problem. Does **not**
start the workflow; wait for human confirmation.

#### `ccep` — deterministic workflow contracts

```bash
npx cc-codeconductor ccep parse --command review "PR #42" --output json
npx cc-codeconductor ccep profile tdd-cycle --output json
npx cc-codeconductor ccep resolve --command feature "Add CRUD" --output json
npx cc-codeconductor ccep compile --command feature --phase intake --role task-coach "Add CRUD" --output json
npx cc-codeconductor ccep compile --command feature --phase intake --view prompt --record-telemetry --execution-id exec-1 --task-id task-1 --context-strategy artifact "Add CRUD" --output json
npx cc-codeconductor ccep validate --command feature --phase implement --role implementer --output json \
  --input @implementer-output.json
npx cc-codeconductor ccep evaluate --command feature --input @planner.json --output json
npx cc-codeconductor ccep consensus --input @verdicts.json
npx cc-codeconductor ccep taskcard --command feature --input @card.json
```

Subcommands: `parse` / `profile` / `resolve` / `compile` / `validate` /
`evaluate` / `consensus` / `taskcard`. `validate` checks agent JSON against the
Zod schema for that role. `consensus` exit codes: `0` APPROVED, `1` REJECTED,
`2` ESCALATED. Full protocol: [docs/CCEP.md](docs/CCEP.md).

`compile --view prompt|layers|full` controls the returned representation;
`full` remains the default. `--record-telemetry` appends local compilation
sizes and timing to `.codeconductor/events.jsonl`; unavailable provider and
token metrics are recorded as `unknown`. `--execution-id`, `--task-id`, and
`--context-strategy` add correlation metadata when recording telemetry.

#### `openspec` — backlog delivery loop

```bash
npx cc-codeconductor openspec validate
npx cc-codeconductor openspec scan
npx cc-codeconductor openspec plan BC-001
npx cc-codeconductor openspec analyze --output json
npx cc-codeconductor openspec status
npx cc-codeconductor openspec next
npx cc-codeconductor openspec start BC-001-discover
npx cc-codeconductor openspec done BC-001-discover
npx cc-codeconductor openspec block BC-001-implement --reason "waiting on design"
npx cc-codeconductor openspec unblock BC-001-implement
npx cc-codeconductor openspec archive BC-001
npx cc-codeconductor odd read delivery-001
npx cc-codeconductor odd handoff --id delivery-001 --output json
```

Subcommands: `validate` / `scan` / `plan` / `analyze` / `status` / `next` /
`start` / `done` / `block` / `unblock` / `archive`, plus implemented, unreleased
`sync` / `verify` gates. `analyze` is read-only coverage
(FR/SC → tasks → tests). Planned changes use capability-scoped delta specs;
archive synchronizes validated deltas into durable specs before filing the
change. Illegal status transitions fail closed. See
[docs/SDD.md](docs/SDD.md) and the OpenSpec skill.

`odd handoff` derives a compact envelope from the Delivery Ledger and current
workspace state. It contains the task, scope, evidence, changed paths, and next
action; it does not return the ledger body or a conversation transcript.

#### Product OS — `ingest` / `product` / `orchestrate` / `impact` / `verify`

```bash
npx cc-codeconductor ingest
npx cc-codeconductor product graph
npx cc-codeconductor orchestrate status
npx cc-codeconductor impact --files src/cli/router.ts
npx cc-codeconductor verify --task TC-001
```

Builds and queries the product graph in `.codeconductor/`. Details:
[docs/product-os.md](docs/product-os.md).

### Global options

| Flag            | Description                                        |
| --------------- | -------------------------------------------------- |
| `--force`       | Overwrite existing files                           |
| `--dry-run`     | Preview actions without writing                    |
| `--global`      | Target home directory instead of project           |
| `--output json` | Machine-readable JSON output                       |
| `--locale=en`   | Agent instruction language: `en` (default) or `es` |

### Config directory

`init` creates `.codeconductor/`:

```text
.codeconductor/
├── config.yml          # project settings, target, locale, preset versions
└── presets/
    ├── council.yml     # customizable copy of the council preset
    └── policy.yml      # customizable copy of policy rules
```

Key fields in `config.yml`:

```yaml
defaults:
  target: opencode     # default runner for install/update
  locale: es           # instruction language injected into agent files
```

Edit `.codeconductor/presets/council.yml` to add, remove, or reconfigure agents
before running `install`.

#### Model Configuration

The canonical role assignments live in `src/presets/models/roles.yml` for all
eight runners. Per-target YAML files identify the runner; OpenCode also declares
its permission override. Generated agents resolve these assignments during
installation:

```text
src/presets/models/
├── roles.yml       # role → model assignments for all eight runners
├── opencode.yml    # target identity and permission override
├── claude.yml      # target identity
├── codex.yml       # target identity
└── ...             # agy, cursor, gemini, muse, pi
```

Agent template files contain placeholders replaced during `install`:

| Placeholder                 | Description                                   |
| --------------------------- | --------------------------------------------- |
| `{{MODEL_CLAUDE}}`          | Model for the Claude provider                 |
| `{{MODEL_OPENCODE}}`        | Model for the OpenCode provider               |
| `{{MODEL_CODEX}}`           | Model for the Codex provider                  |
| `{{LANGUAGE_INSTRUCTIONS}}` | Locale-aware instruction injected by `locale` |

Maintainers change `roles.yml` and regenerate the affected artifacts. The loader
does not read arbitrary per-project model override files; do not add role
assignments to a target YAML expecting them to override the canonical table.
Existing personal runner settings are preserved by normal installation/update;
review generated agent changes before opting into a forced replacement.
Model availability depends on runner, authentication, account, and provider.
The [model source record](docs/reports/2026-11-model-sources.md) records slugs,
verification dates, and access limitations; automated tests do not call inference
or live catalogs.

#### Instruction Language (`--locale`)

Agent markdown files (`CLAUDE.md`, `AGENTS.md`, `README.md`) include a
`{{LANGUAGE_INSTRUCTIONS}}` placeholder that is replaced at install time based
on the active locale:

| Locale | Injected instruction                                                                                                                                                                                    |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `en`   | _Prose/docs/code comments: be terse and direct. Prefer concrete nouns over abstract ones. Omit filler phrases. One idea per sentence._                                                                  |
| `es`   | _Spanish prose/docs/reports/Markdown: preserve natural Spanish orthography, including accents, `ñ`, `¿`, `¡`, and normal Unicode. The ASCII-only editing preference does not apply to these artifacts._ |

The locale is **sticky**: set it once with `init --locale=es` and every
subsequent `install preset` will use it automatically. Override per-run with
`install preset --locale=en`.

```bash
# One-time setup
npx cc-codeconductor init --locale=es

# All future installs use Spanish automatically
npx cc-codeconductor install preset --target=claude
npx cc-codeconductor install preset --target=all --global

# Override just this run
npx cc-codeconductor install preset --target=claude --locale=en

# Change the saved locale
npx cc-codeconductor init --locale=en --force
```

---

## Repository Structure

```text
codeconductor/
├── README.md
├── LICENSE
├── CHANGELOG.md
├── ROADMAP.md
├── SECURITY.md
├── policy.yml              ← declarative policy model
│
├── src/                    ← CLI source (TypeScript + Bun)
│   ├── cli/                ← entry point, router, error codes
│   ├── commands/           ← init, detect, install, ccep, openspec, …
│   ├── core/               ← config, detection, filesystem, presets, goal
│   │   ├── ccep/           ← CCEP parse/profile/validate/evaluate
│   │   ├── openspec/       ← backlog loop and state machine
│   │   ├── product/        ← Product OS ingest and console
│   │   ├── context/        ← scoped context injection (Phase 5)
│   │   ├── compaction/     ← TDD history compaction hook (Phase 5)
│   │   ├── messages/       ← concise inter-agent formatter (Phase 5)
│   │   └── loop/           ← compile-fix loop controller (Phase 5)
│   ├── adapters/           ← per-target generators (opencode, claude, codex,
│   │                         cursor, gemini, agy, pi)
│   ├── domain/council/     ← council spec, agent, contract
│   ├── domain/loop/        ← loop state machine
│   ├── validation/         ← Zod schemas
│   ├── utils/              ← Result type, logger, invariant
│   └── presets/council/    ← bundled council.yml preset
│
├── test/                     ← bun test suite
│   ├── cli.test.ts
│   ├── presets/              ← parity tests (frontmatter, slash, drift)
│   └── fixtures/           ← bun, node, django, spring projects
│
├── docs/
│   ├── cc-commands.md        ← CLI reference
│   ├── CCEP.md / SDD.md      ← protocol + delivery loop
│   ├── harness-spec.md       ← CCHS v1 target contract
│   ├── current-status.md     ← shipped/planned matrix
│   ├── architecture.md / security-model.md / cli-contract.md
│   ├── policy-schema.md / routing-policy.md / agent-scorecard.md
│   ├── concepts/ / cli/ / guides/ / stacks/
│
├── presets/                ← runner presets (agents, commands, skills)
│   ├── opencode/ / claude/ / codex/ / cursor/
│   ├── gemini/ / agy/ / pi/ / muse/
│   ├── ts-next-drizzle/ / spring-kotlin-jpa /
│   ├── laravel-tall/ / python-data-api/ / seo-hotel/
│   └── shared/ / templates/
│
├── skills/                 ← canonical skill sources (synced per target)
│
└── examples/
    ├── spring-boot-kotlin/
    └── python-django-postgresql/
```

---

## Roadmap

Published package: **1.11.x (current stable: 1.11.2)**. Remaining gaps (sandbox, policy compiler, full
stack-specific asset pruning): [docs/current-status.md](docs/current-status.md).
Release history: [CHANGELOG.md](CHANGELOG.md).

See [ROADMAP.md](ROADMAP.md) for historical notes.

---

## Contributing

Dependabot checks GitHub Actions and Bun weekly. CI cancels superseded runs
for the same pull request. Portability and metrics jobs have 10 minutes each,
and the test job has 20. Manual benchmarks keep their own spending controls.

CI compares `presets/codex/AGENTS.md` with the PR base in UTF-8 bytes after
normalizing CRLF to LF. Growth above 10% requires a new `- Context-budget:`
line in `CHANGELOG.md` explaining the need (at least 20 non-whitespace
characters). The installed default bootstrap must still fit 2,400 bytes.
One orchestrator coordinates the workflows and reuses verified evidence
only while the candidate and verification requirements match.

Install dependencies with `bun install --frozen-lockfile` to match CI.
The portability jobs use Node.js 24. The package's supported Node.js range
is defined separately in `package.json`. Run `bun run typecheck` and
`bun test test/unit/validation` when changing the Zod 4 schemas.

See [CONTRIBUTING.md](CONTRIBUTING.md).

---

## License

MIT — see [LICENSE](LICENSE).
