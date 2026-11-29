---
name: cc-update-preset-models
description: >
  Refreshes CodeConductor's bundled model assignments for its eight runners,
  validates native catalog slugs, and updates model installation tests.
  Use when maintaining this repository's model catalogs or running
  /cc-update-preset-models or /cc:update-preset-models. Not a consumer workflow.
license: Apache-2.0
metadata:
  author: lgzarturo
  version: "1.1"
---

# Update preset models

Apply this skill only in the CodeConductor source repository. Keep it out of
consumer presets, CCEP profiles, routing, and the npm package. Do not change
prompt contracts unless the requested catalog refresh requires it.

## Canonical configuration

[`roles.yml`](../../src/presets/models/roles.yml) owns the 14 role assignments
for eight runners: Claude, OpenCode, Codex, Gemini, Cursor, Antigravity (`agy`),
Pi, and Muse. `grok` is a Cursor fallback column, not a ninth runner.

[`loadModelConfig()`](../../src/core/presets/manifest-loader.ts) reads bundled
`roles.yml` plus `<target>.yml`. The target file contributes only `target` and
`permissions`; the loader does **not** merge per-target `agents` or `tools`
overrides. OpenCode's permissions table replaces tool-name substitution.
Do not add override support as part of a model refresh.

Install renders `{{MODEL}}` for the current role/runner and `{{MODEL_*}}` for
provider columns through [`file-copier.ts`](../../src/core/presets/file-copier.ts).
Keep runtime defaults aligned with the canonical map and check generators for
duplicate hardcoded model choices. Preserve explicit personal model settings
when installing or updating, including forced settings merges and Codex's
create-only config.

## Workflow

1. Read the requested assignment and [role-map.md](references/role-map.md).
2. Consult live catalogs without inference calls. Record date, source, native
   slug, authentication requirements, and unverified access modes in a report.
   Never put catalog queries in automated tests.
3. Update `roles.yml`, affected preset defaults and generators. Preserve
   existing per-role exceptions and columns outside the requested scope.
4. Update existing model and installation tests; add missing coverage for all
   eight runners and preservation of personal choices. Add a CHANGELOG entry.
5. Run the affected tests, typecheck and drift checks; inspect removed IDs.
   Update Graphify after source changes. Capture RDD for the current candidate.

## Catalog sources

| Runner | Source / read-only check |
| --- | --- |
| Claude | https://platform.claude.com/docs/en/models/overview |
| OpenCode Go | https://opencode.ai/docs/go/ and public models catalog |
| Codex | https://learn.chatgpt.com/docs/models |
| Gemini | https://ai.google.dev/gemini-api/docs/models and deprecations |
| Cursor | `cursor-agent models`; preserve its native model and effort suffixes |
| Antigravity | `agy models` and https://antigravity.google/docs/models/ |
| Pi | Selected provider's model IDs, provider authentication and Pi docs |
| Muse | `muse model-profile show <slug>` and Muse's provider catalog |

Do not assume API-key/Vertex availability implies Gemini OAuth Code Assist
availability. Report unavailable authentication paths instead of silently
substituting models. Antigravity uses native effort-bearing IDs; Gemini's API
IDs are different. Cursor's Grok slug can differ from old `cursor-grok-*` IDs.

## Verification

The current tests are `test/model-config.test.ts`,
`test/model-modernization.test.ts`, `test/prompt-v100.test.ts`, and the runner
preset tests (`cursor`, `agy`, `pi`, `muse`). There is no
`test/prompt-v050.test.ts` in this repository.

```bash
bun test test/model-config.test.ts test/model-modernization.test.ts test/prompt-v100.test.ts test/cursor-preset.test.ts test/agy-preset.test.ts test/pi-preset.test.ts test/muse-preset.test.ts
bun run typecheck
bun run check:drift
```

Use `bun run dev` for local CLI commands. Never run the published npm CLI to
test source changes. Do not commit or publish unless requested.

## Deliverable

Report updated native IDs, retained role exceptions, catalog sources and date,
access limitations, personal-setting preservation, and observed test results.
