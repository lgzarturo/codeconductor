# Auditoría de eficiencia del framework — Plan de mejoras

Fecha: 2026-12-20. Alcance: slash commands (`cc-*`), roles, CCEP, loops,
reviews, worktree, handoff y gestión de contexto. Objetivo: eliminar la
sobre-ingeniería, reducir consumo de tokens e iteraciones innecesarias, y
hacer que el agente obedezca instrucciones directas sin fricción.

## Resumen ejecutivo

El framework funciona pero paga un impuesto alto por defecto: worktree
obligatorio, 2–4 STOPs humanos por flujo, reviews multi-agente siempre
encendidas, loops de auto-reparación sin presupuesto global visible, y
boilerplate copiado en cada skill. Ningún flujo low-risk tiene un camino
barato. El handoff existe pero solo en un preset. La evidencia propone 10
mejoras en 3 prioridades, todas con criterio de aceptación verificable.

## Inventario auditado (conteos reales)

| Elemento | Conteo | Dónde |
| --- | --- | --- |
| Menciones `worktree` obligatorio | 34 | skills cc-*, presets/agy, AGENTS.md |
| Gates `STOP` / espera humana | 47 | skills cc-* (.agents + .codex) |
| Skills con CCEP bootstrap repetido | 22 | .codex/skills + presets/agy |
| Skills con boilerplate web-scope | 13 | .agents + .codex |
| Workflows en presets/agy | 26 | presets/agy/workflows/ |
| Skills cc-* que faltan en preset muse | 13 | incluye handoff, iterative, openspec, triage |
| Llamadas CLI distintas en openspec | 15+ | validate, scan, status, plan, start, done… |
| Tests del framework | 281 | 86 en ccep/council/loop/openspec/tdd |

## Hallazgos

### H1. Worktree incondicional (alto impacto)

`Implementer creates a Git Worktree before touching any file` aparece en
feature, fix (2 rutas), refactor, security (2 rutas), iterative y openspec.
Un fix low-risk de una línea paga: crear worktree, trabajar aislado,
reportar ruta, y limpieza posterior. El costo es fijo aunque el riesgo
sea mínimo.

Evidencia: 34 coincidencias (`grep -ri worktree`); regla también en el
rol Implementer de las reglas globales (paso 0 obligatorio).

### H2. STOPs humanos excesivos (alto impacto)

47 STOPs. `cc-feature`: 2 STOPs + 1 por CRITICAL. `cc-tdd-cycle`: STOP
tras RED y tras GREEN. `cc-refactor`: 4 STOPs (cobertura, plan, riesgo
nuevo, regresión). Cada STOP implica re-hidratar contexto al retomar, y
bloquea instrucciones directas del tipo "hazlo ya".

### H3. Reviews costosas y duplicadas (alto impacto)

Tres capas que se solapan:

1. `cc-review`: security-reviewer + reviewer + re-review completo
   (`invoke /cc:review again on the same target`).
2. `cc-iterative`: council de 6 agentes (Architecture, Security, Product,
   Delivery, DataOps, Devil) + veto + `Return to Step 5` si hay CRITICAL.
3. Rol Reviewer: 10 ejes + modelo de dos ejes (Standards con 15 code
   smells Fowler + Spec).

Seguridad se revisa hasta 3 veces (security-reviewer, eje Security,
miembro Security del council). El re-review re-analiza el diff completo
en vez del delta.

### H4. Loops sin presupuesto global (alto impacto)

`Loop Agent Mode` permite 3 auto-correcciones implementer→tester.
`cc-iterative` suma 3 repair cycles + loop council→Step 5 sin contador
visible. `cc-spec-mutation` re-ejecuta la suite por cada mutante y
permite 3 vueltas con rollback. `LoopConfig.maxTokenBudget` existe en
`src/core/loop/loop-engine.ts` pero ningún prompt lo menciona ni lo
reporta. El agente itera herramientas hasta el tope mecánico, no hasta
un presupuesto entendido.

### H5. CCEP bootstrap por fase (impacto medio-alto)

22 skills repiten: `ccep profile` + N×`ccep compile` (uno por fase) +
`ccep evaluate`. Un flujo de 7 fases emite ~9 llamadas CLI antes de
producir valor, y cada subagente recibe un prompt compilado completo.
No hay modo single-shot ni caché de perfil por sesión.

### H6. Boilerplate copiado en cada skill (impacto medio)

