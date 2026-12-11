import { describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { planFromMarkdown } from '../src/core/builder/markdown-intake';

const PLAN = `# Ship login

## Login form

- Renders email and password fields
- Submits to /api/login

Test: bun test

### Scope

- src/auth/login.ts

## Session refresh

Depends: Login form

- Refreshes tokens before expiry
`;

describe('planFromMarkdown (free markdown)', () => {
  test('maps h1 to objective and h2 sections to chained tasks', () => {
    const result = planFromMarkdown(PLAN, 'plan.md');
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.source).toBe('markdown');
    expect(result.data.graph.objective).toBe('Ship login');
    expect(result.data.graph.tasks).toHaveLength(2);
    const [first, second] = result.data.graph.tasks;
    expect(first.title).toBe('Login form');
    expect(first.acceptance_criteria).toHaveLength(2);
    expect(first.depends_on).toEqual([]);
    expect(second.depends_on).toEqual([first.id]);
    expect(result.data.meta[first.id].testCommand).toBe('bun test');
    expect(result.data.meta[first.id].scopeIn).toEqual(['src/auth/login.ts']);
  });

  test('ids are deterministic slugs', () => {
    const result = planFromMarkdown(PLAN, 'plan.md');
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.graph.tasks.map((t) => t.id)).toEqual([
      'build-01-login-form',
      'build-02-session-refresh',
    ]);
  });

  test('records coverage and ignored prose lines', () => {
    const result = planFromMarkdown(`${PLAN}\nSome stray paragraph.\n`, 'plan.md');
    expect(result.success).toBe(true);
    if (!result.success) return;
    const mapped = result.data.coverage.filter((c) => c.taskId);
    expect(mapped).toHaveLength(2);
    const ignored = result.data.coverage.flatMap((c) => c.ignoredLines);
    expect(ignored.length).toBeGreaterThan(0);
  });

  test('rejects markdown without an objective heading', () => {
    const result = planFromMarkdown('## Lone task\n\n- criterion\n', 'plan.md');
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.message).toContain('# <objective>');
  });

  test('rejects a task without acceptance criteria', () => {
    const result = planFromMarkdown('# Goal\n\n## Empty task\n\nJust prose.\n', 'plan.md');
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.message).toContain('no acceptance criteria');
  });

  test('rejects unknown type, risk, and dependency references', () => {
    const badType = planFromMarkdown('# G\n\n## T\n\nType: spaceship\n\n- c\n', 'p.md');
    expect(badType.success).toBe(false);
    const badRisk = planFromMarkdown('# G\n\n## T\n\nRisk: extreme\n\n- c\n', 'p.md');
    expect(badRisk.success).toBe(false);
    const badDep = planFromMarkdown('# G\n\n## T\n\nDepends: ghost\n\n- c\n', 'p.md');
    expect(badDep.success).toBe(false);
    if (!badDep.success) {
      expect(badDep.error.message).toContain('unknown task');
    }
  });

  test('takes the strict BACKLOG.md path when ## Global is present', async () => {
    const content = await readFile(
      join(import.meta.dir, 'fixtures', 'backlog', 'BACKLOG.md'),
      'utf-8'
    );
    const result = planFromMarkdown(content, 'BACKLOG.md');
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.source).toBe('backlog');
    expect(result.data.graph.tasks.length).toBeGreaterThan(0);
    expect(result.data.graph.tasks[0].id).toMatch(/^BC-\d+$/);
  });

  test('records fenced blocks as scripts without executing them', () => {
    const doc = '# G\n\n## T\n\n- c\n\n```sh\necho dangerous\n```\n';
    const result = planFromMarkdown(doc, 'p.md');
    expect(result.success).toBe(true);
    if (!result.success) return;
    const [task] = result.data.graph.tasks;
    const scripts = result.data.meta[task.id].scripts;
    expect(scripts).toHaveLength(1);
    expect(scripts[0].body).toBe('echo dangerous');
  });
});
