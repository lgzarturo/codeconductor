# CodeConductor CLI

## setup

Configure and install CodeConductor.

```text
cc-codeconductor setup [--target <target>] [--locale en|es] [--yes] [--dry-run]
```

## detect

Inspect the project stack and recommended presets.

```text
cc-codeconductor detect
```

## init

Initialize low-level CodeConductor configuration.

```text
cc-codeconductor init [--locale en|es]
```

## usage

Show installation examples for presets, council, and LSP.

```text
cc-codeconductor usage
```

## install

Install harness components.

```text
cc-codeconductor install preset --target <target>
```

## version

Show CLI and project harness versions.

```text
cc-codeconductor version [--json]
```

## status

Show installed harness state.

```text
cc-codeconductor status [--json]
```

## doctor

Diagnose the installation.

```text
cc-codeconductor doctor
cc-codeconductor doctor --static
cc-codeconductor doctor --static --output json
```

## update

Upgrade the CLI and safely reconcile or reinstall managed harness files.

```text
cc-codeconductor update [--global] [--target <target>] [--check] [--dry-run] [--force] [--reinstall] [--no-cli-update]
```

## migrate

Apply compatibility migrations.

```text
cc-codeconductor migrate [--dry-run]
```

## docs

Read bundled command documentation.

```text
cc-codeconductor docs [command]
```

## completion

Generate shell completion.

```text
cc-codeconductor completion <bash|zsh|fish|powershell>
```

## hook

Run installed agent hooks.

```text
cc-codeconductor hook <pre-tool|post-tool|session-start|session-end|subagent-stop|stop>
```

## telemetry

Harness telemetry helpers (OTLP env, show, purge).

```text
cc-codeconductor telemetry otel-env [--port <n>] [--with-tool-details]
cc-codeconductor telemetry show [--run <id>]
cc-codeconductor telemetry purge [--all]
```

## cc-help

Show a target preset inventory.

```text
cc-codeconductor cc-help --target <target>
```

## ask

Recommend a slash-command workflow.

```text
cc-codeconductor ask "problem"
```

## correct

Recommend a correction layer and existing owner command.

```text
cc-codeconductor correct "mistake signal"
```

## goal

Plan a goal into dependent tasks.

```text
cc-codeconductor goal "objective"
```

## ingest

Ingest repository knowledge into the product graph.

```text
cc-codeconductor ingest
```

## product

Explore the product graph and memory.

```text
cc-codeconductor product <subcommand>
```

## ccep

Run CCEP contract workflows.

```text
cc-codeconductor ccep <subcommand>
```

## odd

Create, resume, and hand off tracked delivery work.

```text
cc-codeconductor odd <create|read|reconcile|handoff>
```

## openspec

Run the OpenSpec delivery loop.

```text
cc-codeconductor openspec <subcommand>
```

## scorecard

Record and aggregate outcomes.

```text
cc-codeconductor scorecard <subcommand>
```

## orchestrate

Run goal execution orchestration.

```text
cc-codeconductor orchestrate <subcommand>
```

## impact

Analyze change impact.

```text
cc-codeconductor impact [--files <paths>]
```

## verify

Verify task completion with evidence.

```text
cc-codeconductor verify --task <id>
```

## tdd

Capture runner-verified RED/GREEN TDD evidence.

```text
cc-codeconductor tdd capture --task <cardId> --phase red|green --command "<test command>"
```

## build

Build a markdown plan into verified tasks.

```text
cc-codeconductor build plan --file <plan.md>
cc-codeconductor build next
cc-codeconductor build done --task <id>
cc-codeconductor build status
```

## rdd

Capture and validate Receipt-Driven Development evidence.

```text
cc-codeconductor rdd capture --task <id> [--phase red|green|review]
cc-codeconductor rdd verify --receipt <id>
cc-codeconductor rdd status [--task <id>]
cc-codeconductor rdd git-check
cc-codeconductor rdd install-hooks
```

## code-secure

Advisory scan of a diff for dangerous patterns. Does not block.

```text
cc-codeconductor code-secure scan [--json]
```

## harness

Seal tests and gate code for the SDD/TDD harness.

```text
cc-codeconductor harness seal --paths <dirs|files> [--force]
cc-codeconductor harness verify-seal --paths <dirs|files> [--expected-hash <sha256>]
cc-codeconductor harness check-code --paths <files>
cc-codeconductor harness check-tests --paths <files>
cc-codeconductor harness index [--out <file>]
cc-codeconductor harness collisions --paths <files>
```

## seo

Audit SEO and generate llms.txt.

```text
cc-codeconductor seo audit --url <url>
```

## debt-harvest

Scan source files for deferred debt.

```text
cc-codeconductor debt-harvest
```

