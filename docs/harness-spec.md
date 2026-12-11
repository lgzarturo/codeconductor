# CodeConductor Harness Spec (CCHS v1)

The contract every preset target (agy, claude, codex, cursor, gemini, muse,
opencode, pi, and any future target) must satisfy to ship skills, slash commands, and
agent prompts through CodeConductor. It exists so a new target can be added by
declaring how it differs from this baseline, instead of re-deriving frontmatter
and invocation conventions from scratch.

This document describes what is enforced today and validated by tests. Where a
section describes something not yet implemented, it says so explicitly —
CCHS v1 is a live spec, not a changelog of a single migration.

## Post-v1.6.1 maintenance

BC-026 consolidates 14 additional stack/workflow skills under `skills/` and
`src/presets/shared-skills.yml`. Edit the canonical source and run
`bun run sync:skills`; keep target-specific copies outside that manifest
independently maintained. This is source consolidation, not the addition of
14 new workflows. The [post-v1.6.1 guide](post-v1.6.1.md) lists the skills and
documents the unreleased installation, hook, and evidence changes.

BC-038 extends shared-skill synchronization and drift checking to auxiliary
resources. The canonical directory includes the referenced `references/`,
`scripts/`, and `examples/` files; copying only `SKILL.md` is insufficient.
Targets excluded from the manifest retain their variants. Synchronization does
not prune user-owned files. `testing-strategy` is a compatibility alias for
`spring-boot-testing-strategy`; both public names remain resolvable.

Consumer skill/command/hook guidance uses `npx cc-codeconductor`. Development
of this repository uses `bun run dev`. Generated skills must preserve that
distinction; `test/unit/presets/consumer-cli-invocation.test.ts` checks it.

## 1. Skill frontmatter

Enforced by `SkillFrontmatterSchema` (`src/validation/schemas.ts`) and
`parseSkillFrontmatter` (`src/core/presets/skill-frontmatter.ts`). Validated
for every shipped `SKILL.md` by `test/presets/frontmatter-parity.test.ts` and,
for a project's own installed skills, by `cc doctor`.

```yaml
---
name: python # required. kebab-case, matches the skill's directory name
description: >- # required, <=1024 chars. WHAT it does + WHEN to use it.
  Python development best practices: clean code, type hints, decorators.
  Use when writing or reviewing Python code anywhere in the project.
---
```

Two frontmatter shapes currently coexist and both validate:

- **Bare** — `{name, description}`. Used by most `cc-*` and `security-*`
  skills, where `name` is the kebab-case identifier.
- **Extended** — `{id, name, description, license, metadata, ...}`.
  Used by language/stack skills, where `name` is a human-readable title and
  `id` is the kebab-case identifier (`skillIdentifier()` returns `id` when
  present, `name` otherwise).

Versions are centralized in `skills-registry.json`; do not add a top-level
`version` to a skill's frontmatter.

Extra fields are accepted (the schema is `.passthrough()`) but not required —
normalizing every skill onto one shape is a larger migration than this schema
exists to gate; see "Deferred" below.

**Description rule:** it should contain an explicit trigger — "Use when…" /
"Trigger:" / "when to use". A description that only states what the skill is
never auto-triggers on the model's own initiative. `hasTriggerLanguage()`
checks for this pattern; it is not yet a hard schema failure (many existing
skills predate the rule) but new skills should follow it.

## 2. Command frontmatter

Enforced by `CommandFrontmatterSchema` and `parseCommandFrontmatter`
(same two files as above). Validated across every `WORKFLOW_COMMAND` by
`test/presets/slash-parity.test.ts` for 6 targets: the 4 Markdown-based
ones (cursor, claude, opencode, agy) plus gemini (TOML) and codex
(skills/workflows).

```yaml
---
description: Run the full feature workflow — task validation, design, implementation, tests, review, docs.
argument-hint: <feature description> # optional
allowed-tools: Read, Grep, Glob, Bash, Task # optional
model: sonnet # optional
disable-model-invocation: true # optional — true = user-invokable only
---
```

Only `description` is required today; every shipped command file currently
uses only that field. The other four are part of the standard and validate
when present — adding them to existing commands is an opt-in follow-up this
schema does not force.

Argument placeholder: `$ARGUMENTS` in the canonical Markdown source
(claude/cursor/opencode/agy). The generator (`scripts/render-agent-commands.ts`)
translates it to `{{args}}` for Gemini's TOML `prompt` field. Codex workflow
entries ship as `SKILL.md` with YAML frontmatter validated by the skill schema
above. Gemini commands ship as `.toml` with a `description = "..."` key.

## 3. Cross-target invocation syntax

Three spellings exist for the same logical command, one per target family —
`formatCcCommand()` / `surfaceForRunner()` in
`src/core/presets/command-invocation.ts` is the single place that knows the
mapping:

| Family | Spelling | Targets |
| --- | --- | --- |
| Colon | `/cc:feature` | claude, cursor, gemini, muse |
| Hyphen | `/cc-feature` | opencode, agy, pi |
| Dollar | `$cc-feature` | codex |

A command's own body must recommend *other* commands using its **own**
target's spelling — a Codex skill telling the user to run `/cc:review` points
at a command that doesn't exist on that runner. This is what
`test/presets/ask-parity.test.ts` and the "Next command spelling" checks in
`slash-parity.test.ts` guard against.

## 4. Target capability matrix

