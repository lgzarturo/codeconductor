import { describe, expect, test, beforeEach, afterEach } from 'bun:test';
import { join } from 'node:path';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { buildCommand } from '../src/commands/build.command';
import { loadGoal } from '../src/core/goal/goal-state';

const TMP_DIR = join(import.meta.dir, 'fixtures', 'build-tmp');

const PLAN = `# Ship login

## Login form

- Renders email and password fields

Test: bun test

### Scope

- src/auth/login.ts

## Session refresh

Depends: Login form

- Refreshes tokens before expiry
`;

describe('buildCommand', () => {
  beforeEach(async () => {
    await mkdir(TMP_DIR, { recursive: true });
    await writeFile(join(TMP_DIR, 'plan.md'), PLAN);
  });

  afterEach(async () => {
    await rm(TMP_DIR, { recursive: true, force: true });
  });

  test('plan writes the goal graph and verify plans', async () => {
    const result = await buildCommand({
      subcommand: 'plan',
      projectRoot: TMP_DIR,
      output: 'json',
      file: 'plan.md',
    });
    expect(result.code).toBe(0);
    const data = result.data as { success: boolean; tasks: { id: string }[]; dir: string };
    expect(data.success).toBe(true);
    expect(data.tasks).toHaveLength(2);

    const goal = await loadGoal(TMP_DIR);
    expect(goal.success).toBe(true);

    const verifyRaw = await readFile(join(TMP_DIR, data.dir, 'verify.json'), 'utf-8');
    const verify = JSON.parse(verifyRaw) as Record<string, { testCommandSource: string }>;
    expect(verify['build-01-login-form'].testCommandSource).toBe('explicit');
  });

  test('plan refuses paths outside the project', async () => {
    const result = await buildCommand({
      subcommand: 'plan',
      projectRoot: TMP_DIR,
      output: 'json',
      file: '../outside.md',
    });
    expect(result.code).toBe(1);
    const data = result.data as { errors: string[] };
    expect(data.errors.join(' ')).toContain('outside the project');
  });

  test('plan fails closed on markdown without tasks', async () => {
    await writeFile(join(TMP_DIR, 'empty.md'), '# Nothing here\n\nJust prose.\n');
    const result = await buildCommand({
      subcommand: 'plan',
      projectRoot: TMP_DIR,
      output: 'json',
      file: 'empty.md',
    });
    expect(result.code).toBe(1);
  });

  test('next claims the first ready task with its verify plan', async () => {
    await buildCommand({ subcommand: 'plan', projectRoot: TMP_DIR, output: 'json', file: 'plan.md' });
    const result = await buildCommand({ subcommand: 'next', projectRoot: TMP_DIR, output: 'json' });
    expect(result.code).toBe(0);
    const data = result.data as {
      task: { id: string };
      verifyPlan: { testCommand: string; gates: string[] } | null;
    };
    expect(data.task.id).toBe('build-01-login-form');
    expect(data.verifyPlan?.testCommand).toBe('bun test');
    expect(data.verifyPlan?.gates).toContain('scope-guard');
  });

  test('done without evidence records a strike instead of completing', async () => {
    await buildCommand({ subcommand: 'plan', projectRoot: TMP_DIR, output: 'json', file: 'plan.md' });
    await buildCommand({ subcommand: 'next', projectRoot: TMP_DIR, output: 'json' });
    const result = await buildCommand({
      subcommand: 'done',
      projectRoot: TMP_DIR,
      output: 'json',
      taskId: 'build-01-login-form',
    });
    expect(result.code).toBe(1);
    const data = result.data as { errors: string[] };
    expect(data.errors.join(' ')).toContain('strike 1/3');

    const goal = await loadGoal(TMP_DIR);
    expect(goal.success).toBe(true);
    if (!goal.success) return;
    const task = goal.data.tasks.find((t) => t.id === 'build-01-login-form');
    expect(task?.status).toBe('in-progress');
    expect(task?.consecutive_failures).toBe(1);
  });

  test('three failed done attempts trip the breaker', async () => {
    await buildCommand({ subcommand: 'plan', projectRoot: TMP_DIR, output: 'json', file: 'plan.md' });
    await buildCommand({ subcommand: 'next', projectRoot: TMP_DIR, output: 'json' });
    for (let i = 0; i < 3; i++) {
      await buildCommand({
        subcommand: 'done',
        projectRoot: TMP_DIR,
        output: 'json',
        taskId: 'build-01-login-form',
      });
    }
    const goal = await loadGoal(TMP_DIR);
    expect(goal.success).toBe(true);
    if (!goal.success) return;
    const task = goal.data.tasks.find((t) => t.id === 'build-01-login-form');
    expect(task?.status).toBe('blocked');
    expect(task?.frozen).toBe(true);
  });

  test('done refuses tasks that were never claimed', async () => {
    await buildCommand({ subcommand: 'plan', projectRoot: TMP_DIR, output: 'json', file: 'plan.md' });
    const result = await buildCommand({
      subcommand: 'done',
      projectRoot: TMP_DIR,
      output: 'json',
      taskId: 'build-01-login-form',
    });
    expect(result.code).toBe(1);
    const data = result.data as { errors: string[] };
    expect(data.errors.join(' ')).toContain('build next');
  });

  test('status reports the graph', async () => {
    await buildCommand({ subcommand: 'plan', projectRoot: TMP_DIR, output: 'json', file: 'plan.md' });
    const result = await buildCommand({ subcommand: 'status', projectRoot: TMP_DIR, output: 'json' });
    expect(result.code).toBe(0);
    const data = result.data as { tasks: unknown[] };
    expect(data.tasks).toHaveLength(2);
  });
});
