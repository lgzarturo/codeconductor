import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parse as parseToml } from 'smol-toml';

import { copyFromManifest } from '../src/core/presets/file-copier';
import { loadManifest, loadModelConfig } from '../src/core/presets/manifest-loader';
import { ModelConfigSchema } from '../src/validation/schemas';
import { invokeCli } from './helpers/invoke-cli';

const PROJECT_ROOT = resolve(import.meta.dir, '..');
const PRESETS_DIR = resolve(PROJECT_ROOT, 'presets');
let TEST_DIR: string;

async function runCli(args: string[]) {
  return invokeCli(args, TEST_DIR);
}

async function cleanup() {
  for (const dir of ['.opencode', '.claude', '.codex', '.gemini', '.cursor', '.codeconductor', '.agents']) {
    try {
      await rm(join(TEST_DIR, dir), { recursive: true, force: true });
    } catch {}
  }
}

const ALL_AGENT_FILES = [
  'architect.md',
  'implementer.md',
  'tester.md',
  'orchestrator.md',
  'reviewer.md',
  'docs.md',
  'task-coach.md',
  'repo-explorer.md',
];

const CURSOR_AGENT_FILES = [
  ...ALL_AGENT_FILES,
  'complexity-auditor.md',
  'security-reviewer.md',
  'goal-planner.md',
  'contract-builder.md',
];

const EXPECTED_ROLES = [
  'architect',
  'implementer',
  'tester',
  'orchestrator',
  'reviewer',
  'docs',
  'task-coach',
  'repo-explorer',
];

// ========== 1. ModelConfigSchema Validation ==========

describe('ModelConfigSchema', () => {
  test('valid config passes validation', () => {
    const result = ModelConfigSchema.safeParse({
      target: 'opencode',
      agents: {
        architect: { claude: 'claude-opus-4-7', opencode: 'deepseek-v4.1-flash', codex: 'gpt-5.5' },
      },
    });
    expect(result.success).toBe(true);
  });

  test('missing target field fails validation', () => {
    const result = ModelConfigSchema.safeParse({
      agents: { architect: { claude: 'a', opencode: 'b', codex: 'c' } },
    });
    expect(result.success).toBe(false);
  });

  test('invalid target value fails validation', () => {
    const result = ModelConfigSchema.safeParse({
      target: 'invalid-target',
      agents: { architect: { claude: 'a', opencode: 'b', codex: 'c' } },
    });
    expect(result.success).toBe(false);
  });

  test('missing provider in agent model is valid (providers are optional)', () => {
    const result = ModelConfigSchema.safeParse({
      target: 'opencode',
      agents: { architect: { claude: 'a', opencode: 'b' } },
    });
    expect(result.success).toBe(true);
  });

  test('empty agents object is valid', () => {
    const result = ModelConfigSchema.safeParse({ target: 'claude', agents: {} });
    expect(result.success).toBe(true);
  });

  test('multiple agent roles are validated correctly', () => {
    const result = ModelConfigSchema.safeParse({
      target: 'codex',
      agents: {
        architect: { claude: 'a', opencode: 'b', codex: 'c' },
        tester: { claude: 'x', opencode: 'y', codex: 'z' },
      },
    });
    expect(result.success).toBe(true);
  });

  test('all five targets are valid enum values', () => {
    for (const target of ['opencode', 'claude', 'codex', 'gemini', 'cursor']) {
      const result = ModelConfigSchema.safeParse({
        target,
        agents: { role: { claude: 'a', opencode: 'b', codex: 'c' } },
      });
      expect(result.success).toBe(true);
    }
  });

  test('non-string model names fail validation', () => {
    const result = ModelConfigSchema.safeParse({
      target: 'opencode',
      agents: { architect: { claude: 123, opencode: true, codex: null } },
    });
    expect(result.success).toBe(false);
  });

  test('config with tools and permissions mapping passes validation', () => {
    const result = ModelConfigSchema.safeParse({
      target: 'opencode',
      agents: {
        architect: { claude: 'a', opencode: 'b', codex: 'c' },
      },
      tools: {
        Read: { claude: 'ViewCodeItem', opencode: 'file_read' },
      },
      permissions: {
        Read: 'read',
        Glob: 'glob',
      },
    });
    expect(result.success).toBe(true);
  });

  test('config with grok provider passes validation', () => {
    const result = ModelConfigSchema.safeParse({
      target: 'cursor',
      agents: {
        architect: { cursor: 'claude-opus-5-5-high', grok: 'cursor-grok-4.5-high-fast' },
      },
    });
    expect(result.success).toBe(true);
  });

  test('config with gemini and cursor providers passes validation', () => {
    const result = ModelConfigSchema.safeParse({
      target: 'gemini',
      agents: {
        architect: { claude: 'a', opencode: 'b', codex: 'c', gemini: 'd', cursor: 'e' },
      },
    });
    expect(result.success).toBe(true);
  });
});

// ========== 2. loadModelConfig() ==========

