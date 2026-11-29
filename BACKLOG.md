# BACKLOG

Backlog de CodeConductor: integración de skills, mantenimiento del harness y
validación de entrega. Formato validable con `bun run dev openspec validate`
en este repositorio. Auditoría desde v1.6.1 en
[docs/reports/2026-10-backlog-audit.md](docs/reports/2026-10-backlog-audit.md).

Los ítems de Archive conservan el historial de cierre. Las descripciones de
problemas son el contexto original, no una afirmación de que sigan vigentes.

## Global

- Product: CodeConductor — Multi-Agent Orchestration Framework
- Strategy: Portar selectivamente la mecánica de mattpocock/skills que refuerce el flujo de slash commands y la validación por código (comandos CLI y hooks), sin añadir dependencias externas.
- Policy: Stdlib-first, YAGNI y cambios quirúrgicos; cada item se valida con `cc openspec validate` y se cierra con `cc scorecard`.
- Review required: yes
- TDD required: yes

## Items

### BC-029 | Tests de hook-runner independientes del stdin heredado

- Priority: P3
- Status: IN_PROGRESS
- Type: tech-debt
- Depends on: none
- Description: readStdinText() lee process.stdin hasta EOF cuando no es TTY, así que los tests que invocan routeCommand con 'hook pre-tool' (hook-dispatch.test.ts: dispatch modes y scope-deny) se cuelgan hasta el timeout de 5 s si el proceso hereda un pipe abierto. Con `< /dev/null` pasan. Reproducido en main sin cambios del arnés. Provoca fallos intermitentes en CI y en ejecuciones desde herramientas que dejan el stdin abierto.
- Scope: test/unit/core/hooks/hook-dispatch.test.ts, test/unit/core/hooks/hook-scope.test.ts y regresión de aislamiento de stdin heredado.
- Out of scope: cambiar el formato de los payloads de hook ni el contrato de salida de `hook pre-tool`.
- Progress: 80%
- Reviewer: reviewer
- Acceptance:
  - [ ] Una regresión ejecuta ambos archivos de tests con un pipe heredado abierto, drena stdout/stderr y verifica que terminan antes del timeout actual; falla sin el aislamiento de stdin en las cinco llamadas al router.
  - [ ] Los tests de hook-dispatch y hook-scope pasan con stdin heredado como pipe abierto, como TTY y como /dev/null.
  - [ ] Un payload JSON válido enviado por stdin sigue procesándose igual.

### BC-036 | Actualizar modelos y fuentes canónicas

- Priority: P2
- Status: IN_PROGRESS
- Type: tech-debt
- Depends on: none
- Description: Actualizar los ocho runners según el plan aprobado, preservar configuraciones personales y documentar fuentes y límites de acceso.
- Scope: src/presets/models/, presets/* defaults, skills/cc-update-preset-models/, tests de modelos e instalación
- Out of scope: dependencias nuevas, hooks Codex, inferencia de modelos, publicación y benchmarks ajenos.
- Progress: 80%
- Reviewer: reviewer
- Acceptance:
  - [ ] La matriz y defaults usan los slugs aprobados; OpenCode conserva distribución.
  - [ ] Instalaciones temporales de ocho runners preservan configuración personal; catálogos fuera de los tests.

### BC-037 | Modernizar preset Codex y coexistencia

- Priority: P2
- Status: IN_PROGRESS
- Type: tech-debt
- Depends on: none
- Description: Skills en .agents/skills, 14 agentes nativos cc-rol, bootstrap raíz compartido condicional, coexistencia y migración conservadora.
- Scope: src/adapters/codex/, src/core/presets/, src/presets/{manifests,targets}/, presets/codex/, scripts/render-agent-commands.ts y tests de instalación
- Out of scope: dependencias nuevas, hooks Codex, inferencia de modelos, publicación y benchmarks ajenos.
- Progress: 80%
- Reviewer: reviewer
- Acceptance:
  - [ ] TOML válido y 14 roles nativos; workflows conservan CCEP y gates.
  - [ ] Coexistencia con Antigravity/Pi/Muse independiente del orden; migración solo de contenido con propiedad/hash comprobados.

### BC-038 | Completar sincronización de recursos de skills

- Priority: P2
- Status: IN_PROGRESS
- Type: tech-debt
- Depends on: none
- Description: Incorporar recursos canónicos de cinco skills con 17 referencias ausentes y alias testing-strategy compatible.
- Scope: scripts/sync-shared-skills.ts, scripts/check-drift.ts, presets/*/skills/, tests de sync y recursos
- Out of scope: dependencias nuevas, hooks Codex, inferencia de modelos, publicación y benchmarks ajenos.
- Progress: 80%
- Reviewer: reviewer
- Acceptance:
  - [ ] Referencias relativas resuelven; drift cubre cuerpos y recursos.
  - [ ] Sync idempotente preserva variantes excluidas y recursos personalizados; ambos nombres de testing resuelven.

### BC-039 | Auditoría semántica y documentación de skills

