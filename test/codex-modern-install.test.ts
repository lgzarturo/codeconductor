import { afterEach, describe, expect, test } from 'bun:test';
import { mkdtemp, readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadManifest, loadModelConfig, PRESETS_DIR } from '../src/core/presets/manifest-loader';
import { copyFromManifest } from '../src/core/presets/file-copier';
import { validateCodexDiscovery } from '../src/core/presets/codex-doctor';
import { recordManagedFiles } from '../src/core/install/installation-state';
import type { IndividualRunnerTarget } from '../src/core/runner/runner-target';

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
async function temporary() { const root = await mkdtemp(join(tmpdir(), 'cc-codex-modern-')); roots.push(root); return root; }
async function install(root: string, target: IndividualRunnerTarget, force = false) {
  const results = await copyFromManifest(await loadManifest(target), PRESETS_DIR, root, false, false, force, await loadModelConfig(target));
  expect(results.filter(r => r.action === 'error')).toEqual([]);
  await recordManagedFiles(root, results.filter(r => ['written', 'merged', 'appended'].includes(r.action)).map(r => r.dest), { cliVersion: '1.9.1', target });
  return results;
}

describe('modern Codex installation', () => {
  test('Codex keeps the bootstrap compact and resolves on-demand workflows', async () => {
    const root = await temporary();
    await install(root, 'codex');
    const read = (path: string) => readFile(join(root, path), 'utf8');
    const entry = await read('AGENTS.md');
    expect(entry).toContain('.codex/AGENTS.md');
    const bootstrap = await read('.codex/AGENTS.md');
    expect(Buffer.byteLength(bootstrap)).toBeLessThanOrEqual(2400);
    const router = '.agents/skills/using-cc-skills/SKILL.md';
    expect(bootstrap).toContain(router);
    const index = await read(router);
    for (const name of ['cc-feature', 'cc-tdd-cycle', 'cc-review']) {
      expect(index).toContain(name);
      const dispatcher = await read(`.agents/skills/${name}/SKILL.md`);
      const workflow = `.codex/workflows/${name}.md`;
      expect(dispatcher).toContain(workflow);
      expect((await read(workflow)).trim().length).toBeGreaterThan(0);
    }
  });

  test('skills are discovered in .agents and runner bootstraps coexist in either order', async () => {
    const a = await temporary(); const b = await temporary();
    for (const target of ['codex', 'agy', 'pi', 'muse'] as const) await install(a, target);
    for (const target of ['muse', 'pi', 'agy', 'codex'] as const) await install(b, target);
    expect(await readFile(join(a, 'AGENTS.md'), 'utf8')).toBe(await readFile(join(b, 'AGENTS.md'), 'utf8'));
    for (const path of ['.codex/AGENTS.md', '.pi/AGENTS.md', '.muse/AGENTS.md', '.agents/skills/cc-feature/SKILL.md']) {
      expect(await readFile(join(a, path), 'utf8')).toBe(await readFile(join(b, path), 'utf8'));
    }
    expect(await validateCodexDiscovery(a)).toEqual([]);
    const before = await readFile(join(a, '.agents/skills/cc-feature/SKILL.md'), 'utf8');
    await install(a, 'codex');
    expect(await readFile(join(a, '.agents/skills/cc-feature/SKILL.md'), 'utf8')).toBe(before);
  });

  test('retires only legacy skill files with recorded ownership and matching hashes', async () => {
    const root = await temporary();
    const legacy = join(root, '.codex/skills/custom/SKILL.md');
    await mkdir(join(root, '.codex/skills/custom'), { recursive: true });
    await writeFile(legacy, 'old managed skill');
    await recordManagedFiles(root, [legacy], { cliVersion: '1.9.1', target: 'codex' });
    await install(root, 'codex');
    expect(await Bun.file(legacy).exists()).toBe(false);
  });

  test('ignores Codex .system and third-party skills in .codex/skills', async () => {
    const root = await temporary();
    const systemSkill = join(root, '.codex/skills/.system/imagegen/SKILL.md');
    const sharedSkill = join(root, '.codex/skills/_shared/SKILL.md');
    const thirdPartySkill = join(root, '.codex/skills/sdd-apply/strict-tdd.md');
    await mkdir(join(root, '.codex/skills/.system/imagegen'), { recursive: true });
    await mkdir(join(root, '.codex/skills/_shared'), { recursive: true });
    await mkdir(join(root, '.codex/skills/sdd-apply'), { recursive: true });
    await writeFile(systemSkill, 'system skill');
    await writeFile(sharedSkill, 'shared skill');
    await writeFile(thirdPartySkill, 'third-party skill');

    await install(root, 'codex');
    await install(root, 'codex', true);

    expect(await readFile(systemSkill, 'utf8')).toBe('system skill');
    expect(await readFile(sharedSkill, 'utf8')).toBe('shared skill');
    expect(await readFile(thirdPartySkill, 'utf8')).toBe('third-party skill');
    expect(await validateCodexDiscovery(root)).toEqual([]);
  });

  test('reports modified owned or unowned bundled legacy skills without force and preserves them with force', async () => {
    for (const owned of [true, false]) {
      const root = await temporary();
      const legacy = owned
        ? join(root, '.codex/skills/custom/SKILL.md')
        : join(root, '.codex/skills/cc-feature/SKILL.md');
      await mkdir(join(legacy, '..'), { recursive: true });
      await writeFile(legacy, 'original');
      if (owned) await recordManagedFiles(root, [legacy], { cliVersion: '1.9.1', target: 'codex' });
      await writeFile(legacy, 'user customization');

      const blocked = await copyFromManifest(await loadManifest('codex'), PRESETS_DIR, root, false, false, false, await loadModelConfig('codex'));
      expect(blocked.some(r => r.action === 'error' && r.error?.includes('legacy') && r.error.includes(legacy))).toBe(true);
      expect(await readFile(legacy, 'utf8')).toBe('user customization');
      expect(await Bun.file(join(root, '.codex/config.toml')).exists()).toBe(false);

      const forced = await copyFromManifest(await loadManifest('codex'), PRESETS_DIR, root, false, false, true, await loadModelConfig('codex'));
      expect(forced.filter(r => r.action === 'error')).toEqual([]);
      expect(forced.some(r => r.warnings?.some(w => w.includes(legacy)))).toBe(true);
      expect(await readFile(legacy, 'utf8')).toBe('user customization');
      expect(await Bun.file(join(root, '.codex/config.toml')).exists()).toBe(true);
    }
  });

  test('updates managed block in .codex/AGENTS.md while preserving personal prose', async () => {
    const root = await temporary();
    await install(root, 'codex');
    const agentsMd = join(root, '.codex/AGENTS.md');
    const custom = [
      '# Personal AI Standard',
      'Keep my personal instructions.',
      '',
      '<!-- CODECONDUCTOR:BEGIN managed -->',
      '# Old managed block',
      '<!-- CODECONDUCTOR:END managed -->',
      '',
      'Personal footer.',
      '',
    ].join('\n');
    await writeFile(agentsMd, custom);

    for (const force of [false, true]) {
      const results = await copyFromManifest(await loadManifest('codex'), PRESETS_DIR, root, false, false, force, await loadModelConfig('codex'));
      expect(results.filter(r => r.action === 'error')).toEqual([]);
      const updated = await readFile(agentsMd, 'utf8');
      expect(updated).toContain('Keep my personal instructions.');
      expect(updated).toContain('Personal footer.');
      expect(updated).not.toContain('# Old managed block');
      expect(updated).toContain('<!-- CODECONDUCTOR:BEGIN managed -->');
    }
  });

  test('skips unowned shared dispatcher without force and updates it with force', async () => {
    const root = await temporary();
    const dispatcher = join(root, '.agents/skills/cc-backlog/SKILL.md');
    await mkdir(join(dispatcher, '..'), { recursive: true });
    await writeFile(dispatcher, 'old unowned dispatcher');

    const nonForced = await copyFromManifest(await loadManifest('codex'), PRESETS_DIR, root, false, false, false, await loadModelConfig('codex'));
    expect(nonForced.filter(r => r.action === 'error')).toEqual([]);
    expect(await readFile(dispatcher, 'utf8')).toBe('old unowned dispatcher');

    const incremental = await copyFromManifest(
      await loadManifest('codex'), PRESETS_DIR, root, false, false, false,
      await loadModelConfig('codex'), 'en', undefined, { updateManagedOverwrite: true }
    );
    expect(incremental.some(r => r.action === 'error' && r.dest === dispatcher)).toBe(true);
    expect(await readFile(dispatcher, 'utf8')).toBe('old unowned dispatcher');

    const forced = await copyFromManifest(await loadManifest('codex'), PRESETS_DIR, root, false, false, true, await loadModelConfig('codex'));
    expect(forced.filter(r => r.action === 'error')).toEqual([]);
    expect(await readFile(dispatcher, 'utf8')).not.toBe('old unowned dispatcher');
  });

  test('refuses to replace an unverified legacy root runner block', async () => {
    const root = await temporary();
    const original = '<!-- CODECONDUCTOR:BEGIN managed -->\n# CodeConductor — Pi Preset\nUser changes\n<!-- CODECONDUCTOR:END managed -->\n';
    await writeFile(join(root, 'AGENTS.md'), original);
    const results = await copyFromManifest(await loadManifest('codex'), PRESETS_DIR, root, false, false, true, await loadModelConfig('codex'));
    expect(results.some(result => result.action === 'error' && result.dest === join(root, 'AGENTS.md'))).toBe(true);
    expect(await readFile(join(root, 'AGENTS.md'), 'utf8')).toBe(original);
    expect(await Bun.file(join(root, '.codex/config.toml')).exists()).toBe(false);
  });

  test('preserves a customized shared dispatcher during forced Antigravity install', async () => {
    const root = await temporary(); await install(root, 'codex');
    const path = join(root, '.agents/skills/cc-feature/SKILL.md');
    const custom = (await readFile(path, 'utf8')) + '\nPersonal workflow instructions\n';
    await writeFile(path, custom);
    const results = await copyFromManifest(await loadManifest('agy'), PRESETS_DIR, root, false, false, true, await loadModelConfig('agy'));
    expect(results.some(result => result.action === 'error' && result.dest === path)).toBe(true);
    expect(await readFile(path, 'utf8')).toBe(custom);
  });

  test('a global Antigravity dry run does not conflict with project Codex dispatchers', async () => {
    const root = await temporary(); await install(root, 'codex');
    const path = join(root, '.agents/skills/cc-feature/SKILL.md');
    await writeFile(path, 'personal project dispatcher');
    const manifest = await loadManifest('agy');
    const sharedOnly = { ...manifest, entries: manifest.entries.filter(entry => entry.src === 'agy/skills') };
    const results = await copyFromManifest(sharedOnly, PRESETS_DIR, root, true, true, true, await loadModelConfig('agy'));
    expect(results.some(result => result.action === 'error')).toBe(false);
    expect(await readFile(path, 'utf8')).toBe('personal project dispatcher');
  });

  test('adds the shared bootstrap without replacing a markerless personal root file', async () => {
    const root = await temporary();
    await writeFile(join(root, 'AGENTS.md'), '# Personal instructions\nKeep my project conventions.\n');
    await install(root, 'codex', true);
    const rootInstructions = await readFile(join(root, 'AGENTS.md'), 'utf8');
    expect(rootInstructions).toContain('Keep my project conventions.');
    expect(rootInstructions).toContain('CodeConductor entrypoint');
  });

  test('preserves customized native agent files on forced reinstall', async () => {
    const root = await temporary(); await install(root, 'codex');
    const agent = join(root, '.codex/agents/cc-architect.toml');
    const custom = 'name = "cc-architect"\nmodel = "personal-model"\n';
    await writeFile(agent, custom);
    const results = await copyFromManifest(await loadManifest('codex'), PRESETS_DIR, root, false, false, true, await loadModelConfig('codex'));
    expect(results.some(r => r.action === 'error' && r.dest === agent)).toBe(true);
    expect(await readFile(agent, 'utf8')).toBe(custom);
  });
});