describe('loadModelConfig', () => {
  test('loads opencode model config with correct target', async () => {
    const config = await loadModelConfig('opencode');
    expect(config.target).toBe('opencode');
  });

  test('loads claude model config with correct target', async () => {
    const config = await loadModelConfig('claude');
    expect(config.target).toBe('claude');
  });

  test('loads codex model config with correct target', async () => {
    const config = await loadModelConfig('codex');
    expect(config.target).toBe('codex');
  });

  test('loads gemini model config with correct target', async () => {
    const config = await loadModelConfig('gemini');
    expect(config.target).toBe('gemini');
  });

  test('loads cursor model config with correct target', async () => {
    const config = await loadModelConfig('cursor');
    expect(config.target).toBe('cursor');
  });

  test('opencode config has architect models for all providers', async () => {
    const config = await loadModelConfig('opencode');
    expect(config.agents.architect.claude).toBe('claude-opus-5-5');
    expect(config.agents.architect.opencode).toBe('opencode-go/deepseek-v4.1-flash');
    expect(config.agents.architect.codex).toBe('gpt-6.2-astra');
    expect(config.agents.architect.gemini).toBe('gemini-4-neon');
    expect(config.agents.architect.cursor).toBe('claude-opus-5-5-high');
  });

  test('claude config has implementer models for all providers', async () => {
    const config = await loadModelConfig('claude');
    expect(config.agents.implementer.claude).toBe('claude-sonnet-5-5');
    expect(config.agents.implementer.opencode).toBe('opencode-go/mimo-v2.6-flash');
    expect(config.agents.implementer.codex).toBe('gpt-6.2-sol');
    expect(config.agents.implementer.gemini).toBe('gemini-4-hydrogen');
    expect(config.agents.implementer.cursor).toBe('composer-2.5-fast');
  });

  test('codex config has tester models for all providers', async () => {
    const config = await loadModelConfig('codex');
    expect(config.agents.tester.claude).toBe('claude-sonnet-5-5');
    expect(config.agents.tester.opencode).toBe('opencode-go/mimo-v2.6-flash');
    expect(config.agents.tester.codex).toBe('gpt-6.2-sol');
    expect(config.agents.tester.gemini).toBe('gemini-4-hydrogen');
    expect(config.agents.tester.cursor).toBe('composer-2.5-fast');
  });

  test('gemini config has all 8 agent roles', async () => {
    const config = await loadModelConfig('gemini');
    for (const role of EXPECTED_ROLES) {
      expect(config.agents[role]).toBeDefined();
      expect(typeof config.agents[role].gemini).toBe('string');
    }
  });

  test('cursor config has updated model slugs', async () => {
    const config = await loadModelConfig('cursor');
    expect(config.agents.architect.cursor).toBe('claude-opus-5-5-high');
    expect(config.agents.implementer.cursor).toBe('composer-2.5-fast');
    expect(config.agents.orchestrator.cursor).toBe('composer-2.5');
    expect(config.agents['security-reviewer'].cursor).toBe('claude-opus-5-5-high');
    expect(config.agents['complexity-auditor'].cursor).toBe('claude-sonnet-5-5-high');
  });

  test('cursor config has all agent roles including security, complexity, goal-planner, contract-builder, planner, devil', async () => {
    const config = await loadModelConfig('cursor');
    for (const role of [...EXPECTED_ROLES, 'complexity-auditor', 'security-reviewer', 'goal-planner', 'contract-builder', 'planner', 'devil']) {
      expect(config.agents[role]).toBeDefined();
      expect(typeof config.agents[role].cursor).toBe('string');
      expect(config.agents[role].grok).toBe('grok-4.7-high-fast');
    }
  });

  test('all 8 agent roles are present in each config file', async () => {
    for (const target of ['opencode', 'claude', 'codex', 'gemini', 'cursor'] as const) {
      const config = await loadModelConfig(target);
      for (const role of EXPECTED_ROLES) {
        expect(config.agents[role]).toBeDefined();
      }
    }
  });

  test('each config has expected agent role count', async () => {
    const expectedCounts: Record<string, number> = {
      opencode: 14,
      claude: 14,
      codex: 14,
      gemini: 14,
      cursor: 14,
    };
    for (const target of ['opencode', 'claude', 'codex', 'gemini', 'cursor'] as const) {
      const config = await loadModelConfig(target);
      const roleKeys = Object.keys(config.agents);
      expect(roleKeys.length).toBe(expectedCounts[target]);
    }
  });

  test('non-opencode configs have tools mapping', async () => {
    for (const target of ['claude', 'codex', 'gemini', 'cursor'] as const) {
      const config = await loadModelConfig(target);
      expect(config.tools).toBeDefined();
      expect(config.tools?.Read).toBeDefined();
      expect(config.tools?.Write).toBeDefined();
      expect(config.tools?.Edit).toBeDefined();
      expect(config.tools?.Bash).toBeDefined();
      expect(config.tools?.Glob).toBeDefined();
      expect(config.tools?.Grep).toBeDefined();
    }
  });

  test('opencode config has permissions mapping and no deprecated tools mapping', async () => {
    const config = await loadModelConfig('opencode');
    expect(config.tools).toBeUndefined();
    expect(config.permissions).toEqual({
      Read: 'read',
      Write: 'edit',
      Edit: 'edit',
      Bash: 'bash',
      Glob: 'glob',
      Grep: 'grep',
      WebFetch: 'webfetch',
    });
  });
});

