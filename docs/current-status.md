# Current Product Status

This file is the canonical shipped/planned matrix for the repository.

**Published package version:** `1.11.2` — current stable line: `1.11.x` (from
`package.json`)

Code present in the repository but assigned to a later release is
**implemented, unreleased**. A release-note filename or historical roadmap
entry does not by itself mean that version was published.

| Capability                                                                                                 | Repository status                     | Available in stable 1.11.x |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------- |
| Core CLI (`setup`, `init`, `detect`, `install`, `version`, `status`, `doctor`, `update`, `migrate`)          | shipped                               | yes                       |
| Preset and council installation (8 targets: agy, claude, codex, cursor, gemini, muse, opencode, pi)        | shipped                               | partial (muse preset in 1.7.0; council N/A on muse) |
| ODD loop (`odd create/read/reconcile` + `odd handoff` envelope)                                          | shipped                               | yes                       |
| OpenSpec `sync` / `verify` gates                                                                        | shipped                               | yes                       |
| SEO audit / `llms.txt` commands                                                                            | shipped                               | yes                       |
| Scorecard and outcome evaluation                                                                           | shipped                               | yes                       |
| Harness ablation (leave-one-out catalog + experiment + report)                                             | shipped                               | yes                       |
| CCEP parse/profile/resolve/compile/validate/evaluate/consensus/taskcard                                    | shipped                               | yes                       |
| OpenSpec loop (`validate/scan/plan/status/next/start/done/block/archive` + `/cc-backlog` + `/cc-openspec`) | shipped                               | yes                       |
| Product graph, impact, orchestrate, verify                                                                 | shipped                               | yes                       |
| Goal DAG planning/runtime                                                                                  | shipped                               | yes                       |
| Markdown build loop (`build plan/next/done` + `/cc-build`)                                                 | implemented, unreleased               | no                         |
| 8-phase `runWorkflowPipeline`                                                                              | experimental library API              | no CLI runtime            |
| Stack-specific skill selection                                                                             | shipped                               | yes                       |
| Full stack-specific asset pruning/replacement                                                              | planned                               | no                        |
| Kotlin LSP binary download                                                                                 | disabled pending pinned URL + SHA-256 | no                        |
| Policy compiler / uniform target enforcement                                                               | planned                               | no                        |

## November modernization (BC-029, BC-036–BC-039)

These changes landed before the 1.10.x bumps and are in the 1.10.x tree.
CHANGELOG sections for 1.9.0–1.10.1 are still pending, so release history
lives in git history until those are written. Verification and remaining
findings are recorded per delivery rather than inferred from this inventory.

| Capability | Repository status | In 1.10.x tree |
| --- | --- | --- |
| Router tests close their own stdin; inherited-pipe regression preserves hook EOF payload handling | shipped | yes |
| Canonical model assignments for eight runners, with dated source/access record | shipped | yes |
| Codex `.agents/skills` discovery and 14 native `.codex/agents/cc-*.toml` roles | shipped | yes |
| Conditional Codex/Pi/Muse root bootstrap and Codex/Antigravity workflow dispatch | shipped | yes |
| Legacy Codex migration conditioned on ownership and hash; user edits reported as conflicts | shipped | yes |
| Canonical auxiliary skill resources, resource drift checks, and testing-strategy compatibility alias | shipped | yes |
| Semantic guidance review of 97 public skill names, with explicit followup findings | documented; runtime certification excluded | yes |

See the [Codex guide](guides/manual-install-codex.md),
[model sources](reports/2026-11-model-sources.md), and
[skill review register](reports/2026-11-skills-semantic-audit.md).
Codex hooks remain a followup; capability declarations describe what this preset
installs, not every native capability of the runner. Model catalog access and
successful installation do not prove account-specific inference access. Gemini
API key/Vertex availability and OAuth Code Assist verification are tracked
separately in the model source record.

## Changes after v1.6.1

The [post-v1.6.1 guide](post-v1.6.1.md) covers `v1.6.1..3e5a553`.
Those additions shipped in **1.7.0** (npm `cc-codeconductor@1.7.0`).