`src/presets/targets/<target>.yml`, one per target, validated by
`TargetCapabilitiesSchema` and loaded by `loadTargetCapabilities()`
(`src/core/presets/manifest-loader.ts`), checked by `cc doctor` and by
`test/unit/core/presets/target-capabilities.test.ts`:

```yaml
target: gemini
invocation: colon # colon | hyphen | dollar — must match surfaceForRunner()
commandFormat: toml # markdown | toml | skill
contextFile: GEMINI.md
subagentInvocationStyle: adopt-role # task-tool | adopt-role | invoke-with-context
capabilities:
  subagents: true
  hooks: false
  mcp: true
  council: true
```

`capabilities` describes what CodeConductor's **own preset** installs/manages
for that target, not the underlying tool's full native feature set — Cursor
supports MCP natively, for instance, but CodeConductor's cursor preset ships
no MCP config, so `mcp: false` here.

`subagentInvocationStyle` drives invocation generation in
`scripts/render-agent-commands.ts`. Cursor and Claude retain their Task tool
spelling. Gemini adopts a role with its context file. Codex uses native
`cc-<role>` subagents, generated as TOML files under `.codex/agents`, with the
role model resolved from the canonical table. Pass only the compiled phase
prompt, relevant paths, acceptance criteria, and preceding phase handoff.
Dependent phases wait for their prerequisite deliverables; tester precedes
implementer wherever both apply.

Codex public `$cc-*` skill entries install in `.agents/skills`. The ten names
shared with Antigravity use a runner dispatcher; runner-specific bodies remain
in `.codex/workflows` or `.agents/workflows`, outside skill discovery. A common
root `AGENTS.md` managed block conditionally loads `.codex/AGENTS.md`,
`.pi/AGENTS.md`, or `.muse/AGENTS.md`; detailed role contracts live in their agent
files. The shared bootstrap must not change with install order. Legacy migration
requires installer ownership and an unchanged recorded hash; modified files are
preserved and reported. Codex hooks are not installed by this modernization.

**What this matrix does not do**: drive a full single-source rewrite of
command *prose* across cursor/claude/opencode/agy. Diffing all 24 commands
across those 4 targets found real, deliberate content differences beyond
invocation style — Claude's `refactor` command has an entire extra
Blast Radius Assessment step (~135 lines) Cursor's doesn't; OpenCode's
"Invoke `X` with `<context>`" phrasing carries per-step context Cursor's
"via the Task tool" form doesn't state. Forcing these through one template
would either silently drop real content or require a conditional-block
templating language — out of scope here. Those 4 targets' command bodies
stay hand-maintained; the matrix's job is mechanical rewrites of boilerplate
(Task tool phrasing) and validation (catching a target that ships text
inconsistent with its own declared style), not merging genuinely divergent
authored content.

## 5. Versioning

Skill versioning has moved from the extended frontmatter's `version` field to a
centralized `skills-registry.json` at the repo root (sibling to `skills-lock.json`,
which tracks third-party skill hashes). The registry is the single source of
skill version truth, validated by `SkillsRegistrySchema` (`src/validation/schemas.ts`)
and loaded/cached by `getLatestSkillVersion()` in `src/core/presets/update-checker.ts`.

**Schema:**

```json
{
  "version": 1,
  "skills": {
    "skill-id": { "version": "1.0.0" }
  }
}
```

**Migration:**

The one-time `scripts/migrate-skill-versions.ts` (idempotent, wired into CI) extracted
the `version` field from 280 extended-shape `SKILL.md` files (249 under `presets/*/skills/`
and 31 under `skills/`) and populated the registry. The script preserves exact byte
offsets and line-ending style (CRLF or LF) when removing the frontmatter field.

**What changed in SKILL.md:**

- `version` field removed from extended frontmatter across all 280 files.
- `id` field deliberately retained — it is not a duplicate of `name`; `skillIdentifier()`
  returns `id` when present (kebab-case identifier) or falls back to `name` for bare-shape
  skills where `id` does not exist.

**Validation:**

`cc doctor` validates the registry against `SkillsRegistrySchema` and reports skill count
on success or detailed validation errors on failure.

## Adding a new target

1. Confirm its command format (Markdown+frontmatter, TOML, or something else)
   and pick the invocation spelling family from §3 — reuse an existing one
   unless the target genuinely can't.
1b. Add `src/presets/targets/<target>.yml` (§4) — this is what
    `render-agent-commands.ts` needs to know whether to rewrite Task-tool
    phrasing for it, and it's what `cc doctor` and
    `target-capabilities.test.ts` validate against.
2. Add a manifest under `src/presets/manifests/<target>.yml` following an
   existing one as a template.
3. If the target supports council, add a `<target>-council-generator.ts` +
   `<target>-installer.ts` under `src/adapters/<target>/` (see
   `agy-council-generator.ts` for the Markdown-shaped reference,
   `codex-council-generator.ts` for the TOML-shaped one) and wire it into the
   target switch in `src/commands/install.command.ts`.
4. Run `bun run render:commands` if the target derives its commands from the
   cursor source (see `scripts/render-agent-commands.ts`), then
   `bun run check:drift` to confirm the derivation is complete.
5. Add the target to `test/presets/slash-parity.test.ts`'s `TARGETS` array and
   to `RUNNER_TARGETS`/`INDIVIDUAL_TARGETS` in
   `src/core/runner/runner-target.ts`.