// ========== 3. copyFromManifest with modelConfig (unit-level) ==========

describe('copyFromManifest with modelConfig', () => {
  beforeAll(async () => {
    if (!TEST_DIR) {
      TEST_DIR = await mkdtemp(join(tmpdir(), 'cc-model-config-'));
      await writeFile(join(TEST_DIR, 'package.json'), await readFile(join(PROJECT_ROOT, 'package.json')));
    }
    await cleanup();
  });

  test('dry-run with model config does not write files', async () => {
    const modelConfig = await loadModelConfig('opencode');
    const manifest = await loadManifest('opencode');
    const results = await copyFromManifest(
      manifest,
      PRESETS_DIR,
      join(TEST_DIR, '.opencode'),
      false,
      true,
      true,
      modelConfig
    );

    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r) => r.dryRun === true)).toBe(true);
    expect(existsSync(join(TEST_DIR, '.opencode', 'agents', 'architect.md'))).toBe(false);
  });

  test('global opencode config merge preserves existing keys even with force', async () => {
    const tempDir = await mkdtemp(join(tmpdir(), 'codeconductor-opencode-global-'));
    try {
      const existingPath = join(tempDir, '.opencode', 'opencode.jsonc');
      await mkdir(join(tempDir, '.opencode'), { recursive: true });
      await writeFile(
        existingPath,
        JSON.stringify({ custom: true, model: 'personal/model', permission: { bash: { 'custom *': 'allow' } } }, null, 2),
        'utf-8'
      );

      const modelConfig = await loadModelConfig('opencode');
      const manifest = await loadManifest('opencode');
      const results = await copyFromManifest(
        manifest,
        PRESETS_DIR,
        tempDir,
        true,
        false,
        true,
        modelConfig
      );

      const configResult = results.find((r) => r.dest === existingPath);
      const content = JSON.parse(await readFile(existingPath, 'utf-8'));

      expect(configResult?.action).toBe('merged');
      expect(content.custom).toBe(true);
      expect(content.permission.bash['custom *']).toBe('allow');
      expect(content.model).toBe('personal/model');
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  test('template entries are detected from opencode manifest', async () => {
    const manifest = await loadManifest('opencode');
    const templateEntries = manifest.entries.filter((e) => e.template === true);
    // agents + README.md (locale placeholder injection) + prompts v1.0.0
    expect(templateEntries.length).toBe(3);
    expect(templateEntries.some((e) => e.src.includes('agents'))).toBe(true);
    expect(templateEntries.some((e) => e.src.includes('README.md'))).toBe(true);
    expect(templateEntries.some((e) => e.src.includes('prompts'))).toBe(true);
  });

  test('non-template entries exist in manifest', async () => {
    const manifest = await loadManifest('opencode');
    const nonTemplateEntries = manifest.entries.filter((e) => !e.template);
    expect(nonTemplateEntries.length).toBeGreaterThan(0);
    for (const entry of nonTemplateEntries) {
      expect(entry.template).toBeFalsy();
    }
  });

  test('writing with modelConfig replaces placeholders in agent files', async () => {
    const modelConfig = await loadModelConfig('opencode');
    const manifest = await loadManifest('opencode');
    const results = await copyFromManifest(
      manifest,
      PRESETS_DIR,
      TEST_DIR,
      false,
      false,
      true,
      modelConfig
    );

    const architectContent = await readFile(
      join(TEST_DIR, '.opencode', 'agents', 'architect.md'),
      'utf-8'
    );
    // opencode install: only the opencode model appears in frontmatter
    expect(architectContent).toContain('deepseek-v4.1-flash');
    expect(architectContent).not.toContain('{{MODEL}}');
    expect(architectContent).not.toContain('{{MODEL_CLAUDE}}');
    expect(architectContent).not.toContain('{{MODEL_OPENCODE}}');
    expect(architectContent).not.toContain('{{MODEL_CODEX}}');
  });

  test('writing without modelConfig leaves placeholders intact', async () => {
    const manifest = await loadManifest('opencode');
    const results = await copyFromManifest(
      manifest,
      PRESETS_DIR,
      TEST_DIR,
      false,
      false,
      true,
      null
    );

    const architectContent = await readFile(
      join(TEST_DIR, '.opencode', 'agents', 'architect.md'),
      'utf-8'
    );
    expect(architectContent).toContain('{{MODEL}}');
  });

  test('writing with modelConfig renders all 8 agent files correctly', async () => {
    const modelConfig = await loadModelConfig('opencode');
    const manifest = await loadManifest('opencode');
    await copyFromManifest(manifest, PRESETS_DIR, TEST_DIR, false, false, true, modelConfig);

    for (const file of ALL_AGENT_FILES) {
      const content = await readFile(join(TEST_DIR, '.opencode', 'agents', file), 'utf-8');
      expect(content).not.toContain('{{MODEL}}');
      expect(content).not.toContain('{{MODEL_');
      // opencode install: frontmatter has model: field resolved to opencode model
      expect(content).toMatch(/^model: /m);
    }
  });

  test('writing with modelConfig renders planner and devil prompts including grok', async () => {
    const modelConfig = await loadModelConfig('opencode');
    const manifest = await loadManifest('opencode');
    await copyFromManifest(manifest, PRESETS_DIR, TEST_DIR, false, false, true, modelConfig);

    for (const file of ['planner.md', 'devil.md']) {
      const content = await readFile(join(TEST_DIR, '.opencode', 'prompts', 'v1.0.0', file), 'utf-8');
      expect(content).not.toContain('{{MODEL');
      expect(content).toContain('grok-4.7-high-fast');
    }
  });
});

// ========== 4. Agent File Template Placeholders (source files) ==========

describe('Agent file templates (source presets)', () => {
  test('all opencode agent files contain {{MODEL}} placeholder in frontmatter', async () => {
    for (const file of ALL_AGENT_FILES) {
      const content = await readFile(join(PRESETS_DIR, 'opencode', 'agents', file), 'utf-8');
      expect(content).toContain('{{MODEL}}');
      expect(content).not.toContain('{{MODEL_CLAUDE}}');
      expect(content).not.toContain('{{MODEL_OPENCODE}}');
      expect(content).not.toContain('{{MODEL_CODEX}}');
    }
  });

  test('each opencode agent file has exactly 1 {{MODEL}} placeholder', async () => {
    for (const file of ALL_AGENT_FILES) {
      const content = await readFile(join(PRESETS_DIR, 'opencode', 'agents', file), 'utf-8');
      const modelMatches = (content.match(/\{\{MODEL\}\}/g) || []).length;
      expect(modelMatches).toBe(1);
    }
  });

  test('opencode shared agent source files keep base tools for cross-target rendering', async () => {
    for (const file of ALL_AGENT_FILES) {
      const content = await readFile(join(PRESETS_DIR, 'opencode', 'agents', file), 'utf-8');
      expect(content).toContain('tools:');
      expect(content).toContain('permission:');
      expect(content).not.toContain('maxTurns:');
    }
  });

  test('codex entry loads native roles whose models come from the canonical map', async () => {
    const content = await readFile(join(PRESETS_DIR, 'codex', 'AGENTS.md'), 'utf-8');
    expect(content).toContain('.codex/agents/cc-<role>.toml');
    expect(content).not.toContain('{{MODEL');
    const config = await loadModelConfig('codex');
    for (const [role, models] of Object.entries(config.agents)) {
      const agent = parseToml(await readFile(join(PRESETS_DIR, 'codex/agents', `cc-${role}.toml`), 'utf8'));
      expect(agent.name).toBe(`cc-${role}`);
      expect(agent.model).toBe(models.codex);
      expect(agent.developer_instructions).toContain('Agent Contract');
    }
  });

  test('opencode agent files still have valid frontmatter', async () => {
    for (const file of ALL_AGENT_FILES) {
      const content = await readFile(join(PRESETS_DIR, 'opencode', 'agents', file), 'utf-8');
      expect(content.startsWith('---')).toBe(true);
      const secondDash = content.indexOf('---', 3);
      expect(secondDash).toBeGreaterThan(0);
    }
  });
});

// ========== 5. Manifest Template Flag ==========

describe('Manifest template flag', () => {
  test('opencode manifest marks agents entry as template', async () => {
    const manifest = await loadManifest('opencode');
    const agentsEntry = manifest.entries.find((e) => e.src.includes('agents'));
    expect(agentsEntry).toBeDefined();
    expect(agentsEntry!.template).toBe(true);
  });

  test('claude manifest marks agents entry as template', async () => {
    const manifest = await loadManifest('claude');
    const agentsEntry = manifest.entries.find((e) => e.src.includes('agents'));
    expect(agentsEntry).toBeDefined();
    expect(agentsEntry!.template).toBe(true);
  });

  test('codex manifest marks AGENTS.md entry as template', async () => {
    const manifest = await loadManifest('codex');
    const agentsEntry = manifest.entries.find((e) => e.src === 'codex/AGENTS.md');
    expect(agentsEntry).toBeDefined();
    expect(agentsEntry!.template).toBe(true);
  });

  test('non-template non-locale entries do not have template flag set', async () => {
    const manifest = await loadManifest('opencode');
    // Entries that legitimately have template: true are 'agents', 'README.md', and 'prompts'
    const nonTemplateEntries = manifest.entries.filter(
      (e) => !e.src.includes('agents') && !e.src.includes('README.md') && !e.src.includes('prompts')
    );
    for (const entry of nonTemplateEntries) {
      expect(entry.template).toBeFalsy();
    }
  });

  test('claude manifest has exactly 8 entries', async () => {
    const manifest = await loadManifest('claude');
    expect(manifest.entries.length).toBe(8);
  });


  test('codex manifest installs the project model config', async () => {
    const manifest = await loadManifest('codex');
    expect(manifest.entries.some(entry => entry.dest === '.codex/agents')).toBe(true);
    expect(manifest.entries.some(entry => entry.dest === '.agents/skills')).toBe(true);
    expect(manifest.entries.some(entry => entry.src === 'shared/AGENTS.md' && entry.dest === 'AGENTS.md')).toBe(true);
    expect(manifest.entries.some((entry) => entry.dest === '.codex/config.toml')).toBe(true);
  });

  test('OpenSpec runners retain Codex defaults and leave Claude model preferences to the user', async () => {
    const claudeSettings = JSON.parse(await readFile(join(import.meta.dir, '..', 'presets/claude/settings.json'), 'utf-8'));
    const codexConfig = await readFile(join(import.meta.dir, '..', 'presets/codex/config.toml'), 'utf-8');
    expect(claudeSettings.model).toBeUndefined();
    expect(claudeSettings.autoUpdatesChannel).toBeUndefined();
    expect(claudeSettings.env).toBeUndefined();
    expect(claudeSettings.permissions.deny).toContain('PowerShell(Remove-Item *)');
    expect(claudeSettings.permissions.deny).toContain('Read(!.env.example)');
    expect(claudeSettings.permissions.allow).not.toContain('Bash(git push --force*)');
    expect(claudeSettings.effortLevel).toBeUndefined();
    expect(codexConfig).toContain('model = "gpt-6.2-sol"');
    expect(codexConfig).toContain('model_reasoning_effort = "medium"');
  });

  test('Claude and Codex route roles by the approved three effort tiers', async () => {
    const config = await loadModelConfig('claude');
    const lightweight = new Set(['task-coach', 'repo-explorer', 'goal-planner', 'planner', 'docs']);
    const demanding = new Set(['architect', 'reviewer', 'security-reviewer', 'contract-builder', 'devil']);
    for (const [name, role] of Object.entries(config.agents)) {
      expect(role.claude).toBe(demanding.has(name) ? 'claude-opus-5-5' : lightweight.has(name) ? 'claude-haiku-5-5' : 'claude-sonnet-5-5');
      expect(role.codex).toBe(demanding.has(name) ? 'gpt-6.2-astra' : lightweight.has(name) ? 'gpt-6-luna' : 'gpt-6.2-sol');
    }
  });

  test('Claude instructions match role routing and keep the Two-Axis list intact', async () => {
    for (const path of [join(PRESETS_DIR, 'claude/CLAUDE.md'), join(PROJECT_ROOT, '.claude/CLAUDE.md')]) {
      const content = await readFile(path, 'utf-8');
      expect(content).not.toContain('CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS');
      expect(content).not.toContain('docs) to `haiku`');
      expect(content).toContain('1. **Standards Axis**');
      expect(content).not.toMatch(/^1\.\s*\n\s*\n/m);
    }
  });

  test('Opus escalation uses the Agent tool alias, not a full model ID', async () => {
    const openspec = await readFile(join(PRESETS_DIR, 'claude/commands/cc/openspec.md'), 'utf-8');
    const { generateClaudeFiles } = await import('../src/adapters/claude/claude-council-generator');
    expect(openspec).toContain('`model: opus`');
    expect(openspec).not.toContain('model: claude-opus');
    const skill = generateClaudeFiles({
      name: 'test-council',
      version: '1.0.0',
      description: 'Test council',
      outputContract: 'structured',
      agents: [{ id: 'architect', role: 'Architect', context: 'repo-readonly', modelHint: 'strong-reasoning', focus: ['architecture'] }],
    }).find((f) => f.path.endsWith('SKILL.md'));
    expect(skill?.content).toContain('`model: opus`');
    expect(skill?.content).not.toContain('model: claude-opus');
  });
});

// ========== 5b. Locale instruction injection ==========

describe('Locale instruction injection ({{LANGUAGE_INSTRUCTIONS}})', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'cc-locale-'));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  test('CLAUDE.md preset contains {{LANGUAGE_INSTRUCTIONS}} placeholder', async () => {
    const content = await readFile(
      join(PRESETS_DIR, 'claude', 'CLAUDE.md'),
      'utf-8'
    );
    expect(content).toContain('{{LANGUAGE_INSTRUCTIONS}}');
  });

  test('codex AGENTS.md preset contains {{LANGUAGE_INSTRUCTIONS}} placeholder', async () => {
    const content = await readFile(
      join(PRESETS_DIR, 'codex', 'AGENTS.md'),
      'utf-8'
    );
    expect(content).toContain('{{LANGUAGE_INSTRUCTIONS}}');
  });

  test('opencode README.md preset contains {{LANGUAGE_INSTRUCTIONS}} placeholder', async () => {
    const content = await readFile(
      join(PRESETS_DIR, 'opencode', 'README.md'),
      'utf-8'
    );
    expect(content).toContain('{{LANGUAGE_INSTRUCTIONS}}');
  });

  test('install with locale=es injects Spanish instruction into CLAUDE.md', async () => {
    const modelConfig = await loadModelConfig('claude');
    const manifest = await loadManifest('claude');
    await copyFromManifest(manifest, PRESETS_DIR, tmpDir, false, false, true, modelConfig, 'es');

    const content = await readFile(join(tmpDir, '.claude', 'CLAUDE.md'), 'utf-8');
    expect(content).toContain('Spanish prose/docs/reports/Markdown');
    expect(content).toContain('ñ');
    expect(content).not.toContain('{{LANGUAGE_INSTRUCTIONS}}');
  });

  test('install with locale=en injects English instruction into CLAUDE.md', async () => {
    const modelConfig = await loadModelConfig('claude');
    const manifest = await loadManifest('claude');
    await copyFromManifest(manifest, PRESETS_DIR, tmpDir, false, false, true, modelConfig, 'en');

    const content = await readFile(join(tmpDir, '.claude', 'CLAUDE.md'), 'utf-8');
    expect(content).toContain('Prose/docs/code comments: be terse and direct');
    expect(content).not.toContain('{{LANGUAGE_INSTRUCTIONS}}');
    expect(content).not.toContain('Spanish prose');
  });

  test('install with locale=es injects Spanish instruction into codex AGENTS.md', async () => {
    const modelConfig = await loadModelConfig('codex');
    const manifest = await loadManifest('codex');
    await copyFromManifest(manifest, PRESETS_DIR, tmpDir, false, false, true, modelConfig, 'es');

    const content = await readFile(join(tmpDir, '.codex', 'AGENTS.md'), 'utf-8');
    expect(content).toContain('Spanish prose/docs/reports/Markdown');
    expect(content).not.toContain('{{LANGUAGE_INSTRUCTIONS}}');
  });

  test('default locale (en) is used when no locale passed to copyFromManifest', async () => {
    const modelConfig = await loadModelConfig('claude');
    const manifest = await loadManifest('claude');
    await copyFromManifest(manifest, PRESETS_DIR, tmpDir, false, false, true, modelConfig);

    const content = await readFile(join(tmpDir, '.claude', 'CLAUDE.md'), 'utf-8');
    expect(content).toContain('Prose/docs/code comments: be terse and direct');
    expect(content).not.toContain('{{LANGUAGE_INSTRUCTIONS}}');
  });

  test('install agy with locale=es generates Spanish commit instructions and workflow', async () => {
    const modelConfig = await loadModelConfig('agy');
    const manifest = await loadManifest('agy');
    await copyFromManifest(manifest, PRESETS_DIR, tmpDir, false, false, true, modelConfig, 'es');

    const commitStyle = await readFile(join(tmpDir, '.agents', 'rules', 'commit-style.md'), 'utf-8');
    expect(commitStyle).toContain('Idioma: **español neutro** siempre');
    expect(commitStyle).not.toContain('{{COMMIT_STYLE}}');

    const commitSkill = await readFile(join(tmpDir, '.agents', 'skills', 'commit', 'SKILL.md'), 'utf-8');
    expect(commitSkill).toContain('Genera un commit en español');
    expect(commitSkill).not.toContain('Genera un commit en inglés');
    expect(commitSkill).not.toContain('{{COMMIT_WORKFLOW}}');

    // Check that there are no duplicate frontmatter blocks (only 1 occurrence of name: commit in the file)
    const matches = commitSkill.match(/name: commit/g);
    expect(matches).not.toBeNull();
    expect(matches!.length).toBe(1);
  });

  test('install agy with locale=en generates English commit instructions and workflow', async () => {
    const modelConfig = await loadModelConfig('agy');
    const manifest = await loadManifest('agy');
    await copyFromManifest(manifest, PRESETS_DIR, tmpDir, false, false, true, modelConfig, 'en');

    const commitStyle = await readFile(join(tmpDir, '.agents', 'rules', 'commit-style.md'), 'utf-8');
    expect(commitStyle).toContain('Language: **neutral English** always');
    expect(commitStyle).not.toContain('{{COMMIT_STYLE}}');

    const commitSkill = await readFile(join(tmpDir, '.agents', 'skills', 'commit', 'SKILL.md'), 'utf-8');
    expect(commitSkill).toContain('Generates a commit in English');
    expect(commitSkill).not.toContain('Genera un commit en español');
    expect(commitSkill).not.toContain('{{COMMIT_WORKFLOW}}');
  });
});