Bloque web-scope (~10 líneas) + android-scope (~9 líneas) en 13
archivos; bootstrap CCEP (~8 líneas) en 22; quality gates OpenSpec
duplicados en iterative y openspec. Cada skill carga 30–50 líneas de
overhead antes de la primera instrucción útil, y cada cambio global
exige editar N copias (hoy vía codegen: `inject-ccep-bootstrap.ts`,
`render-agent-commands.ts`).

### H7. Contexto sin contrato entre fases (alto impacto)

`cc-feature` Completion pide re-emitir Task Card + Plan + Implementation
+ Coverage + Review completos: el artefacto más caro del flujo se
duplica al final. `buildHandoffEnvelope`
(`src/core/ccep/handoff-envelope.ts`, 46 líneas) ya define lo correcto
—omite conversación y tool output— pero `cc-handoff` solo existe en el
preset codex: faltan 13 skills cc-* en `.agents/skills` (muse),
incluidos handoff, iterative, openspec, triage y explore.
`compaction-hook.ts` solo compacta `history.jsonl` de TDD, no el
contexto del agente. `context_scope` (isolated/continuation/full) vive
solo en reglas globales, no en el proyecto ni en skills muse.

### H8. El workflow desobedece al usuario (alto impacto)

`using-cc-skills`: `Skipping the workflow is a defect`. Implementer:
`Any deviation requires a new Technical Plan approval`. Múltiples
`Do not proceed without written approval`. No existe jerarquía
explícita instrucción-usuario > workflow, ni fast-path (`--no-gates`,
"directo"). Si el usuario pide ejecución directa, el agente debe violar
el texto del skill o friccionar.

### H9. Workflows solapados (impacto medio)

26 workflows: feature, iterative, openspec, build, pipeline,
spec-mutation, tdd-cycle, prototype, council… feature vs iterative vs
openspec solapan ~80% (Task Card → plan → test → implement → review).
`using-cc-skills` no los lista todos ni da árbol de decisión. Elegir
mal cuesta un flujo entero.

### H10. Verificación redundante por fase (impacto medio)

RDD exige receipt para implementación, test, review, handoff Y delivery
(`Receipt integrity` en AGENTS.md). OpenSpec suma validate + analyze +
verify + scorecard create/record + regression + tdd capture RED/GREEN.
Un flujo high puede emitir 8–10 artefactos de evidencia. No hay niveles
de evidencia por riesgo: low-risk paga casi lo mismo que high-risk.

## Plan de mejoras

### P0 — Hacer barato el caso común (implementar primero)

**M1. Worktree condicional por riesgo.** Regla nueva: worktree solo si
high-risk, o medium con >2 archivos, o el usuario lo pide. Low-risk y
medium de 1–2 archivos trabajan en rama directa. Cambiar las 34
menciones a una referencia única: `Ver §worktree en using-cc-skills`.
Archivos: skills cc-feature, cc-fix, cc-refactor, cc-security,
cc-iterative, cc-openspec, presets/agy, rol Implementer. Aceptación:
un fix low-risk no crea worktree; un test lo verifica.

**M2. Jerarquía instrucción-usuario > workflow + fast-path.** Añadir a
cada skill cc-* y a AGENTS.md: "Una instrucción explícita del usuario
(hazlo directo, sin preguntas, salta X) colapsa los gates afectados sin
pedir aprobación". Añadir flag `$ARGUMENTS --fast`: ejecuta sin STOPs y
reporta resumen al final. Reescribir `Skipping the workflow is a
defect` como `Skipping the workflow without user request is a defect`.
Aceptación: "implémentalo directo" ejecuta sin STOPs.

**M3. Colapsar STOPs: una aprobación por flujo low/medium.** Task Card
+ Plan se presentan juntos en un solo gate para low/medium; high
mantiene 2 gates. `cc-tdd-cycle`: RED/GREEN/REFACTOR corren sin STOP
intermedio, un solo reporte al final. Límite: max 1 STOP en low, 2 en
medium, 3 en high. Aceptación: conteo de STOPs por skill dentro del
límite (check en `scripts/lint.ts` o test).

**M4. Review proporcional al riesgo.** Low: checklist de 5 puntos, 1
agente, sin security-reviewer salvo toque auth/pagos/secretos. Medium:
reviewer 1 pasada, alcance = diff, sin re-review completo (solo delta).
High: council reducido a 3 roles (security, architect, devil), findings
limitados a top 10. Prohibir `invoke /cc:review again`; sustituir por
`revisar solo el delta desde <hash>`. Aceptación: ningún flujo low
invoca council ni security-reviewer por defecto.

### P1 — Contratos de contexto y handoff (después de P0)

