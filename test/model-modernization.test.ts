import { expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { copyFromManifest, mergePresetSettings } from '../src/core/presets/file-copier';
import { loadManifest, loadModelConfig } from '../src/core/presets/manifest-loader';
import { INDIVIDUAL_TARGETS } from '../src/core/runner/runner-target';

const demanding = ['architect', 'reviewer', 'security-reviewer', 'contract-builder', 'devil'];
const light = ['task-coach', 'planner', 'goal-planner', 'repo-explorer', 'docs'];

for (const target of INDIVIDUAL_TARGETS) {
  test(`${target}: all 14 approved model assignments install without inference`, async () => {
    const config = await loadModelConfig(target);
    expect(Object.keys(config.agents)).toHaveLength(14);
    for (const [role, models] of Object.entries(config.agents)) {
      const high = demanding.includes(role);
      const low = light.includes(role);
      expect(models.claude).toBe(high ? 'claude-opus-5-5' : low ? 'claude-haiku-5-5' : 'claude-sonnet-5-5');
      expect(models.pi).toBe(models.claude);
      expect(models.codex).toBe(high ? 'gpt-6.2-astra' : low ? 'gpt-6-luna' : 'gpt-6.2-sol');
      expect(models.gemini).toBe(high ? 'gemini-4-neon' : 'gemini-4-hydrogen');
      expect(models.agy).toBe(high ? 'gemini-4-neon-high' : low ? 'gemini-4-hydrogen-low' : 'claude-sonnet-5-5-medium');
      expect(models.muse).toBe(high ? 'muse-wonder-1.0' : 'muse-spark-1.3');
      expect(models.grok).toBe('grok-4.7-high-fast');
    }
    const dir = await mkdtemp(join(tmpdir(), `cc-models-${target}-`));
    try {
      const results = await copyFromManifest(await loadManifest(target), resolve(import.meta.dir, '../presets'), dir, false, false, true, config);
      expect(results.filter(result => result.action === 'error')).toEqual([]);
      expect(results.some(result => result.action === 'written' || result.action === 'merged')).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 15_000);
}

test('settings refresh detects no update from a personal model alone', () => {
  const personal = { model: 'personal/default', small_model: 'personal/small', agent: { reviewer: { model: 'personal/reviewer' } } };
  expect(mergePresetSettings(personal, { model: 'new/default', small_model: 'new/small', agent: { reviewer: { model: 'new/reviewer' } } })).toEqual(personal);
});
