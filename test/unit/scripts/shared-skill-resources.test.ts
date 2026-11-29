import { afterEach, describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { loadSharedSkills, sharedSkillPaths, syncAll } from '../../../scripts/sync-shared-skills';

const ROOT = resolve(import.meta.dir, '../../..');
const temporaryRoots: string[] = [];

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function put(root: string, path: string, content: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), 'cc-skill-resources-'));
  temporaryRoots.push(root);
  put(root, 'src/presets/shared-skills.yml', 'skills:\n  - name: example\n    targets: [claude, codex]\n');
  put(root, 'skills/example/SKILL.md', '# Example\n[Details](references/nested/details.md)\n');
  put(root, 'skills/example/references/nested/details.md', 'Canonical details\n');
  put(root, 'skills/example/scripts/check.py', 'print("example")\n');
  return root;
}

describe('shared skill auxiliary resources (BC-038)', () => {
  test('copies nested resources, refreshes owned resources and preserves custom and excluded files', () => {
    const root = fixture();
    put(root, 'presets/claude/skills/example/references/nested/details.md', 'Old generated details\n');
    put(root, 'presets/claude/skills/example/references/custom.md', 'Personal notes\n');
    put(root, 'presets/cursor/skills/example/SKILL.md', '# Cursor variant\n');
    put(root, 'presets/cursor/skills/example/references/nested/details.md', 'Cursor details\n');

    expect(loadSharedSkills(root).map((entry) => entry.name)).toEqual(['example']);
    expect(syncAll(root)).toBe(6);
    for (const target of ['claude', 'codex']) {
      const directory = join(root, 'presets', target, 'skills/example');
      expect(readFileSync(join(directory, 'references/nested/details.md'), 'utf-8')).toBe('Canonical details\n');
      expect(readFileSync(join(directory, 'scripts/check.py'), 'utf-8')).toBe('print("example")\n');
    }
    expect(readFileSync(join(root, 'presets/claude/skills/example/references/custom.md'), 'utf-8')).toBe('Personal notes\n');
    expect(readFileSync(join(root, 'presets/cursor/skills/example/references/nested/details.md'), 'utf-8')).toBe('Cursor details\n');
    expect(readFileSync(join(root, 'presets/cursor/skills/example/SKILL.md'), 'utf-8')).toBe('# Cursor variant\n');
    expect([...sharedSkillPaths(root)].sort()).toEqual(['claude', 'codex'].flatMap((target) => [
      `presets/${target}/skills/example/SKILL.md`,
      `presets/${target}/skills/example/references/nested/details.md`,
      `presets/${target}/skills/example/scripts/check.py`,
    ]).sort());
    const first = sharedSkillPaths(root).map((path) => [path, readFileSync(join(root, path), 'base64')]);
    expect(syncAll(root)).toBe(6);
    expect(sharedSkillPaths(root).map((path) => [path, readFileSync(join(root, path), 'base64')])).toEqual(first);
    expect(readFileSync(join(root, 'presets/codex/skills/example/references/nested/details.md'), 'utf-8')).toBe('Canonical details\n');
    put(root, 'skills/example/references/nested/details.md', 'Updated canonical details\n');
    syncAll(root);
    expect(readFileSync(join(root, 'presets/codex/skills/example/references/nested/details.md'), 'utf-8')).toBe('Updated canonical details\n');
  });

  test('all 17 referenced resources exist in the canonical skill tree', () => {
    const resources = {
      'multi-agent-orchestration': ['examples/orchestration_patterns.py', 'examples/framework_implementations.py', 'scripts/agent_communication.py', 'scripts/workflow_management.py', 'scripts/benchmarking.py'],
      'laravel-specialist': ['references/eloquent.md', 'references/routing.md', 'references/queues.md', 'references/livewire.md', 'references/testing.md'],
      'php-pro': ['references/modern-php-features.md', 'references/laravel-patterns.md', 'references/symfony-patterns.md', 'references/async-patterns.md', 'references/testing-quality.md'],
      'workflow-orchestration-patterns': ['references/details.md'],
      'pagespeed-insights': ['reference.md'],
    };
    for (const [name, paths] of Object.entries(resources)) {
      for (const path of paths) {
        expect(existsSync(join(ROOT, 'skills', name, path))).toBe(true);
      }
    }
  });

  test('testing-strategy resolves to the public Spring Boot skill as a compatibility alias', () => {
    const alias = readFileSync(join(ROOT, 'skills/testing-strategy/SKILL.md'), 'utf-8');
    expect(alias).toContain('name: testing-strategy');
    expect(alias).toContain('../spring-boot-testing-strategy/SKILL.md');
    expect(alias).not.toContain('## Testing Pyramid');
    for (const entry of loadSharedSkills().filter((entry) => entry.name === 'testing-strategy')) {
      for (const target of entry.targets) {
        expect(existsSync(join(ROOT, 'presets', target, 'skills/spring-boot-testing-strategy/SKILL.md'))).toBe(true);
      }
    }
  });
});