| Capability or adjustment | Repository status | Available in published 1.7.0 |
| --- | --- | --- |
| Node-compatible compile/TDD execution; read-only `openspec next` | shipped | yes |
| `tdd capture`; persisted RED validation; separate RED/GREEN gates | shipped | yes |
| Preserve `tasks.md` edits, mark acceptance by card, gate unchecked archive boxes | shipped | yes |
| 14 additional canonical shared skills (BC-026) | shipped | yes |
| Claude settings merge and reduced preset permissions | shipped | yes |
| Installed hook runner resolution, opt-in fail-closed behavior, doctor probe | shipped | yes |
| Atomic Goal DAG claims, process locks, priorities and dependency blocking | shipped | yes |
| Named requirements and RENAMED delta specs | shipped | yes |
| Item base commits and unmeasured scorecard criteria | shipped | yes |

## Changes after v1.8.0

The [post-v1.8.0 guide](post-v1.8.0.md) covers `v1.8.0..e3a2950` (Merge #24).
These additions landed on `main` after v1.8.0 and are in the 1.10.x tree.

| Capability or adjustment | Repository status | Available in published 1.8.0 |
| --- | --- | --- |
| Fail-closed local OpenRouter proxy (100-request durable hard cap, atomic counter) | implemented, unreleased | no (on `main`) |
| Ephemeral local auth tokens (`cc-proxy-local-*`) & credentials isolation | implemented, unreleased | no (on `main`) |
| Sliding-window rate limiting (20 req/min wait queue, avoiding 429 retries) | implemented, unreleased | no (on `main`) |
| OpenRouter spend lock ($0.49 limit per repo, pre/post `/api/v1/key` checks, 90% abort threshold) | implemented, unreleased | no (on `main`) |
| Pinned Claude Code 2.1.197 host isolation, zero retries, sanitized error logs | implemented, unreleased | no (on `main`) |
| Sonda gating in `bench-baseline.yml` (`BENCH_SONDA=1` stop rule, `BENCH_MAX_TURNS=6`) | implemented, unreleased | no (on `main`) |
| Detailed M5 benchmarking audit and test runs in GitHub Actions | documented | [Audit Report](reports/2026-10-m5-bench-baseline-telemetry.md) |

## Harness standard

Skill and command frontmatter, cross-target invocation syntax, and how to add a
new target are documented in [docs/harness-spec.md](harness-spec.md) (CCHS v1).
`cc migrate` repairs two classes of leftover artifact a plain reinstall can't
remove on its own: a Claude Code `settings.json` with invalid `Write(path)`
permission rules from before that fix (Claude Code only applies `Edit(path)`,
and `mergeDeep`'s array-union merge can't delete a bad rule already on disk),
and orphaned `.{target}/prompts/v{old}/` directories left over from before a
project's installed manifest pointed at the current prompts version
(`copyFromManifest` only adds/overwrites the current version's files, it never
removes an older version's directory).

## Help contracts

- `codeconductor help` and `--help`: general CLI usage and command list.
- `codeconductor cc-help`: installed preset inventory for a runner target.
  Inventory is no longer available via `help --target` (breaking vs older docs
  that treated `help` and `cc-help` as aliases).

## Release documentation

The package version is **v1.10.1**, as declared at the top of this file. The
[post-v1.8.0 guide](post-v1.8.0.md) records the earlier development interval;
it is historical evidence, not the current release status. Historical release
notes remain alongside the [CHANGELOG.md](../CHANGELOG.md) release history.

## TaskCard shapes

Canonical TaskCard is the source of truth for **delivery** intake
(`ccep taskcard`). OpenSpec cards remain a **phase view** (`phase`, `backlogId`,
`prompt`, `agent`) and are not collapsed into Canonical. The experimental
pipeline `TaskCard` is a derived view: Canonical ↔ Pipeline round-trips without
dropping `id`, `status`, or `scope.out` (boundaries).

Council consensus is gated with `ccep consensus --input @verdicts.json` (exit
0/1/2 = APPROVED/REJECTED/ESCALATED). There is no top-level `cc council`
command.
