# BC-036 — Model assignments and source checks

Checked 2026-11-28 (America/Cancun). These are configured defaults, not a
performance ranking or proof of an account's inference entitlement. Catalog
checks were read-only and remain outside automated tests. No inference calls
were made.

Canonical assignments: `src/presets/models/roles.yml`. Demanding roles are
architect, reviewer, security-reviewer, contract-builder and devil. Intermediate
roles are implementer, tester, orchestrator and complexity-auditor. Light roles
are task-coach, planner, goal-planner, repo-explorer and docs.

| Runner | Demanding / intermediate / light | Source checked | Access limitations |
| --- | --- | --- | --- |
| Claude | `claude-opus-5-5` / `claude-sonnet-5-5` / `claude-haiku-5-5` | [Official model table](https://platform.claude.com/docs/en/models/overview) | Claude subscription or API access is separately required; no inference entitlement check. |
| Pi | Same Claude provider IDs as above | Claude's model table; installed CodeConductor Pi adapter | Pi authenticates its selected provider independently. Pi provider documentation was inaccessible in this environment; no provider login or inference tested. |
| Codex | `gpt-6.2-astra` / `gpt-6.2-sol` / `gpt-6-luna` | [Official model documentation](https://learn.chatgpt.com/docs/models) | Availability depends on supported plan/client or API access. General default is Sol with medium effort. |
| OpenCode Go | Existing four-model assignment retained | `opencode models --standalone`; [Go documentation](https://opencode.ai/docs/go/) | All four IDs were listed. Go subscription/provider authentication required; privacy/region settings can restrict DeepSeek and Muse Contributor. |
| Cursor | Opus/Sonnet/Haiku 5.5 with existing role exceptions | `cursor-agent models` | Native catalog IDs below; no inference entitlement tested. Composer 2.5 assignments retained. |
| Antigravity | `gemini-4-neon-high` / `claude-sonnet-5-5-medium` / `gemini-4-hydrogen-low` | `agy models`; [official model documentation](https://antigravity.google/docs/models/) | Neon and Claude access depend on paid plan; Hydrogen available more widely. General preset default is Hydrogen-low. |
| Gemini | `gemini-4-neon` / `gemini-4-hydrogen` / `gemini-4-hydrogen` | [Official API model catalog](https://ai.google.dev/gemini-api/docs/models) | API key/Vertex model availability is documented; OAuth Code Assist remains unverified. No silent fallback. |
| Muse | `muse-wonder-1.0` / `muse-spark-1.3` / `muse-spark-1.3` | `muse model-profile show muse-wonder-1.0 --effort high`; installed CLI help | Wonder resolves locally. Remote Muse documentation inaccessible; no authenticated entitlement or inference tested. |

## Runner-native exceptions

Cursor catalog uses `claude-opus-5-5-high` and `claude-sonnet-5-5-high`;
copying the previous Opus/Sonnet `-thinking-high` pattern would invent IDs.
The light Haiku replacement is `claude-haiku-5-5-thinking-high`.
Architect/security-reviewer/devil retain Opus; reviewer/complexity-auditor/
contract-builder retain Sonnet. Implementer/tester/repo-explorer retain
`composer-2.5-fast`; orchestrator retains `composer-2.5`. Every Grok fallback
is `grok-4.7-high-fast`, as listed, without the previous `cursor-` prefix.

OpenCode Go retains `opencode-go/deepseek-v4.1-flash`,
`opencode-go/mimo-v2.6-flash`, `opencode-go/glm-5.3-flash` and
`opencode-go/muse-spark-1.3-contributor`, with the existing per-role
assignment. Contributor uses prompts/completions for training and is not ZDR;
its privacy/region opt-in is not generalized to other runners.

Antigravity announces removal of Gemini 3.8 Flash, Claude 4.6 and other marked
models on November 30, 2026. The replacement map avoids those retired choices.

## Preservation and verification

Settings JSON merges retain explicit root `model` and `small_model` choices
and `agent.<role>.model`, including forced refreshes. Update detection uses
the same preservation logic so a custom choice alone does not cause a repeated
update. Other settings still receive the preset's normal merge behavior.
Codex's existing config is create-only. This does not add a new model override
file or loader feature: `<target>.yml` contributes target and permissions only.

Temporary installation tests cover all eight runners without network catalogs
or inference. Model tier and preservation tests are in
`test/model-modernization.test.ts`, `test/model-config.test.ts`,
`test/muse-preset.test.ts` and `test/unit/core/presets/file-copier.test.ts`.
