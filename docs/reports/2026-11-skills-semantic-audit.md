# Skill semantic review register — BC-039

Review date: 2026-11-28. Scope: the 97 distinct skill names found under `skills/`
and `presets/*/skills/`, including two maintainer-only names. Repeated preset
copies count once; runner-specific differences are considered separately from
shared source content. This register complements static reference/frontmatter
checks; it does not turn their results into a technical certification.

The review examined activation boundaries, applicable framework assumptions,
architecture prescriptions, authorization language, evidence requirements,
workflow ordering and named examples. `Reviewed` means the guidance was read and
assessed within that scope. It does **not** mean every snippet was compiled,
every external API was invoked, or every provider authenticated. Followup rows
remain open technical findings; no library-wide PASS is asserted. Historical
reports are unchanged and remain evidence of their own dates and candidates.

Sources for the demonstrated corrections: [Next.js 15 caching](https://nextjs.org/docs/app/guides/upgrading/version-15#fetch-requests),
[Astro 5 Content Layer migration](https://docs.astro.build/en/guides/upgrade-to/v5/#legacy-v20-content-collections-api),
[Astro 5 rendering modes](https://docs.astro.build/en/guides/upgrade-to/v5/#removed-hybrid-rendering-mode),
and [Android architecture recommendations](https://developer.android.com/topic/architecture/recommendations)
were consulted on the review date. Other source links below identify the actual
repository guidance reviewed, not an assertion of live upstream verification.
Compatibility names the framework/operational assumptions, not an account access
or runtime support guarantee. Model/provider access is tracked in the separate
[model source record](2026-11-model-sources.md).

Shared sources are canonical under `skills/`, with destinations declared in
[`shared-skills.yml`](../../src/presets/shared-skills.yml). BC-038 restores their
auxiliary resources and alias. Known fixes were also applied surgically to
excluded Cursor/OpenCode variants while preserving their frontmatter. Public
command bodies use runner source workflows plus generated entries; BC-037 owns
the Codex native-agent/discovery migration and its coexistence tests.


## Frontend and mobile

| Name and reviewed source | Compatibility | Finding / disposition | Review status |
| --- | --- | --- | --- |
| [android](../../skills/android/SKILL.md) | Kotlin/Compose; existing MVI/MVVM and DI | Removed mandatory MVI/Clean Architecture/modules and unconditional Hilt adoption; app size and existing boundaries govern choices. | Reviewed; fixed |
| [android-ui-design](../../skills/android-ui-design/SKILL.md) | Compose phone UI; general Android separate | Phone-only trigger, product tokens, semantics, IME and live evidence boundaries are explicit. | Reviewed |
| [astro](../../skills/astro/SKILL.md) | Astro 5 Content Layer; check installed major | Corrected content.config.ts, glob loader, entry IDs, render(entry), and removed hybrid output; retained excluded target frontmatter. | Reviewed; fixed |
| [nextjs-typescript](../../skills/nextjs-typescript/SKILL.md) | Next.js App Router; v15 caching baseline | Corrected implicit force-cache claim and made tagged cache opt-in explicit; version-aware activation. | Reviewed; fixed |
| [web-design-engineering](../../skills/web-design-engineering/SKILL.md) | Web surfaces; framework presence insufficient | Preserves product system, existing review axes and read-only audit boundary; unexecuted visual checks remain pending. | Reviewed |
| [tailwind-responsive-auditor](../../skills/tailwind-responsive-auditor/SKILL.md) | Tailwind utilities; configured theme | Mobile-first guidance is scoped; blanket max-width/arbitrary-value discouragement needs contextual review (F-08). | Reviewed; followup |
| [livewire-alpine-bridge](../../skills/livewire-alpine-bridge/SKILL.md) | Livewire/Alpine; installed version required | Clarified state-sync activation; entangle/defer examples need a version-specific refresh (F-02). | Reviewed; fixed trigger; followup |

## Python and PHP

| Name and reviewed source | Compatibility | Finding / disposition | Review status |
| --- | --- | --- | --- |
| [python](../../skills/python/SKILL.md) | Python; framework conventions win | Qualified repository/service/value-object patterns so examples do not mandate extra architecture. | Reviewed; fixed |
| [django-orm](../../skills/django-orm/SKILL.md) | Django ORM; django-tenants examples | Query optimization guidance reviewed; universal bulk-write rules and project-specific paths need portability work (F-03). | Reviewed; followup |
| [django-testing](../../skills/django-testing/SKILL.md) | Django + django-tenants POS fixture assumptions | Public-schema-only/mocks and RequestFactory-only assumptions are project-specific, not general tenant testing (F-03). | Reviewed; followup |
| [django-uv](../../skills/django-uv/SKILL.md) | Django; existing package manager/context | Qualified domain/app splitting and service layers; remaining UV/UUID/timestamp absolutes need compatibility work (F-03). | Reviewed; fixed architecture; followup |
| [python-django-stack](../../skills/python-django-stack/SKILL.md) | Django multi-tenant POS conventions only | Narrowed activation away from any apps/ path; existing view, pagination and domain contracts take precedence. | Reviewed; fixed |
| [python-fastapi-stack](../../skills/python-fastapi-stack/SKILL.md) | FastAPI + Pydantic v2; existing DB driver | Removed mandatory pass-through service/static-class layering; transaction and pagination policies still need portability review (F-03). | Reviewed; fixed architecture; followup |
| [fastapi-pydantic-strict](../../skills/fastapi-pydantic-strict/SKILL.md) | Pydantic v2; strict contract opt-in | Qualified strict coercion rejection, sync/async dependency choice and package manager; no forced API compatibility change. | Reviewed; fixed |
| [sqlalchemy](../../skills/sqlalchemy/SKILL.md) | SQLAlchemy 2.x async; Alembic | Async IO caveats are useful; mandatory dependency-owned transactions and TimestampMixin are project policy (F-03). | Reviewed; followup |
| [php-pro](../../skills/php-pro/SKILL.md) | PHP 8.3; Laravel/Symfony project conventions | Qualified entity/DTO/service/repository templates; PHPStan/coverage/tool availability needs project-level treatment (F-08). | Reviewed; fixed architecture; followup |
| [laravel-specialist](../../skills/laravel-specialist/SKILL.md) | Laravel 10+; verify PHP/framework pair | Qualified example layers/jobs; auxiliary references restored by BC-038; coverage target remains project policy (F-08). | Reviewed; fixed architecture |
| [conductor-setup](../../skills/conductor-setup/SKILL.md) | Rails + Conductor desktop; explicit setup request | Preserves existing files and limits Redis edits; workspace hash/Redis isolation and secret symlink assumptions need environment checks (F-09). | Reviewed; followup |

## JVM and testing alias

| Name and reviewed source | Compatibility | Finding / disposition | Review status |
| --- | --- | --- | --- |
| [spring-boot-feature](../../skills/spring-boot-feature/SKILL.md) | Kotlin Spring MVC/JPA; persistent features | Qualified entity/repository/service layers and package layout; test gates precede implementation. | Reviewed; fixed |
| [spring-boot-kotlin](../../skills/spring-boot-kotlin/SKILL.md) | Kotlin Spring MVC/JPA; existing package layout | Removed mandatory package restructuring; validate actual JPA/plugin/mocking versions before using templates (F-04). | Reviewed; fixed architecture; followup |
| [jpa-postgres](../../skills/jpa-postgres/SKILL.md) | Hibernate/JPA + PostgreSQL; migrations own schema | Qualified soft-delete and join entities; corrected production index ownership; Hibernate-version APIs need separate refresh (F-04). | Reviewed; fixed architecture; followup |
| [jpa-nplusone-detector](../../skills/jpa-nplusone-detector/SKILL.md) | Hibernate/JPA; query-count evidence | Fetch joins and entity graphs address N+1; verify pagination/multiple collection behavior before applying a template. | Reviewed |
| [spring-auth-auditor](../../skills/spring-auth-auditor/SKILL.md) | Spring Security; configured auth stack | Trust boundaries are relevant; custom filter mandate and cookie/bearer CSRF distinctions need separate review (F-01). | Reviewed; followup |
| [spring-boot-testing-strategy](../../skills/spring-boot-testing-strategy/SKILL.md) | Kotlin/MockK/Spring; inspect installed versions | Behavior-focused guidance reviewed; blanket pyramid/quota/container-reuse claims require dedicated corrections (F-04). | Reviewed; followup |
| [testing-strategy](../../skills/testing-strategy/SKILL.md) | Public alias to spring-boot-testing-strategy | BC-038 preserves both names while moving JVM-specific guidance to the Spring skill. | Reviewed; alias in BC-038 |

## Rust, databases and contracts

| Name and reviewed source | Compatibility | Finding / disposition | Review status |
| --- | --- | --- | --- |
| [rust-engineering](../../skills/rust-engineering/SKILL.md) | Rust/Cargo; project MSRV/features | Explicit crate ownership, additive features, unsafe invariants and reported command evidence; repository rules can override defaults. | Reviewed |
| [rust-async](../../skills/rust-async/SKILL.md) | Declared tokio/async-std runtime | Guard lifetime, task ownership, cancellation and shutdown covered; follow actual runtime APIs rather than blindly adopting Tokio examples. | Reviewed |
| [rust-sqlx](../../skills/rust-sqlx/SKILL.md) | Declared sqlx driver/runtime; DB needed | Offline metadata, connection reuse, rollback and migration checks are explicit; missing DB leaves checks unverified. | Reviewed |
| [database-migrations](../../skills/database-migrations/SKILL.md) | Migration engine and target database | Applied migrations immutable; expand/contract, lock/backfill and scratch-DB evidence required; SQL activation may be broad (F-08). | Reviewed; followup |
| [drizzle-schema-architect](../../skills/drizzle-schema-architect/SKILL.md) | Drizzle + PostgreSQL; installed API version | Typed schema intent clear; mandatory drizzle-zod and duplicate unique/email index deserve separate review (F-08). | Reviewed; followup |
| [api-versioning](../../skills/api-versioning/SKILL.md) | Public API contracts; existing consumer policy | Breaking/additive distinctions useful; universal sunset periods, version counts and bans are policy, not REST requirements (F-05). | Reviewed; followup |

## Security

| Name and reviewed source | Compatibility | Finding / disposition | Review status |
| --- | --- | --- | --- |
| [security](../../skills/security/SKILL.md) | Application security; OWASP 2021 baseline | OWASP reference and authz/validation guidance reviewed; numeric token/rate/KDF defaults and framework-specific headers need threat-model qualification (F-01). | Reviewed; followup |
| [auth-token-inspector](../../skills/auth-token-inspector/SKILL.md) | Browser authentication storage; not native mobile | Narrowed browser activation; HttpOnly table overstates XSS immunity and needs separate technical correction (F-01). | Reviewed; fixed trigger; followup |
| [security-ai-llm](../../skills/security-ai-llm/SKILL.md) | Defensive named scope; local review vs active operations | Schema/allowlist boundaries and prompt/log secret handling; local artifact review no longer requires an authorization letter. | Reviewed; fixed authorization |
| [security-blue-team](../../skills/security-blue-team/SKILL.md) | Defensive named scope; local review vs active operations | Detection changes require test/canary evidence; local detection review uses the existing request as authorization. | Reviewed; fixed authorization |
| [security-cloud](../../skills/security-cloud/SKILL.md) | Defensive named scope; local review vs active operations | IAM, public storage and audit logging guidance; local IaC review separated from active account changes. | Reviewed; fixed authorization |
| [security-crypto](../../skills/security-crypto/SKILL.md) | Defensive named scope; local review vs active operations | Platform TLS/KMS and password KDF guidance; local code review separated from active key rotation. | Reviewed; fixed authorization |
| [security-exploit-dev](../../skills/security-exploit-dev/SKILL.md) | Defensive named scope; local review vs active operations | Defensive bug-class/regression-test scope retained; local review no longer requires a separate engagement letter. | Reviewed; fixed authorization |
| [security-grc](../../skills/security-grc/SKILL.md) | Defensive named scope; local review vs active operations | Owner/evidence/exception records and anti-fabrication guidance; local control mapping uses supplied scope. | Reviewed; fixed authorization |
| [security-incident-response](../../skills/security-incident-response/SKILL.md) | Defensive named scope; local review vs active operations | Evidence preservation, redaction and IR plan retained; containment actions still require operational scope. | Reviewed; fixed authorization |
| [security-log-analysis](../../skills/security-log-analysis/SKILL.md) | Defensive named scope; local review vs active operations | PII minimization and query scope retained; supplied-log review differs from remote telemetry access. | Reviewed; fixed authorization |
| [security-malware-analysis](../../skills/security-malware-analysis/SKILL.md) | Defensive named scope; local review vs active operations | Isolated lab and no production credentials retained; reading supplied reports does not grant sample execution. | Reviewed; fixed authorization |
| [security-mobile](../../skills/security-mobile/SKILL.md) | Defensive named scope; local review vs active operations | Client storage/WebView/backup/API authorization guidance; app artifact review differs from remote testing. | Reviewed; fixed authorization |
| [security-network](../../skills/security-network/SKILL.md) | Defensive named scope; local review vs active operations | Least privilege, segmentation and TLS guidance; local config review differs from network changes. | Reviewed; fixed authorization |
| [security-ot-ics](../../skills/security-ot-ics/SKILL.md) | Defensive named scope; local review vs active operations | OT safety/maintenance/engineering boundaries retained; local design review does not authorize live testing. | Reviewed; fixed authorization |
| [security-recon](../../skills/security-recon/SKILL.md) | Defensive named scope; local review vs active operations | Inventory can use an authorized request or engagement; removed authorization-letter-only wording. | Reviewed; fixed authorization |
| [security-red-team](../../skills/security-red-team/SKILL.md) | Defensive named scope; local review vs active operations | Planning scope and rules of engagement retained; local planning does not authorize a live exercise. | Reviewed; fixed authorization |
| [security-reverse-engineering](../../skills/security-reverse-engineering/SKILL.md) | Defensive named scope; local review vs active operations | Ownership/license and control boundaries retained; supplied artifact review does not authorize bypass. | Reviewed; fixed authorization |
| [security-soc-automation](../../skills/security-soc-automation/SKILL.md) | Defensive named scope; local review vs active operations | Enrichment and synthetic test guidance retained; user/server isolation still needs approval. | Reviewed; fixed authorization |
| [security-threat-hunting](../../skills/security-threat-hunting/SKILL.md) | Defensive named scope; local review vs active operations | Hypothesis, approved telemetry and IR evidence retained; supplied evidence review uses existing scope. | Reviewed; fixed authorization |
| [security-vuln-assessment](../../skills/security-vuln-assessment/SKILL.md) | Defensive named scope; local review vs active operations | Scanner false positives and safe reproduction retained; active production work needs explicit operational scope. | Reviewed; fixed authorization |
| [security-web](../../skills/security-web/SKILL.md) | Defensive named scope; local review vs active operations | Handler/object authorization, parameterization and cookie/redirect boundaries; local code review uses the existing request. | Reviewed; fixed authorization |

## SEO and performance

| Name and reviewed source | Compatibility | Finding / disposition | Review status |
| --- | --- | --- | --- |
| [astro-seo](../../presets/seo-hotel/skills/astro-seo/SKILL.md) | Astro 5; static/server and Content Layer | Corrected hybrid/legacy collection examples; SEO severity and CLI/API parity still need separate review (F-06). | Reviewed; fixed examples; followup |
| [seo-audit](../../presets/seo-hotel/skills/seo-audit/SKILL.md) | Hotel website; explicit GET-only URL scope | Crawl limits useful; fixed title/H1/word-count requirements and CLI examples need evidence-based review (F-06). | Reviewed; followup |
| [schema-validator](../../presets/seo-hotel/skills/schema-validator/SKILL.md) | Schema.org hotel markup; URL fetch restrictions | Separates safe URL scope, but schema recommendations are presented as required properties (F-06). | Reviewed; followup |
| [geo-readiness](../../presets/seo-hotel/skills/geo-readiness/SKILL.md) | Hotel content; explicit URL scope | llms.txt/FAQ/citation heuristics are not a ranking guarantee; claims need source and CLI parity checks (F-06). | Reviewed; followup |
| [off-page](../../presets/seo-hotel/skills/off-page/SKILL.md) | Hotel marketing strategy only | Guidance does not authorize publishing/review responses; structured-data eligibility and posting cadence need evidence (F-06). | Reviewed; followup |
| [seo-analytics-injector](../../skills/seo-analytics-injector/SKILL.md) | Requested GTM/GA4/meta-tag integration | Activation should preserve requested analytics/consent requirements; placeholders do not prove deployed container validity (F-06). | Reviewed; followup |
| [pagespeed-insights](../../skills/pagespeed-insights/SKILL.md) | PSI/Lighthouse/CrUX; live URL evidence | Resource restored by BC-038; CWV/diagnostic distinction, TTI and HTTP/2 push guidance need refresh (F-07). | Reviewed; followup |
| [pagespeed-perf](../../skills/pagespeed-perf/SKILL.md) | PSI API + HTML; live measurement required | Resources restored; fixed gain estimates, INP score weights, CrUX key and forced locale claims need separate correction (F-07). | Reviewed; followup |

## Engineering and workflow references

| Name and reviewed source | Compatibility | Finding / disposition | Review status |
| --- | --- | --- | --- |
| [backlog](../../skills/backlog/SKILL.md) | CodeConductor CLI; authoring only | Authoring/delivery boundary and next-ID/validation rules explicit; no implementation side effects. | Reviewed |
| [openspec](../../skills/openspec/SKILL.md) | CodeConductor CLI; existing backlog/change | Plan/analyze/TDD/review/archive evidence gates and CLI-owned state explicit. | Reviewed |
| [evaluation](../../skills/evaluation/SKILL.md) | CodeConductor scorecards/evidence | Diff/evidence-based assessment; scorecard is not proof that unexecuted checks passed. | Reviewed |
| [testing-tdd](../../skills/testing-tdd/SKILL.md) | Behavior changes; excludes docs-only work | Runner-captured RED/GREEN evidence and no handmade JSON; existing workflow owns gates. | Reviewed |
| [tdd-mutation-tester](../../skills/tdd-mutation-tester/SKILL.md) | Scoped logic mutation and existing runner | Temporary mutation and cleanup intent clear; finally restoration and meaningful failure classification need stronger guidance (F-10). | Reviewed; followup |
| [code-review](../../skills/code-review/SKILL.md) | Requested diff review; existing project standards | Prioritizes correctness/security and concrete locations; report-axis vocabulary should be reconciled with workflow two-axis policy (F-10). | Reviewed; followup |
| [using-cc-skills](../../skills/using-cc-skills/SKILL.md) | Workflow routing; no implementation itself | One destination workflow and UI scope boundaries explicit; use installed runner command spelling. | Reviewed |
| [find-skills](../../skills/find-skills/SKILL.md) | Explicit search/install/extension intent | Narrowed trigger so ordinary implementation requests do not launch discovery; popularity thresholds remain a heuristic (F-08). | Reviewed; fixed trigger |
| [multi-agent-orchestration](../../skills/multi-agent-orchestration/SKILL.md) | Multi-agent design; illustrative framework examples | Dependency/handoff guidance and references restored; third-party framework templates require installed-version/API review (F-11). | Reviewed; followup |
| [workflow-orchestration-patterns](../../skills/workflow-orchestration-patterns/SKILL.md) | Temporal distributed durable workflows | Determinism/activity boundaries useful; all-or-nothing wording needs saga/compensation clarification (F-11). | Reviewed; followup |

## Public command skills

| Name and reviewed source | Compatibility | Finding / disposition | Review status |
| --- | --- | --- | --- |
| [cc-api-contract](../../presets/agy/workflows/cc-api-contract.md) | Contract shape changes; CCEP | Compatibility and human plan gates present; narrative API test order requires reconciliation with test-before-implement profile (F-10). | Reviewed; followup |
| [cc-backlog](../../presets/agy/workflows/cc-backlog.md) | Backlog authoring; CCEP | Measurable scope and validation precede planning; delivery handed to cc-openspec. | Reviewed |
| [cc-clarify](../../presets/agy/workflows/cc-clarify.md) | Previous deliverable restatement; CCEP | Restates existing Task Card vocabulary without adding scope; unresolved questions stop. | Reviewed |
| [cc-code-secure](../../presets/agy/workflows/cc-code-secure.md) | Local read-only diff; no remote scanning | Pattern hits stay advisory; reviewer promotes only confirmed evidence; no edits or implicit next workflow. | Reviewed |
| [cc-council](../../presets/agy/workflows/cc-council.md) | Generated redirect; canonical council workflow | Redirect and CCEP bootstrap retained; canonical council defines reviewer roles and current-candidate receipt. | Reviewed |
| [cc-db-migration](../../presets/agy/workflows/cc-db-migration.md) | Schema/data delivery; CCEP | High-risk sequencing/rollback/data tests and approved design before implementation retained. | Reviewed |
| [cc-explore](../../presets/agy/workflows/cc-explore.md) | Read-only repository navigation; CCEP | Scoped graph query and Repo Map; recommends one next workflow and stops. | Reviewed |
| [cc-feature](../../presets/agy/workflows/cc-feature.md) | Feature delivery; CCEP | Discovery/design/TDD/review scope intact; tester input mentions future Implementation Summary in one source (F-10). | Reviewed; followup |
| [cc-fix](../../presets/agy/workflows/cc-fix.md) | Bug reproduction and risk routing; CCEP | Evidence/root-cause hypothesis before minimal fix; low vs medium/high paths retain tests/review. | Reviewed |
| [cc-handoff](../../presets/agy/workflows/cc-handoff.md) | Session artifact only; CCEP | Writes only gitignored handoff, redacts secret-bearing logs, links existing ledger/evidence. | Reviewed |
| [cc-iterative](../../presets/agy/workflows/cc-iterative.md) | Explicit advanced contract/spec/TDD pipeline | Bounded handoffs, design, council and evidence gates; avoid treating it as default for small changes. | Reviewed |
| [cc-odd](../../presets/agy/workflows/cc-odd.md) | Opt-in substantial authorized delivery | Small/read-only work creates no ledger; canonical profile/compiled prompt owns extended semantics. | Reviewed |
| [cc-openspec](../../presets/agy/workflows/cc-openspec.md) | Existing backlog delivery; CCEP | CLI-owned card state and isolated phase context; helper openspec skill supplies detailed verification gates. | Reviewed |
| [cc-pagespeed](../../presets/agy/workflows/cc-pagespeed.md) | URL performance audit; CCEP | Live evidence/report boundary retained; CrUX key, CWV and fixed-score statements inherit F-07. | Reviewed; followup |
| [cc-plan](../../presets/agy/workflows/cc-plan.md) | Investigation memo only; CCEP | No Task Card, model choice or implementation; exactly one later command and explicit stop. | Reviewed |
| [cc-prototype](../../presets/agy/workflows/cc-prototype.md) | Disposable isolated spike; CCEP | Bounds approval and non-merge-candidate worktree explicit; production work is a later workflow. | Reviewed |
| [cc-refactor](../../presets/agy/workflows/cc-refactor.md) | Behavior-preserving change; CCEP | Plan and existing-test preservation retained; target routing variants should be reconciled with complexity audit contract (F-10). | Reviewed; followup |
| [cc-review](../../presets/agy/workflows/cc-review.md) | Diff/file/PR review; CCEP | Concrete findings and human merge decision; source review must not imply unexecuted tests passed. | Reviewed |
| [cc-scorecard](../../presets/agy/workflows/cc-scorecard.md) | Deliverable evaluation; CCEP | Uses diff and evidence with evaluation skill; no permission to implement or publish. | Reviewed |
| [cc-security](../../presets/agy/workflows/cc-security.md) | Requested defensive repository work; CCEP | Qualified existing local-review authorization and removed duplicate local confirmation; active work and CCEP gates preserved. | Reviewed; fixed authorization |
| [cc-spec-mutation](../../presets/agy/workflows/cc-spec-mutation.md) | Opt-in frozen spec/TDD/mutation workflow | Spec freeze, circuit breaker and evidence intent reviewed; rollback and universal harness-enforcement wording need separate audit (F-10). | Reviewed; followup |
| [cc-tdd-cycle](../../presets/agy/workflows/cc-tdd-cycle.md) | Explicit RED/GREEN/REFACTOR; CCEP | Runner evidence and phase boundaries retained; compile-failure policies differ from spec-mutation (F-10). | Reviewed; followup |
| [cc-test-plan](../../presets/agy/workflows/cc-test-plan.md) | Planning document only; CCEP | Defines observable cases without writing tests/code; persistence only when requested. | Reviewed |
| [cc-triage](../../presets/agy/workflows/cc-triage.md) | Classify and recommend destination; CCEP | Partial Task Card and one destination; stops before executing that workflow. | Reviewed |
| [commit](../../src/core/i18n/language-instructions.ts) | Localized installed template; staged Git diff | Source is COMMIT_WORKFLOW in language-instructions.ts; explicit commit confirmation preserved, never implies push authorization. | Reviewed |

## Maintainer only

| Name and reviewed source | Compatibility | Finding / disposition | Review status |
| --- | --- | --- | --- |
| [cc-self-review](../../skills/cc-self-review/SKILL.md) | This repository only; never consumer presets | Internal scope and report-only boundary explicit; fixed dependency snapshot is stale vs package.json (F-12). | Reviewed; followup |
| [cc-update-preset-models](../../skills/cc-update-preset-models/SKILL.md) | This repository only; all eight runners | BC-036 corrects canonical roles/loader semantics, catalogs, tests and preservation; no new override API. | Reviewed; refreshed in BC-036 |

## Followup work outside the demonstrated-fix scope

These are separate work items for subsequent delivery, not silent extensions of
BC-039. Each needs its own acceptance and verification before closure. IDs here
are report finding IDs; backlog IDs are assigned by the backlog workflow.

| Finding | Proposed separate item and acceptance direction |
| --- | --- |
| F-01 | Authentication guidance: verify browser/native storage, HttpOnly XSS impact, cookie-vs-bearer CSRF, Spring resource-server validation and threat-model-based numeric defaults against official security/framework sources. |
| F-02 | Livewire/Alpine compatibility: refresh binding and entanglement examples for installed major versions; exercise a shared-state and deferred-update example. |
| F-03 | Python/Django/FastAPI/SQLAlchemy portability: replace inherited POS/test-runner assumptions and universal transaction/bulk-write/pagination rules with scoped guidance; demonstrate tenant DB and sync/async examples. |
| F-04 | JVM examples/testing refresh: validate current Hibernate soft-delete/JSON APIs, Kotlin JPA equality/plugin assumptions, Spring test annotations, actual container lifecycle, and behavior-driven test-layer selection. |
| F-05 | API versioning policy: distinguish REST/cache mechanisms from consumer support policy; make notice periods/version count configurable by contract rather than unconditional instruction. |
| F-06 | SEO skill/CLI parity: compare documented command options with actual CLI, Schema.org recommendations with rich-result eligibility, and ranking/llms.txt claims with primary evidence. Retain explicit URL/SSRF boundaries. |
| F-07 | Performance guidance refresh: separate CWV from diagnostic metrics and lab score weights; remove HTTP/2 push/obsolete TTI guidance; verify CrUX availability and replace guaranteed numeric gains with measured estimates. |
| F-08 | Specialist defaults: review forced dependency/coverage/tool/pagination/identifier/utility conventions against existing project contracts; popularity is not proof of skill safety or correctness. |
| F-09 | Conductor environment setup: validate workspace-port and Redis isolation, hash collision behavior, setup-script failures and secret symlink preservation in isolated fixtures. |
| F-10 | Workflow consistency: reconcile API test order, future tester handoff inputs, review axis vocabulary, complexity-auditor routing, RED compile-failure policy, mutation restoration and rollback/enforcement claims against actual runner capabilities. |
| F-11 | Orchestration references: version-check framework templates, distinguish illustrative examples from runnable integrations, and qualify saga compensation versus distributed atomicity. |
| F-12 | Maintainer self-review snapshot: derive runtime dependencies/adapter inventory from current package/source rather than fixed prose; keep the skill out of consumer artifacts. |

## Verification boundary

The delivery validation must include shared resource/body drift, frontmatter,
redirects, command generation and affected installation tests. These establish
artifact consistency; they do not resolve the followups above. RDD receipts are
candidate-specific and must be captured/verified after all delivery edits.
See delivery evidence for the exact current-candidate commands and outcomes.
