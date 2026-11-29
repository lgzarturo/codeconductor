# BC-029 / BC-036–039 modernization delivery

Approved scope: the five independent deliveries in the user-approved
`approved-plan.md`. No release, publication, benchmark changes or Codex hook
integration. No dependency added. Preexisting Gradle fixture changes are retained.

## Implementation and review

| Delivery | Implementation | Review |
| --- | --- | --- |
| BC-029 | Five router invocations now run the CLI with closed stdin. Regression launches both suites with an open pipe and `/dev/null`, drains both outputs, and enforces 4500ms. Valid/invalid JSON stdin cases retained. Production hook/router code unchanged, including read-to-EOF. | Independent review: no blocking findings; PTY and payload verification passed. |
| BC-036 | Canonical eight-runner model tiers, defaults and maintenance guidance; settings merges and update checks preserve personal model choices. | Independent review and temporary eight-runner installation checks passed. See dated model source report for catalog/access limits. |
| BC-037 | Fourteen generated native cc-role TOMLs; shared skill discovery, ten identical dispatcher entries and separate runner workflow bodies; shared conditional Codex/Pi/Muse root bootstrap. Legacy retirement requires ownership plus matching hashes. Unknown/custom files block before writes, including force. Personal root prose is retained. Local AGY preflight protects customized shared dispatchers; global AGY uses a separate store. | Review findings about forced AGY replacement and global-store preflight were fixed with regression coverage. Roles inherit parent permissions; no standalone sandbox claims. |
| BC-038 | Seventeen restored resource references in five canonical skills; recursive manifest-scoped resource/body synchronization and drift; testing-strategy compatibility alias. | Independent review: PASS for completeness, references, idempotence and custom/excluded-file preservation. |
| BC-039 | Semantic register of exactly 97 names; Next.js/Astro examples, conditional architecture guidance and local-review authorization fixed. Installation/current-state/contribution docs refreshed. | Independent review: no blocking findings; 409 content/frontmatter/workflow tests passed. Twelve followup families remain TODO as BC-040–051. This is not runtime certification. |

## Verification method

RED/GREEN evidence is captured with the local CLI verification runner for each
item. Final regression tests were also replayed against only the pre-change
source files for that item, with restoration in a `finally` block, then GREEN
was captured on the restored implementation. This records reproducible failures
without substituting handwritten evidence. The five implementations have
runner evidence in `.codeconductor/evidence/`.

The initial aggregate snapshot had 4423 passing tests and 34 failures, including
old monolithic Codex expectations, stale generated copies and omitted ignored
OpenSpec specs. Those expectations and snapshot preparation were corrected.
The final aggregate result and receipts are recorded below after verification.

Affected verification includes typecheck, lint, generated redirects, drift of
bodies/resources/native agents, installation/migration/customization, frontmatter
and payload behavior. Broader tests run in `/tmp/cc-modernization-final-verify`, an
isolated Git worktree containing the candidate and canonical tracked fixtures;
preexisting workspace Gradle cache changes are excluded. Operational OpenSpec
artifacts are copied too, including ignored delta specs.

## Native client discovery

Codex CLI 0.172.0 app-server was initialized against a temporary project and
separate temporary CODEX_HOME, with no inference requests. `skills/list`
discovered 88 local skills including `cc-feature`, with no duplicate local
names. Strict `config/read` succeeded with the installed configuration. Fourteen
native cc-role TOMLs are present and parse against the current client format.
The client's `debug prompt-input` output also lists all fourteen native roles in the
spawn-agent tool schema with their canonical model and effort assignments. No
inference request was issued. The isolated discovery run is at `/tmp/cc-codex-discovery-oqcpltc0`.
Model inference entitlement and OAuth Code Assist Gemini availability remain
unverified as agreed; no silent fallback is configured.

## Final checks

- Aggregate repeat: **4474 passed, 0 failed**, 16169 assertions across 282 files
  (`/tmp/cc-modernization-aggregate-recheck.log`, 101.51s).
- Previous candidate run: 4472 passed, two concurrency failures. All ten
  concurrency tests then passed in both the candidate and restored base, and
  the aggregate repeat passed. No orchestrator code was changed for these flakes.
- Final typecheck, lint, generated council redirects (5/5) and `git diff --check`
  passed. Drift passed with a temporary Git index; the real staging index stayed
  untouched. Graphify AST update completed.
- Eight-runner temporary installs, Node built-CLI smoke, native TOML generation,
  actual Codex skill/agent discovery and the migration regressions passed.
- Current candidate review receipts are captured separately for BC-029 and
  BC-036–039 with `bun run dev rdd capture`, then verified with `rdd verify`.
  Their IDs/results are in `.codeconductor/modernization-receipts.json`.

## Workflow state and limits

No item was archived or marked DONE, and no release/publication was performed.
Implementation cards have captured RED/GREEN; the independent agent reviews are
recorded above. OpenSpec operational artifacts remain available under each
change folder. The local CLI keeps only the active item's TaskCards, so earlier
items remain at their last persisted implementation stage. They are not silently
marked complete by editing state JSON.

Per-item scorecard drafts were generated from the combined workspace diff. They
report other approved deliveries (and preexisting fixture changes) as out of
scope, and stale broad-candidate evidence as unmeasured; they are **not PASS
certificates** and must not be used to archive these items. The subsequent
atomic commit pass separates stdin isolation, resource sync, model assignments,
framework examples, architecture/activation guidance, local-review authorization,
native Codex support, and documentation into reviewable commits. Human review
and per-item scorecard refresh remain required for administrative closure.

Each implementation commit was checked from an export of its exact Git index,
including intermediate versions of shared files. Focused checks passed:
28 stdin tests, 26 resource tests, 151 model tests, 24 framework tests,
24 guidance tests, 427 security tests, and 520 native Codex tests. The native
snapshot also passed typecheck and the final generated-artifact drift check.
The earlier full-suite result remains 4474 passed; commit splitting changes no
product code. Gradle fixture changes and local operational state remain outside
the commit series.
The generic `scorecard regression` checklist also runs consumer `npm test` and
`npx ... doctor` commands with optional checks; that advisory result is not used
as evidence here. The explicit local commands and isolated aggregate runs above
are the verification evidence.

Model access and client-specific permission inheritance limits remain as stated
in the source report. The twelve further content findings are BC-040–051 TODO
items; this delivery does not claim to resolve them.
