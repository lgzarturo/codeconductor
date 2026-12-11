import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { err, ok, type Result } from '../../utils/result';
import { inferEvidenceRequired } from '../planner/product-planner';
import type { CoverageEntry, TaskDraftMeta, VerifyScript } from './markdown-intake';
import type { GoalGraphInput, GoalTaskInput } from '../../validation/schemas';

export const BUILD_STATE_DIR = '.codeconductor/build';

export interface TaskVerifyPlan {
  readonly taskId: string;
  readonly testCommand?: string;
  readonly testCommandSource: 'explicit' | 'detected' | 'none';
  readonly scope: { readonly in: readonly string[]; readonly out: readonly string[] };
  readonly gates: readonly string[];
  readonly scripts: readonly VerifyScript[];
}

export interface BuildIndexEntry {
  readonly slug: string;
  readonly objective: string;
  readonly source: 'backlog' | 'markdown';
  readonly createdAt: string;
  readonly tasks: readonly string[];
}

export function slugifyObjective(objective: string): string {
  const slug = objective
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  return slug.length > 0 ? slug : 'build';
}

function hasTestScript(pkg: unknown): boolean {
  if (typeof pkg !== 'object' || pkg === null) return false;
  const scripts = (pkg as { scripts?: unknown }).scripts;
  if (typeof scripts !== 'object' || scripts === null) return false;
  return typeof (scripts as { test?: unknown }).test === 'string';
}

async function exists(path: string): Promise<boolean> {
  try {
    await readFile(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * Detect the repo's test command without executing anything.
 * Explicit `Test:` lines in the plan always win over this detection;
 * a repo with no recognized harness yields null (the runner must pass
 * `--command` to `tdd capture`, and `build done` still gates on evidence).
 */
export async function detectTestCommand(projectRoot: string): Promise<string | null> {
  try {
    const raw = await readFile(join(projectRoot, 'package.json'), 'utf-8');
    if (hasTestScript(JSON.parse(raw) as unknown)) {
      const bun = (await exists(join(projectRoot, 'bun.lock'))) ||
        (await exists(join(projectRoot, 'bun.lockb')));
      return bun ? 'bun test' : 'npm test';
    }
  } catch {
    // No package.json: not a node repo.
  }
  if (await exists(join(projectRoot, 'pytest.ini'))) return 'python -m pytest';
  for (const marker of ['pyproject.toml', 'setup.cfg']) {
    try {
      const body = await readFile(join(projectRoot, marker), 'utf-8');
      if (body.includes('[tool.pytest') || body.includes('[tool:pytest]')) {
        return 'python -m pytest';
      }
    } catch {
      // Missing marker: keep looking.
    }
  }
  return null;
}

/**
 * Scope entries that can gate a git diff: file paths or globs. Conceptual
 * entries ("auth module") are recorded but cannot gate — listing them as a
 * gate would fail every diff, so `build done` only enforces path-like ones.
 */
export function isPathScope(entry: string): boolean {
  return entry.includes('/') || entry.includes('.') || entry.includes('*');
}

export function buildVerifyPlan(
  taskId: string,
  meta: TaskDraftMeta,
  detectedTestCommand: string | null,
  task: GoalTaskInput
): TaskVerifyPlan {
  // Same evidence rule `orchestrate run --complete` enforces: low-risk
  // tasks need acceptance evidence only; anything else also needs test
  // evidence, high-risk additionally a review approval.
  const gates = [...inferEvidenceRequired(task), 'rdd-receipt'];
  if (meta.scopeIn.some(isPathScope)) gates.push('scope-guard');
  if (meta.testCommand) {
    return {
      taskId,
      testCommand: meta.testCommand,
      testCommandSource: 'explicit',
      scope: { in: [...meta.scopeIn], out: [...meta.scopeOut] },
      gates,
      scripts: [...meta.scripts],
    };
  }
  if (detectedTestCommand) {
    return {
      taskId,
      testCommand: detectedTestCommand,
      testCommandSource: 'detected',
      scope: { in: [...meta.scopeIn], out: [...meta.scopeOut] },
      gates,
      scripts: [...meta.scripts],
    };
  }
  return {
    taskId,
    testCommandSource: 'none',
    scope: { in: [...meta.scopeIn], out: [...meta.scopeOut] },
    gates,
    scripts: [...meta.scripts],
  };
}

async function readBuildIndex(projectRoot: string): Promise<BuildIndexEntry[]> {
  try {
    const raw = await readFile(join(projectRoot, BUILD_STATE_DIR, 'index.json'), 'utf-8');
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as BuildIndexEntry[];
    return [];
  } catch {
    return [];
  }
}

export async function writeBuildState(
  projectRoot: string,
  slug: string,
  graph: GoalGraphInput,
  source: 'backlog' | 'markdown',
  coverage: readonly CoverageEntry[],
  meta: Readonly<Record<string, TaskDraftMeta>>
): Promise<Result<{ dir: string }, Error>> {
  try {
    const dir = join(projectRoot, BUILD_STATE_DIR, slug);
    await mkdir(dir, { recursive: true });
    const detected = await detectTestCommand(projectRoot);
    const plans: Record<string, TaskVerifyPlan> = {};
    for (const task of graph.tasks) {
      const taskMeta = meta[task.id] ?? {
        scopeIn: [],
        scopeOut: [],
        scripts: [],
      };
      plans[task.id] = buildVerifyPlan(task.id, taskMeta, detected, task);
    }
    await writeFile(join(dir, 'verify.json'), JSON.stringify(plans, null, 2));
    await writeFile(join(dir, 'coverage.json'), JSON.stringify(coverage, null, 2));
    const index = (await readBuildIndex(projectRoot)).filter((e) => e.slug !== slug);
    index.push({
      slug,
      objective: graph.objective,
      source,
      createdAt: new Date().toISOString(),
      tasks: graph.tasks.map((t) => t.id),
    });
    await writeFile(
      join(projectRoot, BUILD_STATE_DIR, 'index.json'),
      JSON.stringify(index, null, 2)
    );
    return ok({ dir: `${BUILD_STATE_DIR}/${slug}` });
  } catch (error) {
    return err(error instanceof Error ? error : new Error(String(error)));
  }
}

export async function findTaskVerifyPlan(
  projectRoot: string,
  taskId: string
): Promise<TaskVerifyPlan | null> {
  const index = await readBuildIndex(projectRoot);
  for (let i = index.length - 1; i >= 0; i--) {
    const entry = index[i];
    if (!entry.tasks.includes(taskId)) continue;
    try {
      const raw = await readFile(
        join(projectRoot, BUILD_STATE_DIR, entry.slug, 'verify.json'),
        'utf-8'
      );
      const plans = JSON.parse(raw) as Record<string, TaskVerifyPlan>;
      if (plans[taskId]) return plans[taskId];
    } catch {
      // Corrupt or missing verify file: keep looking.
    }
  }
  return null;
}