describe('End-to-end: CLI install preset renders model names', () => {
  beforeAll(async () => {
    await cleanup();
  });
  beforeEach(async () => {
    await cleanup();
  });

  test('opencode: install preset creates agent files (files exist)', async () => {
    await runCli(['init', '--force']);
    const result = await runCli(['install', 'preset', '--target=opencode', '--force']);
    expect(result.exitCode).toBe(0);

    for (const file of ALL_AGENT_FILES) {
      expect(existsSync(join(TEST_DIR, '.opencode', 'agents', file))).toBe(true);
    }
  });

  test('claude: install preset creates agent files (files exist)', async () => {
    await runCli(['init', '--force']);
    const result = await runCli(['install', 'preset', '--target=claude', '--force']);
    expect(result.exitCode).toBe(0);

    for (const file of ALL_AGENT_FILES) {
      expect(existsSync(join(TEST_DIR, '.claude', 'agents', file))).toBe(true);
    }
  });

  test('codex: install preset creates AGENTS.md', async () => {
    await runCli(['init', '--force']);
    const result = await runCli(['install', 'preset', '--target=codex', '--force']);
    expect(result.exitCode).toBe(0);
    expect(existsSync(join(TEST_DIR, '.codex', 'AGENTS.md'))).toBe(true);
  });

  // --- TEMPLATE RENDERING (Acceptance Criteria) ---
  // These test that the CLI renders model names in generated files.

  test('opencode: architect.md should have rendered model names (no placeholders)', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=opencode', '--force']);

    const content = await readFile(
      join(TEST_DIR, '.opencode', 'agents', 'architect.md'),
      'utf-8'
    );
    // opencode install: frontmatter has the opencode model for architect
    expect(content).toContain('deepseek-v4.1-flash');
    // Should NOT contain placeholders
    expect(content).not.toContain('{{MODEL}}');
    expect(content).not.toContain('{{MODEL_CLAUDE}}');
    expect(content).not.toContain('{{MODEL_OPENCODE}}');
    expect(content).not.toContain('{{MODEL_CODEX}}');
  });

  test('opencode: all 8 agent files should have no placeholders', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=opencode', '--force']);

    for (const file of ALL_AGENT_FILES) {
      const content = await readFile(join(TEST_DIR, '.opencode', 'agents', file), 'utf-8');
      expect(content).not.toContain('{{MODEL}}');
      expect(content).not.toContain('{{MODEL_');
    }
  });

  test('opencode: tester.md should have correct model name in frontmatter', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=opencode', '--force']);

    const content = await readFile(join(TEST_DIR, '.opencode', 'agents', 'tester.md'), 'utf-8');
    // opencode install: frontmatter has opencode model for tester
    expect(content).toContain('mimo-v2.6-flash');
    expect(content).not.toContain('{{MODEL}}');
  });

  test('codex native role file uses the canonical Codex model', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=codex', '--force']);

    const content = await readFile(join(TEST_DIR, '.codex', 'AGENTS.md'), 'utf-8');
    const runtimeConfig = await readFile(join(TEST_DIR, '.codex', 'config.toml'), 'utf-8');
    expect(runtimeConfig).toContain('model = "gpt-6.2-sol"');
    expect(runtimeConfig).toContain('model_reasoning_effort = "medium"');
    const nativeRole = await readFile(join(TEST_DIR, '.codex/agents/cc-architect.toml'), 'utf8');
    expect(nativeRole).toContain('gpt-6.2-astra');
    expect(content).toContain('.codex/agents/cc-<role>.toml');
    expect(content).not.toContain('{{MODEL_CODEX}}');
    expect(content).not.toContain('{{MODEL_CLAUDE}}');
    expect(content).not.toContain('{{MODEL_OPENCODE}}');
    // claude and opencode models should NOT appear in codex AGENTS.md
    expect(content).not.toContain('claude-opus-4-7');
    expect(content).not.toContain('deepseek-v4.1-flash');
  });

  test('claude: architect.md should have claude model in frontmatter', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=claude', '--force']);

    const content = await readFile(
      join(TEST_DIR, '.claude', 'agents', 'architect.md'),
      'utf-8'
    );
    // claude install: frontmatter has claude model for architect
    expect(content).toContain('claude-opus-5-5');
    expect(content).not.toContain('{{MODEL}}');
    expect(content).not.toContain('{{MODEL_CLAUDE}}');
  });

  test('gemini: install preset creates agent files (files exist)', async () => {
    await runCli(['init', '--force']);
    const result = await runCli(['install', 'preset', '--target=gemini', '--force']);
    expect(result.exitCode).toBe(0);

    for (const file of ALL_AGENT_FILES) {
      expect(existsSync(join(TEST_DIR, '.gemini', 'agents', file))).toBe(true);
    }
  });

  test('cursor: install preset creates agent files (files exist)', async () => {
    await runCli(['init', '--force']);
    const result = await runCli(['install', 'preset', '--target=cursor', '--force']);
    expect(result.exitCode).toBe(0);

    for (const file of CURSOR_AGENT_FILES) {
      expect(existsSync(join(TEST_DIR, '.cursor', 'agents', file))).toBe(true);
    }
  });

  test('gemini: architect.md should have gemini model in frontmatter', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=gemini', '--force']);

    const content = await readFile(
      join(TEST_DIR, '.gemini', 'agents', 'architect.md'),
      'utf-8'
    );
    expect(content).toContain('gemini-4-neon');
    expect(content).not.toContain('{{MODEL}}');
  });

  test('cursor: architect.md should have cursor model in frontmatter', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=cursor', '--force']);

    const content = await readFile(
      join(TEST_DIR, '.cursor', 'agents', 'architect.md'),
      'utf-8'
    );
    expect(content).toContain('claude-opus-5-5-high');
    expect(content).not.toContain('{{MODEL}}');
  });

  test('target=all should render for all five presets', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=all', '--force']);

    const opencodeContent = await readFile(
      join(TEST_DIR, '.opencode', 'agents', 'architect.md'),
      'utf-8'
    );
    expect(opencodeContent).not.toContain('{{MODEL}}');
    expect(opencodeContent).not.toContain('{{MODEL_');
    expect(opencodeContent).toContain('deepseek-v4.1-flash');

    const claudeContent = await readFile(
      join(TEST_DIR, '.claude', 'agents', 'architect.md'),
      'utf-8'
    );
    expect(claudeContent).not.toContain('{{MODEL}}');
    expect(claudeContent).not.toContain('{{MODEL_');
    expect(claudeContent).toContain('claude-opus-5-5');

    const codexContent = await readFile(join(TEST_DIR, '.codex', 'AGENTS.md'), 'utf-8');
    expect(codexContent).not.toContain('{{MODEL_');
    expect(await readFile(join(TEST_DIR, '.codex/agents/cc-architect.toml'), 'utf8')).toContain('gpt-6.2-astra');

    const geminiContent = await readFile(
      join(TEST_DIR, '.gemini', 'agents', 'architect.md'),
      'utf-8'
    );
    expect(geminiContent).not.toContain('{{MODEL}}');
    expect(geminiContent).not.toContain('{{MODEL_');
    expect(geminiContent).toContain('gemini-4-neon');

    const cursorContent = await readFile(
      join(TEST_DIR, '.cursor', 'agents', 'architect.md'),
      'utf-8'
    );
    expect(cursorContent).not.toContain('{{MODEL}}');
    expect(cursorContent).not.toContain('{{MODEL_');
    expect(cursorContent).toContain('claude-opus-5-5-high');
  });

  test('orchestrator agent should have correct opencode model in frontmatter', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=opencode', '--force']);

    const content = await readFile(
      join(TEST_DIR, '.opencode', 'agents', 'orchestrator.md'),
      'utf-8'
    );
    // opencode install: frontmatter has opencode model for orchestrator
    expect(content).toContain('deepseek-v4.1-flash');
    expect(content).not.toContain('{{MODEL}}');
  });

  test('docs agent should have correct opencode model in frontmatter', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=opencode', '--force']);

    const content = await readFile(join(TEST_DIR, '.opencode', 'agents', 'docs.md'), 'utf-8');
    // opencode install: frontmatter has opencode model for docs
    expect(content).toContain('muse-spark-1.3-contributor');
    expect(content).not.toContain('{{MODEL}}');
  });
});