- Priority: P2
- Status: IN_PROGRESS
- Type: tech-debt
- Depends on: none
- Description: Revisar los 97 nombres por familia, corregir defectos demostrados y documentar instalación y fuentes actuales.
- Scope: presets/*/skills/, README.md, docs/, documentación de contribución
- Out of scope: dependencias nuevas, hooks Codex, inferencia de modelos, publicación y benchmarks ajenos.
- Progress: 80%
- Reviewer: reviewer
- Acceptance:
  - [ ] Informe por nombre con fuente, compatibilidad, hallazgos y estado; no presenta auditoría estática como certificación.
  - [ ] Ejemplos Next.js/Astro y límites de activación corregidos; docs de modelos, autenticación, skills, subagentes y migración actualizadas.

### BC-040 | Authentication guidance

- Priority: P3
- Status: TODO
- Type: tech-debt
- Depends on: none
- Description: Seguimiento F-01 de docs/reports/2026-11-skills-semantic-audit.md. Authentication guidance: verify browser/native storage, HttpOnly XSS impact, cookie-vs-bearer CSRF, Spring resource-server validation and threat-model-based numeric defaults against official security/framework sources.
- Scope: skills/ y variantes correspondientes identificadas en F-01; tests y documentación de esas skills.
- Out of scope: ampliaciones ajenas al hallazgo; ejecución externa sin alcance autorizado.
- Progress: 0%
- Reviewer: reviewer
- Acceptance:
  - [ ] Revisar F-01 contra fuentes primarias y registrar versiones y límites de compatibilidad.
  - [ ] Corregir los ejemplos afectados y verificar el comportamiento o dejar explícita la validación pendiente.

### BC-041 | Livewire/Alpine compatibility

- Priority: P3
- Status: TODO
- Type: tech-debt
- Depends on: none
- Description: Seguimiento F-02 de docs/reports/2026-11-skills-semantic-audit.md. Livewire/Alpine compatibility: refresh binding and entanglement examples for installed major versions; exercise a shared-state and deferred-update example.
- Scope: skills/ y variantes correspondientes identificadas en F-02; tests y documentación de esas skills.
- Out of scope: ampliaciones ajenas al hallazgo; ejecución externa sin alcance autorizado.
- Progress: 0%
- Reviewer: reviewer
- Acceptance:
  - [ ] Revisar F-02 contra fuentes primarias y registrar versiones y límites de compatibilidad.
  - [ ] Corregir los ejemplos afectados y verificar el comportamiento o dejar explícita la validación pendiente.

### BC-042 | Python/Django/FastAPI/SQLAlchemy portability

- Priority: P3
- Status: TODO
- Type: tech-debt
- Depends on: none
- Description: Seguimiento F-03 de docs/reports/2026-11-skills-semantic-audit.md. Python/Django/FastAPI/SQLAlchemy portability: replace inherited POS/test-runner assumptions and universal transaction/bulk-write/pagination rules with scoped guidance; demonstrate tenant DB and sync/async examples.
- Scope: skills/ y variantes correspondientes identificadas en F-03; tests y documentación de esas skills.
- Out of scope: ampliaciones ajenas al hallazgo; ejecución externa sin alcance autorizado.
- Progress: 0%
- Reviewer: reviewer
- Acceptance:
  - [ ] Revisar F-03 contra fuentes primarias y registrar versiones y límites de compatibilidad.
  - [ ] Corregir los ejemplos afectados y verificar el comportamiento o dejar explícita la validación pendiente.

### BC-043 | JVM examples/testing refresh

- Priority: P3
- Status: TODO
- Type: tech-debt
- Depends on: none
- Description: Seguimiento F-04 de docs/reports/2026-11-skills-semantic-audit.md. JVM examples/testing refresh: validate current Hibernate soft-delete/JSON APIs, Kotlin JPA equality/plugin assumptions, Spring test annotations, actual container lifecycle, and behavior-driven test-layer selection.
- Scope: skills/ y variantes correspondientes identificadas en F-04; tests y documentación de esas skills.
- Out of scope: ampliaciones ajenas al hallazgo; ejecución externa sin alcance autorizado.
- Progress: 0%
- Reviewer: reviewer
- Acceptance:
  - [ ] Revisar F-04 contra fuentes primarias y registrar versiones y límites de compatibilidad.
  - [ ] Corregir los ejemplos afectados y verificar el comportamiento o dejar explícita la validación pendiente.

### BC-044 | API versioning policy

- Priority: P3
- Status: TODO
- Type: tech-debt
- Depends on: none
- Description: Seguimiento F-05 de docs/reports/2026-11-skills-semantic-audit.md. API versioning policy: distinguish REST/cache mechanisms from consumer support policy; make notice periods/version count configurable by contract rather than unconditional instruction.
- Scope: skills/ y variantes correspondientes identificadas en F-05; tests y documentación de esas skills.
- Out of scope: ampliaciones ajenas al hallazgo; ejecución externa sin alcance autorizado.
- Progress: 0%
- Reviewer: reviewer
- Acceptance:
  - [ ] Revisar F-05 contra fuentes primarias y registrar versiones y límites de compatibilidad.
  - [ ] Corregir los ejemplos afectados y verificar el comportamiento o dejar explícita la validación pendiente.

### BC-045 | SEO skill/CLI parity

- Priority: P3
- Status: TODO
- Type: tech-debt
- Depends on: none
- Description: Seguimiento F-06 de docs/reports/2026-11-skills-semantic-audit.md. SEO skill/CLI parity: compare documented command options with actual CLI, Schema.org recommendations with rich-result eligibility, and ranking/llms.txt claims with primary evidence. Retain explicit URL/SSRF boundaries.
- Scope: skills/ y variantes correspondientes identificadas en F-06; tests y documentación de esas skills.
- Out of scope: ampliaciones ajenas al hallazgo; ejecución externa sin alcance autorizado.
- Progress: 0%
- Reviewer: reviewer
- Acceptance:
  - [ ] Revisar F-06 contra fuentes primarias y registrar versiones y límites de compatibilidad.
  - [ ] Corregir los ejemplos afectados y verificar el comportamiento o dejar explícita la validación pendiente.

### BC-046 | Performance guidance refresh

- Priority: P3
- Status: TODO
- Type: tech-debt
- Depends on: none
- Description: Seguimiento F-07 de docs/reports/2026-11-skills-semantic-audit.md. Performance guidance refresh: separate CWV from diagnostic metrics and lab score weights; remove HTTP/2 push/obsolete TTI guidance; verify CrUX availability and replace guaranteed numeric gains with measured estimates.
- Scope: skills/ y variantes correspondientes identificadas en F-07; tests y documentación de esas skills.
- Out of scope: ampliaciones ajenas al hallazgo; ejecución externa sin alcance autorizado.
- Progress: 0%
- Reviewer: reviewer
- Acceptance:
  - [ ] Revisar F-07 contra fuentes primarias y registrar versiones y límites de compatibilidad.
  - [ ] Corregir los ejemplos afectados y verificar el comportamiento o dejar explícita la validación pendiente.

### BC-047 | Specialist defaults

- Priority: P3
- Status: TODO
- Type: tech-debt
- Depends on: none
- Description: Seguimiento F-08 de docs/reports/2026-11-skills-semantic-audit.md. Specialist defaults: review forced dependency/coverage/tool/pagination/identifier/utility conventions against existing project contracts; popularity is not proof of skill safety or correctness.
- Scope: skills/ y variantes correspondientes identificadas en F-08; tests y documentación de esas skills.
- Out of scope: ampliaciones ajenas al hallazgo; ejecución externa sin alcance autorizado.
- Progress: 0%
- Reviewer: reviewer
- Acceptance:
  - [ ] Revisar F-08 contra fuentes primarias y registrar versiones y límites de compatibilidad.
  - [ ] Corregir los ejemplos afectados y verificar el comportamiento o dejar explícita la validación pendiente.

### BC-048 | Conductor environment setup

- Priority: P3
- Status: TODO
- Type: tech-debt
- Depends on: none
- Description: Seguimiento F-09 de docs/reports/2026-11-skills-semantic-audit.md. Conductor environment setup: validate workspace-port and Redis isolation, hash collision behavior, setup-script failures and secret symlink preservation in isolated fixtures.
- Scope: skills/ y variantes correspondientes identificadas en F-09; tests y documentación de esas skills.
- Out of scope: ampliaciones ajenas al hallazgo; ejecución externa sin alcance autorizado.
- Progress: 0%
- Reviewer: reviewer
- Acceptance:
  - [ ] Revisar F-09 contra fuentes primarias y registrar versiones y límites de compatibilidad.
  - [ ] Corregir los ejemplos afectados y verificar el comportamiento o dejar explícita la validación pendiente.

### BC-049 | Workflow consistency

- Priority: P3
- Status: TODO
- Type: tech-debt
- Depends on: none
- Description: Seguimiento F-10 de docs/reports/2026-11-skills-semantic-audit.md. Workflow consistency: reconcile API test order, future tester handoff inputs, review axis vocabulary, complexity-auditor routing, RED compile-failure policy, mutation restoration and rollback/enforcement claims against actual runner capabilities.
- Scope: skills/ y variantes correspondientes identificadas en F-10; tests y documentación de esas skills.
- Out of scope: ampliaciones ajenas al hallazgo; ejecución externa sin alcance autorizado.
- Progress: 0%
- Reviewer: reviewer
- Acceptance:
  - [ ] Revisar F-10 contra fuentes primarias y registrar versiones y límites de compatibilidad.
  - [ ] Corregir los ejemplos afectados y verificar el comportamiento o dejar explícita la validación pendiente.

### BC-050 | Orchestration references

- Priority: P3
- Status: TODO
- Type: tech-debt
- Depends on: none
- Description: Seguimiento F-11 de docs/reports/2026-11-skills-semantic-audit.md. Orchestration references: version-check framework templates, distinguish illustrative examples from runnable integrations, and qualify saga compensation versus distributed atomicity.
- Scope: skills/ y variantes correspondientes identificadas en F-11; tests y documentación de esas skills.
- Out of scope: ampliaciones ajenas al hallazgo; ejecución externa sin alcance autorizado.
- Progress: 0%
- Reviewer: reviewer
- Acceptance:
  - [ ] Revisar F-11 contra fuentes primarias y registrar versiones y límites de compatibilidad.
  - [ ] Corregir los ejemplos afectados y verificar el comportamiento o dejar explícita la validación pendiente.

### BC-051 | Maintainer self-review snapshot

- Priority: P3
- Status: TODO
- Type: tech-debt
- Depends on: none
- Description: Seguimiento F-12 de docs/reports/2026-11-skills-semantic-audit.md. Maintainer self-review snapshot: derive runtime dependencies/adapter inventory from current package/source rather than fixed prose; keep the skill out of consumer artifacts.
- Scope: skills/ y variantes correspondientes identificadas en F-12; tests y documentación de esas skills.
- Out of scope: ampliaciones ajenas al hallazgo; ejecución externa sin alcance autorizado.
- Progress: 0%
- Reviewer: reviewer
- Acceptance:
  - [ ] Revisar F-12 contra fuentes primarias y registrar versiones y límites de compatibilidad.
  - [ ] Corregir los ejemplos afectados y verificar el comportamiento o dejar explícita la validación pendiente.

## Archive
### BC-035 | P2 Semantic Verification slice (StackVerifier + regression gatekeeper)

- Priority: P2
- Status: DONE
- Type: feature
- Depends on: none
- Description: Contrato StackVerifier con adaptador TypeScript (tsc → GateResult, unverified si falta la herramienta); gatekeeper en modo regression vs absolute; findCollisionsSemantic con TypeChecker selectivo; mutation gate filtrable por changedLines; doctor --static reporta stack-verifiers.
- Scope: src/core/verification/{stack-verifier,stack-verifiers/typescript,mutation-runner}.ts, src/core/verification/harness/{gatekeeper,symbol-map,state-machine}.ts, src/commands/doctor.command.ts y tests asociados
- Out of scope: policy compiler; más adaptadores de stack; rewrite completo de SYMBOL_MAP con Program; benchmarks de contexto (Fase 6)
- Progress: 100%
- Reviewer: reviewer
- Acceptance:
  - [x] verifyWithStack('typescript') → unverified sin tsc local; passed/failed con tsc
  - [x] checkProductionFiles mode=regression: mejora 15→12 pasa; empeora falla; función nueva over-limit falla
  - [x] findCollisionsSemantic detecta re-export nombrado que el extractor sintáctico omite
  - [x] runMutationGate con changedLines limita mutantes al diff

### BC-034 | P1 Execution Kernel + referential static validation

- Priority: P1
- Status: DONE
- Type: feature
- Depends on: none
- Description: GateResult sustituye booleanos de verifyRedPhase/runDiffMutation; la state-machine persiste transiciones en .harness/state.json; doctor --static valida integridad referencial de workflows; SYMBOL_MAP.json se valida con Zod (BC-030).
- Scope: src/core/verification/harness/{types,state-machine,transition-store,symbol-map}.ts, src/core/ccep/workflow-referential.ts, src/commands/doctor.command.ts y tests asociados
- Out of scope: policy compiler; resume CLI; análisis semántico ts.Program
- Progress: 100%
- Reviewer: reviewer
- Acceptance:
  - [x] HarnessRunner gates devuelven GateResult y la máquina no avanza con status failed
  - [x] Tras execute() existe .harness/state.json con historial de transiciones
  - [x] doctor --static reporta workflow-referential pass en este repo
  - [x] findCollisions falla cerrado ante SYMBOL_MAP inválido

### BC-033 | CI automático + Static Harness Validation slice

- Priority: P0
- Status: DONE
- Type: feature
- Depends on: none
- Description: ci.yml solo tenía workflow_dispatch. Se habilita push/PR. Doctor gana `--static` con checks de schemas especializados, cobertura de matriz (8 runners) y referencias de outputSchema. Hooks fallan cerrados ante JSON inválido. Schemas test-plan/complexity-audit/api-contract/pagespeed-report dejan de ser AgentOutputSchema.
- Scope: .github/workflows/ci.yml, src/commands/doctor.command.ts, src/core/hooks/hook-runner.ts, src/core/ccep/{output-validator,scoped-rules}.ts, src/core/security/target-compatibility.ts, policy.yml, src/validation/schemas.ts
- Out of scope: Execution Kernel GateResult; policy compiler; bench-baseline auto-trigger
- Progress: 100%
- Reviewer: reviewer
- Acceptance:
  - [x] ci.yml dispara en push/PR
  - [x] doctor --static omite spawn del hook runner y valida schemas/matriz
  - [x] PreToolUse con stdin corrupto → deny
  - [x] agy/pi/muse en policy.yml y target-compatibility

### BC-032 | Scope guard incluye untracked y glob seguro

- Priority: P0
- Status: DONE
- Type: bug
- Depends on: none
- Description: git diff --name-only omitía untracked; el glob allowlist no escapaba metacaracteres. Unificado con porcelain=v1 -z compartido con la state-machine.
- Scope: src/core/verification/{scope-guard,git-working-tree,harness/state-machine}.ts, test/scope-guard.test.ts
- Out of scope: análisis semántico de símbolos
- Progress: 100%
- Reviewer: reviewer
- Acceptance:
  - [x] Archivo realmente untracked fuera de scope → violación
  - [x] `**/*.ts` y literales con `+`/`.` se comportan correctamente

### BC-031 | Integridad RDD: registro vincula taskId/phase/outcome

- Priority: P0
- Status: DONE
- Type: bug
- Depends on: none
- Description: isRegisteredReceipt solo comparaba manifestHash; un recibo podía reutilizarse con otro taskId/phase/outcome. El registro ahora vincula metadatos completos y receiptHash canónico; entradas legacy incompletas fallan cerradas.
- Scope: src/core/verification/rdd-receipt.ts, test/rdd-receipt.test.ts
- Out of scope: ancla de confianza fuera del árbol; GateResult en HarnessRunner
- Progress: 100%
- Reviewer: reviewer
- Acceptance:
  - [x] Mismo nonce+manifestHash con taskId/phase/outcome distintos → inválido
  - [x] Entry legacy sin phase/receiptHash → inválido

### BC-028 | Scorecard sin PASS vacío cuando el trabajo ya está commiteado

- Priority: P2
- Status: DONE
- Type: bug
- Depends on: none
- Description: scorecard create --from-diff compara contra git diff HEAD. Si el trabajo ya está commiteado el diff queda vacío, no se mide nada y tests y cc_gain quedan en 2 por defecto, lo que produjo un PASS vacío en BC-026 (2.3 sin evidencia, frente a 2.2 REVISE medido antes del commit). El scorecard debe medirse contra la base del ítem y, si no hay base, marcar los criterios como no medidos en lugar de puntuarlos.
- Scope: src/core/evaluation/{scorecard-signals,scorecard-calculator}.ts, src/commands/{scorecard,openspec}.command.ts (guardar la base en start), estado del ítem en .codeconductor/openspec-state.json y sus tests.
- Out of scope: cambiar PASS_THRESHOLD, los pesos de los criterios, la heurística de cc_gain, o la validación de scorecard record (H11 del informe de flujo).
- Progress: 100%
- Reviewer: reviewer
- Validation: Cinco criterios verificados con RED registrado, 33 tests afectados y 3767 tests de suite pasando; typecheck y lint correctos. Scorecard PASS 2.65, recibo RDD vigente y cierre aprobado expresamente por el usuario.
- Acceptance:
  - [x] openspec start de la primera card de un ítem guarda el HEAD base en el estado del ítem; start posteriores no lo sobrescriben.
  - [x] scorecard create --from-diff compara contra esa base cuando existe, de modo que minimal_diff, tests y cc_gain dan el mismo resultado con el trabajo commiteado o sin commitear.
  - [x] Sin base guardada y con diff vacío, tests y cc_gain quedan marcados como no medidos con una nota explícita, no con 2.
  - [x] El veredicto no puede ser PASS mientras exista algún criterio no medido y sin puntuar a mano con nota; el CLI informa qué criterios faltan.
  - [x] Un test reproduce el caso BC-026: mismo trabajo commiteado y sin commitear produce el mismo veredicto; sin la corrección ese test falla.

### BC-027 | Evidencia TDD roja validada al cerrar la card y registrada

- Priority: P2
- Status: DONE
- Type: tech-debt
- Depends on: none
- Description: El recibo RDD cubre el proyecto entero (coverage 'project') y loadTddSuiteEvidence lo re-hashea en cada consulta, así que la evidencia roja de la card test queda obsoleta en cuanto se implementa. hasTddRunnerEvidence devuelve false para cualquier ítem ya implementado (verificado con BC-025 y BC-026), analyze emite TDD_EVIDENCE_MISSING y el criterio tests del scorecard no es medible. La frescura debe exigirse al cerrar la card test, persistirse y reutilizarse después sin re-hashear.
- Scope: src/core/verification/{verification-runner,rdd-receipt}.ts, src/commands/{openspec,tdd}.command.ts (done de la card test), src/core/openspec/spec-analyzer.ts, src/core/evaluation/scorecard-signals.ts y sus tests.
- Out of scope: cambiar el algoritmo de hash del recibo o su cobertura 'project', el recibo RDD verde (sigue exigiendo frescura contra el candidato), y los hallazgos H10 y H11 de docs/reports/2026-10-openspec-flujo-inconsistente.md.
- Progress: 100%
- Reviewer: reviewer
- Validation: Cinco criterios verificados en 29b0465; revisión funcional completada y cierre aceptado expresamente por el usuario. La decisión humana no sustituye la evidencia RED histórica. Ver auditoría.
- Acceptance:
  - [x] openspec done de la card test valida el recibo rojo contra el proyecto actual y persiste un registro de validación con taskId, evidenceId y timestamp; un rojo obsoleto en ese momento sigue rechazando done.
  - [x] hasTddRunnerEvidence(red) acepta un rojo con registro de validación coincidente aunque el proyecto haya cambiado después, o cuyo recibo siga fresco; rechaza evidencia obsoleta y sin registro, o con registro de otro taskId, nonce o manifestHash distintos.
  - [x] hasTddRunnerEvidence(green) sigue exigiendo recibo vigente contra el candidato actual.
  - [x] openspec analyze y scorecard create dejan de emitir TDD_EVIDENCE_MISSING cuando hay rojo registrado y verde vigente, y lo siguen emitiendo si falta cualquiera de los dos.
  - [x] Un test reproduce el caso: capturar rojo, cerrar la card test, modificar un archivo ajeno y comprobar que el rojo sigue aceptado; sin la corrección ese test falla.

### BC-019 | Gestor de harness seguro y CLI de mantenimiento

- Priority: P0
- Status: DONE
- Type: feature
- Depends on: none
- Description: Convertir la instalación de CodeConductor en un gestor de harness auditable: preservar configuraciones gestionadas que el usuario modificó, registrar hashes de instalación, exponer setup/version/status y jerarquizar la ayuda.
- Scope: BACKLOG.md, package.json, scripts/build.ts, scripts/generate-cli-docs.ts, docs/{generated,getting-started,cli,concepts,development}/, src/cli/{execute,router,command-registry}.ts, src/commands/{init,install,update,setup,status,version,onboarding}.command.ts, src/core/{install,presets/update-checker}.ts y tests de CLI/estado.
- Out of scope: autoactualizar npm, aplicar una fusión YAML semántica automática ante conflictos, o publicar man pages en el sistema.
- Progress: 100%
- Reviewer: reviewer
- Validation: Ocho criterios verificados; cards recuperadas del commit 84b4fc5 y cierre aceptado expresamente por el usuario. Se conservan las mediciones históricas y sus límites. Ver auditoría.
- Acceptance:
  - [x] init e install registran hashes SHA-256 y versiones para cada archivo gestionado.
  - [x] update no sobrescribe council.yml ni policy.yml modificados localmente sin --force y devuelve un conflicto explícito.
  - [x] update planifica, hace backup y revierte las escrituras aplicadas si una actualización falla.
  - [x] version informa CLI, estado del harness, targets y skills tanto en humano como JSON; --version conserva la salida corta.
  - [x] status informa instalación, targets, configuración, actualizaciones y archivos gestionados modificados sin ejecutar doctor.
  - [x] setup admite --target, --locale, --yes y --dry-run; el dry-run no escribe y la ruta normal inicializa, instala y ejecuta diagnóstico.
  - [x] help y --help son jerárquicos; install preset --help y help install preset muestran ayuda específica.
  - [x] El inventario declarativo genera la ayuda, docs compactos incluidos en npm y completions bash/zsh/fish/powershell.


### BC-013 | Cerrar el loop OpenSpec (start/done/block/archive)

- Priority: P0
- Status: DONE
- Type: feature
- Depends on: none
- Description: El CLI OpenSpec tenia validate/scan/plan/status/next pero no llamaba las transiciones de BACKLOG.md ni el estado de las TaskCards. Hay que cerrar el ciclo de entrega con start, done, block y archive.
- Scope: src/commands/openspec.command.ts, src/core/openspec/openspec-state.ts, src/cli/router.ts y tests de comando.
- Out of scope: openspec sync, ejecutar agentes al cerrar una card, husky en este repo.
- Progress: 100
- Reviewer: reviewer
- Acceptance:
  - [x] openspec start mueve la card a doing y el item a IN_PROGRESS
  - [x] openspec done marca la card done y calcula Progress; todas done con reviewRequired pasan a REVIEW
  - [x] openspec block exige --reason y deja el item BLOCKED
  - [x] openspec archive exige cards done, evidencia de review si aplica, y mueve el change folder
  - [x] Transiciones ilegales (IN_PROGRESS a PLANNED) fallan con exit 1

### BC-014 | Quorum, roster, confidence y critical findings del council

- Priority: P0
- Status: DONE
- Type: feature
- Depends on: none
- Description: Majority ignoraba roster, trataba confidence ausente como 1.0 y no miraba findings critical. El consenso debe fallar cerrado y el gate CI es ccep consensus.
- Scope: src/domain/council/council-consensus.ts, schemas ConsensusConfig, ccep consensus CLI, council.yml security-reviewer.
- Out of scope: comando top-level cc council, cambiar umbrales 0.6/0.7.
- Progress: 100
- Reviewer: reviewer
- Acceptance:
  - [x] validateBallotBox corre antes de majority y unanimous
  - [x] Majority sin roster exige 3 verdicts o ESCALATED
  - [x] Confidence ausente escala; no default 1.0
  - [x] criticalFindingsPolicy default escalate; critical de seguridad deriva veto
  - [x] ccep consensus --input @verdicts.json sale 0/1/2

### BC-015 | TaskCard ejecutable (requiredFields y schema canonico)

- Priority: P1
- Status: DONE
- Type: feature
- Depends on: none
- Description: taskCard.requiredFields existia en 10 perfiles sin consumidores. CanonicalTaskCard debe ser la fuente de verdad de delivery y el gate ccep taskcard debe rechazar cards incompletas.
- Scope: CanonicalTaskCardSchema, src/core/ccep/task-card-validator.ts, adapters Canonical/Pipeline, classifyRisk, paridad YAML/TS.
- Out of scope: parsear markdown de docs/task-card-template.md, colapsar OpenspecTaskCardSchema en Canonical, borrar profiles.ts.
- Progress: 100
- Reviewer: reviewer
- Acceptance:
  - [x] Canonical exige type y persiste boundaries, requiresHumanReview y requiresTests
  - [x] validateTaskCardForProfile aplica requiredFields, draft, high-risk y AC no vagos
  - [x] ccep taskcard --command <wf> --input @card.json sale 1 si hay issues
  - [x] Round-trip Canonical a Pipeline no pierde scope.out
  - [x] classifyRisk marca migracion, API publica y auth/pagos como high independiente de P0
  - [x] taskCard YAML coincide con WORKFLOW_PROFILES en los 10 perfiles

### BC-016 | Registry de council-verdict fail-closed

- Priority: P1
- Status: DONE
- Type: feature
- Depends on: none
- Description: SCHEMA_REGISTRY mapeaba council-verdict a AgentOutputSchema y un nombre desconocido caia en AgentOutput. Eso daba verde falso. Hay que registrar el agregado y fallar si el nombre no existe.
- Scope: src/core/ccep/output-validator.ts, prompt-compiler stub, tests de completitud YAML a registry.
- Out of scope: schemas Zod dedicados para test-plan o complexity-audit.
- Progress: 100
- Reviewer: reviewer
- Acceptance:
  - [x] council-verdict valida contra CouncilVerdictSchema
  - [x] Un schema desconocido no cae en AgentOutput
  - [x] Todo outputSchema de workflows YAML esta en el registry
  - [x] {status:success, confidence:1} no valida como council-verdict

### BC-017 | Drift backlog frente a TaskCards

- Priority: P2
- Status: DONE
- Type: feature
- Depends on: BC-013
- Description: Las cards de OpenSpec no recordaban un hash del item. Si BACKLOG.md cambiaba, plan reutilizaba status stale. Hay que invalidar cards drifted y reportar un cambio de tddRequired.
- Scope: backlog-planner.ts, OpenspecTaskCardSchema itemHash, handlePlan lee itemSnapshots.
- Out of scope: regenerar prompts de agentes automaticamente.
- Progress: 100
- Reviewer: reviewer
- Acceptance:
  - [x] Cada card guarda itemHash del snapshot del item
  - [x] plan resetea a pending las cards cuyo hash cambio
  - [x] Un cambio de tddRequired reporta fases reordenadas y cards reseteadas
  - [x] handlePlan consulta itemSnapshots escritos por scan

### BC-018 | Gates de validacion (version, cobertura, lint, compile skipped)

- Priority: P2
- Status: DONE
- Type: feature
- Depends on: none
- Description: CC-08 esperaba version 1.0.0 en current-status y el doc seguia en 0.5.0. Faltaba suelo de cobertura, lint stdlib y compileCheck skipped explicito.
- Scope: docs/current-status.md, bunfig.toml, scripts/lint.ts, CI, plantilla pre-commit, loop-engine compile skip.
- Out of scope: Biome/ESLint, husky en este repo, subir el umbral de cobertura por encima del suelo actual.
- Progress: 100
- Reviewer: reviewer
- Acceptance:
  - [x] current-status declara la version de package.json y CC-08 pasa
  - [x] check:coverage fija el suelo agregado al 70% y CI falla si baja (bunfig no usa coverageThreshold: bun lo aplica por archivo)
  - [x] bun run lint corre scripts/lint.ts y el hook pre-commit incluye lint
  - [x] compileCheck omitido reporta skipped con motivo, no un compile limpio silencioso

### BC-026 | Migrar el resto de skills de stack duplicadas a shared-skills.yml

- Priority: P3
- Status: DONE
- Type: tech-debt
- Depends on: none
- Description: Tras BC-auditoría de seguridad y paridad de agentes (2026-09), 14 skills más (laravel-specialist, php-pro, spring-boot-kotlin, sqlalchemy, django-testing, pagespeed-perf, pagespeed-insights, security, entre otras) siguen presentes como copias manuales duplicadas en varios targets sin la protección de src/presets/shared-skills.yml + sync:skills. Hoy son idénticas entre targets, pero sin ese mecanismo pueden divergir igual que python, django-orm, spring-boot-feature, jpa-postgres y api-versioning ya divergieron antes de promoverse a canónicas.
- Scope: Inventariar cada skill duplicada sin protección, confirmar que sus copias por target son byte-idénticas (o elegir la más completa si ya divergió), promoverla a skills/<name>/SKILL.md y registrarla en src/presets/shared-skills.yml.
- Out of scope: Las skills con bloque `paths:` de auto-attach específico de Cursor (ya resueltas con targets parciales); cambiar el contenido técnico de cualquier skill.
- Progress: 100%
- Reviewer: reviewer
- Acceptance:
  - [x] Cada skill de stack duplicada sin protección queda listada en shared-skills.yml con su targets correcto
  - [x] bun run sync:skills && bun run scripts/check-drift.ts sale limpio tras la migración
  - [x] Ninguna copia por target pierde contenido (diff vacío entre versión pre-migración y post-sync, salvo la elegida como base en casos ya divergidos)

### BC-025 | Evaluación de adopción y guía de flujos diarios

- Priority: P2
- Status: DONE
- Type: tech-debt
- Depends on: BC-022, BC-023, BC-024
- Description: Evaluar ODD contra la línea base y documentar la selección, reanudación, límites y promoción segura del flujo.
- Scope: `src/core/evaluation/`, `eval/suites/`, `test/`, `README.md`, `docs/`, `BACKLOG.md`, `.codeconductor/`.
- Out of scope: Declarar ahorro sin medición o descontinuar OpenSpec/SDD.
- Progress: 100%
- Reviewer: reviewer
- Acceptance:
  - [x] Una suite repetible compara coste/contexto y calidad con criterios publicados.
  - [x] ODD sólo pasa a recomendado por defecto si no empeora aceptación, tests o findings frente a la línea base.
  - [x] La guía explica cuándo usar ODD, OpenSpec, TDD y council, y cómo volver al flujo formal.

### BC-023 | Semántica ODD canónica y paridad de presets

- Priority: P1
- Status: DONE
- Type: feature
- Depends on: BC-021
- Description: Entregar ODD desde una fuente canónica y adaptarlo por capacidades de Codex, Claude, Cursor, Gemini, OpenCode, Agy y Pi.
- Scope: fuentes de preset, renderer, capability matrix, router/ask y pruebas de paridad.
- Out of scope: Homogeneizar manualmente todo el prose histórico, asumir subagentes/hook/MCP en todos los runners, o cambiar sus configuraciones privadas.
- Progress: 100%
- Reviewer: reviewer
- Acceptance:
  - [x] Cada target instalado ofrece la misma selección de ruta ODD o declara una limitación explícita y comprobada.
  - [x] La generación respeta la sintaxis de invocación y las capacidades declaradas por target.
  - [x] Las instrucciones de handoff no repiten request/transcript y enlazan el ledger y la evidencia.

### BC-022 | Ensamblado de contexto y reanudación con presupuesto observable

- Priority: P1
- Status: DONE
- Type: feature
- Depends on: BC-021
- Description: Reducir repetición entre agentes montando contexto mínimo desde ledger, scope, memoria y evidencia, y reusar compacción posterior a TDD.
- Scope: contexto/compacción/memoria, compilación CCEP, contratos de handoff y tests de límites/reanudación.
- Out of scope: Inyectar el workspace completo, borrar historial del usuario, o bloquear por tokens no medidos.
- Progress: 100%
- Reviewer: reviewer
- Acceptance:
  - [x] El orden, procedencia y límite de bytes de cada fragmento de contexto son deterministas y verificables.
  - [x] RED/GREEN aprobado se propaga como resumen y evidencia, no como transcript completo.
  - [x] Una reanudación con cambios externos detecta divergencia y pide la mínima decisión necesaria.
  - [x] Los proveedores sin telemetría dejan el coste como unknown y nunca como cero.

### BC-024 | Council proporcional con recibo de candidato

- Priority: P1
- Status: DONE
- Type: feature
- Depends on: BC-020
- Description: Reducir coste de review rutinario seleccionando un panel aplicable y vinculando cada veredicto al mismo candidato congelado, sin debilitar veto ni quorum.
- Scope: `src/domain/council/council-spec.ts`, `src/domain/council/council-consensus.ts`, `src/validation/schemas.ts`, `src/core/evaluation/outcome-store.ts`, `test/unit/domain/council/council-spec.test.ts`, `test/unit/domain/council/council-consensus.test.ts`, `test/unit/commands/ccep-consensus.test.ts`, `test/agent-contract-validation.test.ts`, `test/outcome-store.test.ts`, `BACKLOG.md`, `.codeconductor/openspec-state.json`, `.codeconductor/events.jsonl`.
- Out of scope: Eliminar reviewer, security-reviewer, complexity-auditor o los gates de riesgo actuales.
- Progress: 100%
- Reviewer: reviewer
- Acceptance:
  - [x] El panel se deriva determinísticamente de tipo, riesgo y scope, y se registra como expectedAgentIds.
  - [x] Todos los votos agregados referencian el mismo hash de diff/commit; una discrepancia falla cerrada.
  - [x] Señales de seguridad incluyen security-reviewer y preservan security/compliance veto.
  - [x] Quorum, críticos y ausencia de roles tienen pruebas de regresión.

### BC-021 | Perfil ODD y Delivery Ledger recuperable

- Priority: P0
- Status: DONE
- Type: feature
- Depends on: BC-020
- Description: Añadir una ruta ODD opt-in que use CCEP y un único Delivery Ledger de CodeConductor sólo para trabajo sustancial autorizado.
- Scope: `BACKLOG.md`, `.codeconductor/`, `README.md`, `src/cli/router.ts`, `src/commands/odd.command.ts`, `src/core/ccep/command-parser.ts`, `src/core/ccep/profiles.ts`, `src/core/ccep/workflows/odd.yml`, `src/core/delivery/delivery-ledger.ts`, `src/core/openspec/openspec-generator.ts`, `src/core/openspec/spec-quality.ts`, `src/validation/schemas.ts`, `presets/cursor/commands/cc/odd.md`, `presets/claude/commands/cc/odd.md`, `presets/opencode/commands/cc-odd.md`, `presets/agy/workflows/cc-odd.md`, `test/odd-ledger.test.ts`, `test/cc08-cli-contracts.test.ts`, `test/ccep/command-parser.test.ts`, `test/ccep/schemas.test.ts`, `test/ccep/workflow-profile.test.ts`, `test/ccep/preset-bootstrap.test.ts`, `test/unit/core/ccep/command-parser.test.ts`, `test/unit/core/ccep/task-card-parity.test.ts`.
- Out of scope: Copiar `odd/tasks`, instalar Engram/MCP, sustituir BACKLOG.md u OpenSpec, o cambiar el runtime experimental de ocho fases.
- Progress: 100%
- Reviewer: reviewer
- Acceptance:
  - [x] Una solicitud de sólo lectura y un cambio pequeño no crean ledger.
  - [x] Un cambio sustancial crea un único ledger antes de la primera escritura con objetivo, scope, tareas, aceptación, evidencia y next step.
  - [x] CCEP valida ledger y Task Card; el riesgo y ConfirmationGate existentes continúan aplicándose.
  - [x] La reanudación reconcilia ledger, árbol y punteros de memoria sin sobrescribir conflictos.

### BC-020 | Línea base de coste y selección de ruta para ODD

- Priority: P0
- Status: DONE
- Type: feature
- Depends on: none
- Description: Definir la clasificación de coordinación (pequeño, ODD rastreado u OpenSpec explícito) sin alterar los gates de riesgo, y capturar una línea base comparable de contexto, tokens, handoffs, checks y calidad.
- Scope: `AGENTS.md`, `BACKLOG.md`, `.codeconductor/`, `docs/odd-integration-plan.md`, `docs/agent-scorecard.md`, `src/core/ccep/`, `src/core/evaluation/`, `src/commands/scorecard.command.ts`, `src/cli/router.ts`, `src/validation/schemas.ts`, `test/odd-baseline.test.ts`, `test/evaluation/scorecard-signals.test.ts`.
- Out of scope: Crear el workflow ODD, cambiar rutas existentes o imponer límites de tokens donde el runner no los reporte.
- Progress: 100%
- Reviewer: reviewer
- Acceptance:
  - [x] La selección de ruta distingue autorización, coordinación y riesgo, y conserva los gates high-risk existentes.
  - [x] Un scorecard puede registrar ruta, bytes de contexto, tokens conocidos/desconocidos, handoffs, checks y resultado sin falsos ceros.
  - [x] Una suite de muestra compara al menos cambios pequeños, delivery rastreado y OpenSpec con el mismo formato de evidencia.


### BC-012 | Router /cc:ask que recomienda el slash command correcto

- Priority: P3
- Status: DONE
- Type: feature
- Depends on: BC-001
- Description: Portar ask-matt como router de baja prioridad que, dado un problema en lenguaje natural, recomienda el slash command adecuado entre feature, fix, refactor, review, tdd-cycle y openspec.
- Scope: Definir /cc:ask apoyado en /cc:help con el catálogo de flujos.
- Out of scope: Ejecutar automáticamente el flujo recomendado sin confirmación humana.
- Progress: 100
- Reviewer: reviewer
- Acceptance:
  - [x] /cc:ask mapea un problema en lenguaje natural a un slash command concreto
  - [x] La recomendación justifica por qué ese flujo encaja con el problema
  - [x] El catálogo de flujos permanece alineado con los comandos disponibles

### BC-011 | Comando /cc:handoff para traspaso entre sesiones

- Priority: P2
- Status: DONE
- Type: feature
- Depends on: none
- Description: /cc:handoff ya existe y genera `.codeconductor/sessions/handoff.md` con estado, archivos tocados y próximo comando; falta que declare explícitamente el context_scope recomendado para la próxima sesión y verificación de que una sesión nueva puede retomar el trabajo solo con ese documento.
- Scope: Actualizar presets/claude/commands/cc/handoff.md (archivo fuente versionado; .claude/commands/cc/handoff.md es una copia local gitignored) para declarar el context_scope (isolated/continuation/full) recomendado para la próxima sesión.
- Out of scope: Rediseñar el resto del documento de handoff; "compaction hook" y "context-injector" como módulos separados (no existen en este repo).
- Progress: 100
- Reviewer: reviewer
- Acceptance:
  - [x] /cc:handoff produce un documento de handoff con el estado y los próximos pasos
  - [x] El documento declara el context_scope recomendado para la próxima sesión
  - [x] Una sesión nueva puede retomar el trabajo solo con el handoff

### BC-010 | Gate pre-commit typecheck y test adaptado a Bun

- Priority: P1
- Status: DONE
- Type: feature
- Depends on: none
- Description: Portar setup-pre-commit adaptado a stdlib-first; un hook pre-commit mínimo que corre bun run typecheck y bun test sin añadir Husky ni lint-staged salvo que el proyecto destino ya los use.
- Scope: Plantilla de hook pre-commit y documentación del gate para agentes.
- Out of scope: Imponer Prettier o lint-staged como dependencia obligatoria.
- Progress: 100
- Reviewer: reviewer
- Acceptance:
  - [x] El hook pre-commit ejecuta typecheck y test antes de permitir el commit
  - [x] El gate no añade dependencias externas cuando el proyecto no las tiene
  - [x] Un commit con typecheck fallido queda bloqueado por el hook

### BC-009 | Hook PreToolUse que bloquea git destructivo

- Priority: P0
- Status: DONE
- Type: feature
- Depends on: none
- Description: Portar git-guardrails-claude-code como hook PreToolUse sobre Bash que intercepta y bloquea git push, reset --hard, clean -f, branch -D y checkout/restore de árbol, con exit code 2.
- Scope: Script de guardrail y wiring en presets/**/hooks.json; materializa la regla de no push directo desde agentes.
- Out of scope: Bloquear comandos no relacionados con git.
- Progress: 100
- Reviewer: reviewer
- Acceptance:
  - [x] El hook bloquea git push y git reset --hard con exit code 2
  - [x] El mensaje de bloqueo indica que el agente no tiene autoridad sobre esos comandos
  - [x] La lista de patrones bloqueados es editable por el usuario del preset

### BC-008 | Secuencia expand-contract para refactors amplios en /cc:refactor

- Priority: P2
- Status: DONE
- Type: refactor
- Depends on: BC-006
- Description: Portar el caso wide-refactor de to-tickets como secuencia expand, migrate por lotes y contract para cambios cuyo blast radius rompe muchos call sites, usando cc impact para dimensionar el radio.
- Scope: Actualizar presets/claude/commands/cc/refactor.md (archivo fuente versionado; .claude/commands/cc/refactor.md es una copia local gitignored) con la secuencia y su relación con Depends on.
- Out of scope: Refactors verticales normales que sí caben en un tracer bullet.
- Progress: 100
- Reviewer: reviewer
- Acceptance:
  - [x] /cc:refactor distingue refactor amplio de rebanada vertical por blast radius
  - [x] La secuencia expand-migrate-contract mantiene el árbol verde entre lotes
  - [x] `cc impact` cuantifica el blast radius antes de secuenciar los lotes

### BC-007 | Gate de grilling en el rol Task Coach

- Priority: P2
- Status: DONE
- Type: feature
- Depends on: BC-002
- Description: Reforzar el rol Task Coach y el paso 1 de /cc:feature con la mecánica grill (entrevista relentless que estresa supuestos) antes de aceptar el Task Card, apoyándose en el ConfirmationGate de cc ccep.
- Scope: Actualizar el contrato del rol Task Coach y .claude/commands/cc/feature.md.
- Out of scope: Añadir un motor de preguntas nuevo fuera de ccep.
- Progress: 100
- Reviewer: reviewer
- Acceptance:
  - [x] El Task Coach estresa supuestos antes de aceptar el Task Card
  - [x] Un Task Card con preguntas abiertas detiene el flujo vía ConfirmationGate de ccep
  - [x] El Task Card final cubre los seis campos requeridos sin ambigüedad

### BC-006 | Planificación tracer-bullet con aristas bloqueantes

- Priority: P1
- Status: DONE
- Type: feature
- Depends on: none
- Description: Documentar y anclar la mecánica de to-tickets (rebanadas verticales tracer-bullet con aristas bloqueantes) sobre los items BC-NNN y el campo Depends on, en /cc:openspec y cc goal.
- Scope: Guía de planificación y ajuste de .claude/commands/cc/openspec.md; se apoya en la validación de dependencias existente.
- Out of scope: Integrar issue trackers externos como GitHub o Linear.
- Progress: 100
- Reviewer: reviewer
- Acceptance:
  - [x] La guía define tracer bullet como rebanada vertical demoable del tamaño de un contexto
  - [x] Las aristas bloqueantes se expresan como Depends on entre items BC-NNN
  - [x] `cc openspec validate` confirma ausencia de ciclos y dependencias desconocidas

### BC-005 | TDD por seams y checklist de anti-patrones en /cc:tdd-cycle

- Priority: P1
- Status: DONE
- Type: feature
- Depends on: BC-002
- Description: Portar la skill tdd para acordar los seams antes de escribir tests y añadir el checklist de anti-patrones (implementation-coupled, tautológico, horizontal slicing) al rol Tester.
- Scope: Actualizar .claude/commands/cc/tdd-cycle.md y el contrato del rol Tester.
- Out of scope: Cambiar el runner de tests del proyecto.
- Progress: 100
- Reviewer: reviewer
- Acceptance:
  - [x] El flujo acuerda explícitamente los seams antes de escribir cualquier test
  - [x] El rol Tester verifica los tres anti-patrones antes de declarar tests listos
  - [x] Cada ciclo respeta red-before-green con una sola rebanada vertical

### BC-004 | Gate de loop rojo reproducible en /cc:fix

- Priority: P0
- Status: DONE
- Type: feature
- Depends on: none
- Description: Portar la fase 1 de diagnosing-bugs como gate obligatorio en /cc:fix; antes de hipotetizar hay que construir un comando tight y red-capable que maneje la ruta real del bug y afirme el síntoma exacto del usuario.
- Scope: Actualizar .claude/commands/cc/fix.md para bloquear la implementación hasta tener el loop; anclar el loop como check de cc verify.
- Out of scope: Automatizar la construcción del loop; sigue siendo trabajo del agente.
- Progress: 100
- Reviewer: reviewer
- Acceptance:
  - [x] /cc:fix exige un comando reproducible corrido al menos una vez antes de hipotetizar
  - [x] El loop documentado es determinista y afirma el síntoma exacto del usuario
  - [x] `cc verify --task <id>` refleja el loop rojo como evidencia de verificación

### BC-003 | Revisión de dos ejes en /cc:review

- Priority: P1
- Status: DONE
- Type: feature
- Depends on: BC-001
- Description: Extender /cc:review con la separación de code-review en ejes Standards y Spec, ejecutados como sub-agentes paralelos, incorporando el baseline de code smells de Fowler y sin rerankear entre ejes.
- Scope: Actualizar .claude/commands/cc/review.md y el rol Reviewer; registrar verdicto con cc scorecard.
- Out of scope: Cambiar el motor de scorecard o los pesos de evaluación.
- Progress: 100
- Reviewer: reviewer
- Acceptance:
  - [x] /cc:review ejecuta los ejes Standards y Spec en sub-agentes separados
  - [x] El eje Standards aplica el baseline de code smells salvo override documentado del repo
  - [x] El verdicto se registra con `cc scorecard record --verdict PASS|REVISE|REJECT`

### BC-002 | CONTEXT.md como glosario de dominio y criterios ADR

- Priority: P1
- Status: DONE
- Type: feature
- Depends on: none
- Description: Portar domain-modeling estableciendo CONTEXT.md como glosario puro (sin detalles de implementación) y los tres criterios para crear un ADR (difícil de revertir, sorprendente sin contexto, resultado de un trade-off real).
- Scope: CONTEXT.md raíz y plantilla ADR bajo docs/adr; vocabulario consumible por Task Coach, Architect y Tester.
- Out of scope: Migrar toda la terminología histórica del repo de una vez.
- Progress: 100
- Reviewer: reviewer
- Validation: Se conserva como histórico por decisión del usuario; CONTEXT.md, docs/adr/template.md y su test están vacíos. No se reabre ni se afirma nueva evidencia de cumplimiento.
- Acceptance:
  - [x] CONTEXT.md existe y contiene solo glosario sin detalles de implementación
  - [x] La plantilla ADR documenta las tres condiciones de creación
  - [x] Un término ambiguo del dominio queda resuelto y registrado en CONTEXT.md

### BC-001 | Rúbrica writing-for-agents para auditar prompts de agentes

- Priority: P1
- Status: DONE
- Type: tech-debt
- Depends on: none
- Description: Portar la disciplina de writing-for-agents como rúbrica de revisión de los contratos de agente y slash commands (punteros de contexto, disclosure progresiva, leading words, criterios de completitud, positivo sobre negación).
- Scope: Rúbrica en docs y checklist aplicable a CLAUDE.md, .claude/commands/** y presets/**.
- Out of scope: Reescritura masiva de todos los prompts en un solo item.
- Progress: 100
- Reviewer: reviewer
- Validation: Se conserva como histórico por decisión del usuario; la auditoría no localizó la rúbrica prometida. No se reabre ni se afirma nueva evidencia de cumplimiento.
- Acceptance:
  - [x] Existe un checklist de auditoría de prompts documentado en docs/
  - [x] La revisión detecta al menos un no-op o una negación convertible a positivo en los slash commands actuales
  - [x] El checklist referencia los criterios de completitud verificables por paso
