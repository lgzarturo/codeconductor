import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'smol-toml';
import { parse } from 'yaml';
import type { GeneratedFile } from '../../core/generation/generated-file';
import { ROOT_PRESETS_DIR, SRC_PRESETS_DIR } from '../../core/presets/package-paths';
import { ModelConfigSchema } from '../../validation/schemas';

/** Sync because the council/contract generator interfaces are synchronous. */
export function loadCodexModels() {
  return ModelConfigSchema.parse({
    ...parse(readFileSync(join(SRC_PRESETS_DIR, 'models/roles.yml'), 'utf8')),
    target: 'codex',
  });
}

/** Native roles derive their contracts and models from the existing canonical sources. */
export function generateCodexRoleFiles(): GeneratedFile[] {
  const config = loadCodexModels();
  return Object.entries(config.agents).map(([role, models]) => {
    const source = readFileSync(join(ROOT_PRESETS_DIR, 'opencode/agents', `${role}.md`), 'utf8');
    const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
    if (!frontmatter) throw new Error(`Missing role frontmatter: ${role}`);
    const metadata = parse(frontmatter[1]) as { description: string };
    if (typeof metadata.description !== 'string' || !models.codex) {
      throw new Error(`Missing Codex role description/model: ${role}`);
    }
    const instructions = source.slice(frontmatter[0].length).trim()
      .replace(/## Context Scope handling[\s\S]*?(?=## Risk classification)/,
        '## Context Scope handling\n\nSpawn the native `cc-<role>` agent with the compiled phase prompt, current Task Card, scoped paths, acceptance criteria, and a concise handoff. Use isolated context; do not clear the parent session. Wait for dependencies before spawning the next phase.\n\n')
      .replace(/## Target-Specific Orchestration[\s\S]*?(?=## Routing documentation)/,
        '## Codex orchestration\n\nSpawn the installed native `cc-<role>` agent for each phase. Its TOML selects the canonical role model. Do not choose models in workflow prose or silently fall back when a model is unavailable. Report the access limitation.\n\n');
    return {
      path: `.codex/agents/cc-${role}.toml`,
      content: '# Generated from presets/opencode/agents and src/presets/models/roles.yml.\n' + stringify({
        name: `cc-${role}`,
        description: metadata.description.trim().replace(/\s+/g, ' '),
        model: models.codex,
        model_reasoning_effort: 'medium',
        developer_instructions: instructions + '\n\nUse only the current Task Card, scoped paths, acceptance criteria, and concise handoff. Return evidence to the parent agent; do not repeat the full conversation. Permissions are inherited from the parent session.\n',
      }),
      overwrite: true,
    };
  });
}

/** Called by the existing preset renderer; drift checks cover its output. */
export function renderCodexRoleFiles(): void {
  const directory = join(ROOT_PRESETS_DIR, 'codex/agents');
  mkdirSync(directory, { recursive: true });
  for (const file of generateCodexRoleFiles()) {
    writeFileSync(join(directory, file.path.split('/').at(-1)!), file.content);
  }
}
