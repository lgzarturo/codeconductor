import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parse } from 'smol-toml';
import { loadModelConfig } from '../src/core/presets/manifest-loader';
import { generateCodexRoleFiles } from '../src/adapters/codex/codex-agent-generator';

const root = resolve(import.meta.dir, '..');

test('all fourteen native Codex agents expose role contracts and canonical models', async () => {
  const config = await loadModelConfig('codex');
  for (const [role, models] of Object.entries(config.agents)) {
    const path = resolve(root, 'presets/codex/agents', `cc-${role}.toml`);
    expect(existsSync(path)).toBe(true);
    const agent = parse(await readFile(path, 'utf8'));
    expect(agent.name).toBe(`cc-${role}`);
    expect(agent.model).toBe(models.codex);
    expect(agent.model_reasoning_effort).toBe('medium');
    expect(typeof agent.description).toBe('string');
    expect(agent.developer_instructions).toContain('Agent Contract');
    expect(agent.developer_instructions).not.toContain('{{MODEL');
    expect(agent.sandbox_mode).toBeUndefined();
  }
});

test('native agent generation is deterministic and presets match the current sources', async () => {
  const first = generateCodexRoleFiles();
  expect(generateCodexRoleFiles()).toEqual(first);
  for (const file of first) {
    expect(await readFile(resolve(root, 'presets', file.path.slice(1)), 'utf8')).toBe(file.content);
  }
  const orchestrator = parse(first.find(file => file.path.endsWith('cc-orchestrator.toml'))!.content);
  expect(orchestrator.developer_instructions).toContain('compiled phase prompt');
  expect(orchestrator.developer_instructions).not.toContain('/clear');
  expect(orchestrator.developer_instructions).not.toContain('fall back to Grok');
});
