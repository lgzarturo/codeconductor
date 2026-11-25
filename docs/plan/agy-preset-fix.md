# Corrección del target `agy` (Antigravity) en CodeConductor 1.9.1

## 1. Contexto y causa raíz

Antigravity (`agy` CLI y Antigravity 2.0) depreca las rutas
`.agents/workflows/*.md` y registra los comandos slash (`/nombre`)
exclusivamente a partir de **Agent Skills** ubicadas en
`.agents/skills/<nombre>/SKILL.md` (o declaradas mediante
`.agents/skills.json`).

En CodeConductor `1.9.1`, el instalador del target `agy` continúa escribiendo
los comandos en `.agents/workflows/*.md`. Al quedar desconectados del mecanismo
de descubrimiento de Antigravity, los comandos nuevos de `1.9.1`
(`/cc-code-secure` y `/cc-plan`) y otros comandos existentes no aparecen en el
menú slash ni como skills invocables.

---

## 2. Hallazgos verificados en CodeConductor 1.9.1

Inspección realizada sobre el resultado instalado por CodeConductor `1.9.1`
(`.codeconductor/install-state.json` y árbol `.agents/`):

### 2.1. 16 comandos invisibles en Antigravity

Existen como `.agents/workflows/<nombre>.md`, pero **no** tienen directorio
`.agents/skills/<nombre>/SKILL.md`:

- `cc-ask`
- `cc-backlog`
- `cc-clarify`
- `cc-code-secure` _(nuevo en 1.9.1)_
- `cc-council`
- `cc-explore`
- `cc-handoff`
- `cc-iterative`
- `cc-odd`
- `cc-openspec`
- `cc-pipeline`
- `cc-plan` _(nuevo en 1.9.1)_
- `cc-prototype`
- `cc-scorecard`
- `cc-security`
- `cc-triage`

### 2.2. Divergencia crítica de CCEP Bootstrap en los 10 comandos duplicados

Para los 10 comandos `/cc-*` que sí existen simultáneamente en
`.agents/workflows/*.md` y en `.agents/skills/*/SKILL.md`, las copias quedaron
desincronizadas:

- `cc-api-contract`
- `cc-db-migration`
- `cc-feature`
- `cc-fix`
- `cc-pagespeed`
- `cc-refactor`
- `cc-review`
- `cc-spec-mutation`
- `cc-tdd-cycle`
- `cc-test-plan`

En los 10 casos, `.agents/workflows/<nombre>.md` incluye
`## Step 0 — CCEP Bootstrap` (y `## Step 0b — OpenSpec quality gates` cuando
corresponde), mientras que `.agents/skills/<nombre>/SKILL.md` **no lo incluye**.
Esto indica que `scripts/inject-ccep-bootstrap.ts` procesa `.agents/workflows/`
pero omite `.agents/skills/cc-*/SKILL.md`.

_(Únicamente `commit` es idéntico entre `.agents/workflows/commit.md` y
`.agents/skills/commit/SKILL.md`.)_

### 2.3. Frontmatter YAML incompleto

La especificación de Agent Skills de Antigravity exige tanto `name` como
`description` en el frontmatter YAML de `SKILL.md`:

- `.agents/workflows/cc-ask.md` omite `name: cc-ask`.
- `.agents/workflows/cc-odd.md` omite `name: cc-odd`.

### 2.4. Referencia rota en `using-cc-skills`

`.agents/skills/using-cc-skills/SKILL.md` asigna el comando `/cc-code-secure` a
la skill `cc-code-secure`, la cual no existe en `.agents/skills/` tras instalar
`1.9.1`.

### 2.5. Preset `.agents/AGENTS.md` desactualizado

- La sección `## Trigger Commands` afirma que Antigravity CLI carga comandos
  desde `.agents/workflows/*.md` (ruta legacy deprecada).
- La tabla de comandos lista 20 entradas y omite `/cc-code-secure`, `/cc-plan`,
  `/cc-ask`, `/cc-odd`, `/cc-pipeline` y `/cc-scorecard`.

### 2.6. Presupuesto de contexto de Antigravity

Antigravity aplica divulgación progresiva inyectando nombres y descripciones en
el catálogo de skills del prompt dentro de un presupuesto de contexto. Con ~102
skills instaladas (stacks + CodeConductor), Antigravity ya excluye las últimas
~13 skills por orden alfabético del catálogo. Mover todos los comandos a
`.agents/skills/` incrementa este total: conviene mantener descripciones
concisas en el frontmatter y evaluar si las skills de stacks no usados deben
instalarse de forma selectiva.

### 2.7. Paridad opcional de hooks en `.agents/hooks.json`

En `1.9.1`, `.agents/scripts/invoke-hook.cjs` amplió `VALID_EVENTS` para aceptar
`pre-tool`, `post-tool`, `session-start`, `session-end`, `subagent-stop` y
`stop`. Sin embargo, `.agents/hooks.json` solo registra `PreToolUse` y
`PostToolUse`.

Según la especificación de hooks de Antigravity, los eventos soportados
adicionales son `SessionStart`, `PreInvocation`, `PostInvocation` y `Stop`
(configurados como arrays planos de handlers, sin envoltura `matcher`, a
diferencia de `PreToolUse`/`PostToolUse` y a diferencia de Claude
`.claude/settings.json`).