// ========== 7. Tool Name Substitution Tests ==========

describe('Tool name substitution', () => {
  beforeAll(async () => {
    await cleanup();
  });
  beforeEach(async () => {
    await cleanup();
  });

  test('opencode: architect.md should use permissions and omit deprecated tools', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=opencode', '--force']);

    const content = await readFile(
      join(TEST_DIR, '.opencode', 'agents', 'architect.md'),
      'utf-8'
    );
    expect(content).not.toContain('tools:');
    expect(content).not.toContain('file_read / view_file');
    expect(content).not.toContain('dir_list / glob');
    expect(content).not.toContain('grep_search / search');
    expect(content).not.toContain('maxTurns:');
    expect(content).toContain('permission:');
    expect(content).toContain('  read: allow');
    expect(content).toContain('  glob: allow');
    expect(content).toContain('  grep: allow');
  });

  test('claude: architect.md should have claude tool names', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=claude', '--force']);

    const content = await readFile(
      join(TEST_DIR, '.claude', 'agents', 'architect.md'),
      'utf-8'
    );
    expect(content).toContain('tools: ViewCodeItem / ReadFile, Glob, Grep');
  });

  test('codex: short runner entry has no role tool frontmatter', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=codex', '--force']);

    const content = await readFile(join(TEST_DIR, '.codex', 'AGENTS.md'), 'utf-8');
    // Tool responsibilities are held in native role contracts.
    expect(content).not.toContain('tools:');
  });

  test('gemini: architect.md should have gemini tool names', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=gemini', '--force']);

    const content = await readFile(
      join(TEST_DIR, '.gemini', 'agents', 'architect.md'),
      'utf-8'
    );
    expect(content).toContain('tools: view_file, list_dir, search_grep');
  });

  test('cursor: architect.md should have native Cursor frontmatter', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=cursor', '--force']);

    const content = await readFile(
      join(TEST_DIR, '.cursor', 'agents', 'architect.md'),
      'utf-8'
    );
    expect(content).toContain('readonly: true');
    expect(content).toContain('is_background: false');
    expect(content).toContain('description:');
    expect(content).not.toContain('mode: subagent');
    expect(content).not.toContain('permission:');
  });

  test('opencode: implementer.md should use permissions and omit deprecated tools', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=opencode', '--force']);

    const content = await readFile(
      join(TEST_DIR, '.opencode', 'agents', 'implementer.md'),
      'utf-8'
    );
    expect(content).not.toContain('tools:');
    expect(content).not.toContain('file_read / view_file');
    expect(content).not.toContain('file_write');
    expect(content).not.toContain('file_patch / edit');
    expect(content).not.toContain('bash / run_command');
    expect(content).not.toContain('dir_list / glob');
    expect(content).not.toContain('grep_search / search');
    expect(content).toContain('permission:');
    expect(content).toContain('  read: allow');
    expect(content).toContain('  edit: allow');
    expect(content).toContain('  bash:');
    expect(content).toContain('  glob: allow');
    expect(content).toContain('  grep: allow');
  });

  test('gemini: implementer.md should have all 6 tool names', async () => {
    await runCli(['init', '--force']);
    await runCli(['install', 'preset', '--target=gemini', '--force']);

    const content = await readFile(
      join(TEST_DIR, '.gemini', 'agents', 'implementer.md'),
      'utf-8'
    );
    expect(content).toContain(
      'tools: view_file, write_file, patch_file, execute_command, list_dir, search_grep'
    );
  });
});

afterAll(async () => {
  if (TEST_DIR) {
    await rm(TEST_DIR, { recursive: true, force: true });
  }
});