**M5. Portar handoff al preset muse y hacerlo el contrato entre
fases.** Nuevo skill compartido `handoff` en `skills/` canónicos,
sincronizado a claude, cursor, opencode y agy (muse lo recibe vía
`opencode/skills`; se llama `handoff` y no `cc-handoff` porque codex ya
ocupa esa ruta instalada). Cada fase escribe su deliverable en
`.codeconductor/<task>/` y la siguiente recibe solo: slice relevante +
rutas + hashes, nunca el transcript. Prohibir re-emitir artefactos
completos en Completion: citar ruta + hash corto.
Aceptación: `handoff` disponible en muse; Completion de feature no
pega artefactos completos.

**M6. CCEP single-shot y caché por sesión.** Nuevo comando
`ccep bundle --command <id>` que devuelve profile + prompts de todas
las fases en 1 llamada (sustituye profile + N×compile). `ccep evaluate`
una vez por flujo, no por fase. Low-risk: sin CCEP, prompt directo.
Aceptación: un flujo de 7 fases emite ≤3 llamadas CCEP.

**M7. Desduplicar boilerplate via referencia.** Extraer web-scope,
android-scope y bootstrap a secciones nombradas en `using-cc-skills`
(§UI-Scope, §Bootstrap); cada skill referencia, no copia. El triage
(`cc-triage`, hoy ausente en muse) decide si UI-scope aplica; si no,
cero líneas. Aceptación: grep de `web-design-engineering` en skills
cc-* = 1 (la definición); `check:drift` sigue verde.

### P2 — Simplificación estructural

**M8. Presupuesto de iteraciones visible y unificado.** Cablear
`LoopConfig` a los prompts: cada workflow declara
`maxIterations`/`maxTokenBudget` por riesgo (ej. low 5/50k, medium
12/150k, high 25/400k). Al 80%, el agente avisa; al 100%, genera
handoff y escala a humano, no reintenta. Incluir el gasto real en cada
Completion. Mutación solo en high-risk y con muestreo (archivos
top-riesgo). Aceptación: Completion reporta iteraciones y tokens.

**M9. Tres workflows canónicos + flags.** `cc-fix`, `cc-feature`,
`cc-openspec` (delivery backlog) como únicos puntos de entrada; el
resto pasa a flags/modos: `--tdd`, `--council`, `--spec-lock`,
`--spike`. `using-cc-skills` se convierte en router con árbol de
decisión y absorbe `cc-triage`. Aceptación: tabla intent→comando cubre
los 26 workflows actuales como combinaciones.

**M10. Evidencia por niveles.** Low: suite verde basta. Medium: + Review
Report. High: + RDD receipt (uno por workflow, no por fase) + mutación
muestreada. Relajar `Receipt integrity` a "un receipt por workflow para
medium/high". Aceptación: un flujo low emite ≤2 artefactos de
evidencia.

## Contrato de metadatos entre fases (propuesta)

Cada fase produce un archivo, la siguiente consume su slice:

| Fase | Escribe | Siguiente lee |
| --- | --- | --- |
| intake | `task-card.yml` | slice: objetivo + criterios + scope |
| design | `technical-plan.md` | slice: archivos + contratos + riesgos |
| test | `tests.json` (rutas + casos) | slice: comandos + casos |
| implement | `diff` + `impl-summary.md` | slice: summary + stat |
| review | `review-report.md` | slice: solo CRITICAL/WARNING |
| cierre | `handoff.md` (envelope) | todo lo anterior por referencia |

Reglas: ningún prompt incluye un artefacto completo de otra fase;
toda referencia es `ruta + hash corto`; el handoff es el único
documento que cruza sesiones.

## Métricas de éxito

- Tokens por flujo low-risk: −60% (medido con `prompt-metrics`).
- STOPs por flujo: low ≤1, medium ≤2, high ≤3.
- Worktrees creados en flujos low: 0.
- Llamadas CLI CCEP por flujo: ≤3.
- Skills cc-* disponibles en muse: paridad con codex.
- Re-reviews completos: 0 (solo deltas).

## Orden de implementación sugerido

1. M2 (obediencia) + M3 (STOPs): cambio de texto, riesgo bajo.
2. M1 (worktree) + M4 (reviews): cambio de reglas, riesgo medio.
3. M5 (handoff muse) + M7 (boilerplate): codegen + presets.
4. M6 (bundle CCEP) + M8 (presupuesto): código en `src/core/ccep` y
   `src/core/loop`.
5. M9 (canónicos) + M10 (evidencia): reestructuración, riesgo alto.