---

## 3. Plan de cambios en el código fuente de CodeConductor

### 3.1. Unificar emisión de comandos `agy` en `.agents/skills/<nombre>/SKILL.md`

- **Generadores (`scripts/render-agent-commands.ts` y manifiestos de
  instalación):**
  - Emitir los 27 comandos slash de `agy` (`26 cc-*` + `commit`) directamente
    como `.agents/skills/<nombre>/SKILL.md`, eliminando la dualidad `workflows/`
    vs `skills/` como fuente de comandos.
  - Conservar la sintaxis de comandos `/cc-*` propia de Antigravity (no
    reutilizar los archivos de `.codex/skills/`, que usan sintaxis `$cc-*`).
- **Inyección CCEP (`scripts/inject-ccep-bootstrap.ts`):**
  - Aplicar la inyección de `Step 0 — CCEP Bootstrap` (y `Step 0b`) sobre las
    rutas destino de `agy` en `.agents/skills/cc-*/SKILL.md` para que la versión
    ejecutada mediante `/cc-*` contenga siempre las compuertas CCEP vigentes.

### 3.2. Corregir plantillas fuente con frontmatter incompleto

- Añadir `name: cc-ask` al frontmatter YAML de la plantilla fuente de `cc-ask`.
- Añadir `name: cc-odd` al frontmatter YAML de la plantilla fuente de `cc-odd`.

### 3.3. Migración segura en upgrades (`install-state.json`)

- En instalaciones nuevas del target `agy`, dejar de crear archivos bajo
  `.agents/workflows/`.
- En actualizaciones desde versiones `<= 1.9.1`:
  - Leer las entradas `.agents/workflows/*.md` en `managedFiles` dentro de
    `.codeconductor/install-state.json`.
  - Si el hash SHA-256 del archivo en disco coincide con `installedHash`,
    eliminar el archivo legacy y retirar su entrada del estado.
  - Si el hash difiere (modificado manualmente por el usuario), conservar el
    archivo o advertir sin sobrescribir ni destruir cambios locales.

### 3.4. Actualizar plantilla del preset `agy` (`.agents/AGENTS.md`)

- Corregir la referencia de descubrimiento de comandos de
  `.agents/workflows/*.md` a `.agents/skills/<nombre>/SKILL.md`.
- Sincronizar la tabla `## Trigger Commands` con el catálogo completo
  (incluyendo `/cc-code-secure`, `/cc-plan`, `/cc-ask`, `/cc-odd`,
  `/cc-pipeline`, `/cc-scorecard`).

### 3.5. (Opcional) Completar `.agents/hooks.json`

- Evaluar la adición de handlers para `SessionStart` y `Stop` llamando a
  `.agents/scripts/invoke-hook.cjs session-start --format=agy` y
  `stop --format=agy`, usando el esquema plano de Antigravity (array directo de
  handlers, sin `matcher`).
- No añadir `SessionEnd` ni `SubagentStop` en `.agents/hooks.json` salvo
  confirmación de soporte en el runtime de `agy`.

---

## 4. Criterios de aceptación y pruebas recomendadas

### 4.1. Tests automatizados en CodeConductor

1. **Test de render/generación para target `agy`:**
   - Todos los comandos del catálogo se generan en
     `.agents/skills/<nombre>/SKILL.md` y ninguno en `.agents/workflows/`.
   - Cero referencias `$cc-` en `.agents/skills/cc-*/SKILL.md` (solo `/cc-`).
2. **Test de validación de frontmatter YAML:**
   - Cada `.agents/skills/*/SKILL.md` tiene YAML válido con `name` igual al
     nombre de su carpeta y `description` no vacía (cubriendo explícitamente
     `cc-ask` y `cc-odd`).
3. **Test de inyección CCEP:**
   - Todos los comandos con perfil CCEP (`cc-feature`, `cc-fix`, `cc-review`,
     `cc-council`, `cc-plan`, `cc-code-secure`, etc.) contienen
     `Step 0 — CCEP Bootstrap` dentro de `.agents/skills/<nombre>/SKILL.md`.
4. **Test de consistencia `using-cc-skills` y `AGENTS.md`:**
   - Toda skill referenciada en `using-cc-skills/SKILL.md` existe en
     `.agents/skills/`.
   - La tabla de `AGENTS.md` coincide con los comandos generados y no documenta
     `.agents/workflows/*.md` como ruta activa.
5. **Test de upgrade (`<= 1.9.1` -> nueva versión):**
   - Archivos `.agents/workflows/*.md` sin modificar por el usuario se eliminan
     de disco y de `install-state.json`.
   - Archivos `.agents/workflows/*.md` editados localmente (hash distinto a
     `installedHash`) se preservan intactos.

### 4.2. Prueba manual de humo en Antigravity (`agy`)

1. Ejecutar la instalación/actualización sobre un repositorio de prueba con
   target `agy`.
2. Iniciar `agy` en ese repositorio y escribir `/` en el prompt.
3. Confirmar que `/cc-code-secure`, `/cc-plan`, `/cc-council`, `/cc-ask`, etc.
   aparecen en el autocompletado.
4. Invocar `/cc-plan` y `/cc-feature` verificando que cargan sus instrucciones
   con `Step 0 — CCEP Bootstrap`.
