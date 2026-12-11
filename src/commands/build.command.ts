import { readFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { planFromMarkdown } from '../core/builder/markdown-intake';
import {
  findTaskVerifyPlan,
  isPathScope,
  slugifyObjective,
  writeBuildState,
} from '../core/builder/verify-plan';
import { loadConfig } from '../core/config/config-loader';
import { loadGoal, recordTaskStrike, writeGoal } from '../core/goal/goal-state';
import { inferEvidenceRequired } from '../core/planner/product-planner';
import type { DispatchMode } from '../core/hooks/hook-runner';
import {
  claimNextTask,
  completeTask,
  formatGoalStatus,
} from '../core/orchestrator/runtime-orchestrator';
import { checkScopeCompliance } from '../core/verification/scope-guard';
import {
  gateTaskCompletion,
  runVerification,
} from '../core/verification/verification-runner';
import type { OutputMode } from '../utils/logger';
import { rddStatus } from './rdd.command';

export interface BuildOptions {
  readonly subcommand: 'plan' | 'next' | 'done' | 'status';
  readonly projectRoot: string;
  readonly output: OutputMode;
  readonly file?: string;
  readonly taskId?: string;
  readonly allowCompileCheck?: boolean;
  readonly dispatch?: string;
}

type BuildResult = Promise<{ code: number; data?: unknown }>;

function fail(command: string, errors: string[]): { code: number; data: unknown } {
  return { code: 1, data: { success: false, command, errors } };
}

async function getProjectName(projectRoot: string): Promise<string> {
  const config = await loadConfig(projectRoot);
  return config.success ? config.data.project.name : 'project';
}

async function handlePlan(
  projectRoot: string,
  output: OutputMode,
  file?: string
): BuildResult {
  if (!file) {
    return fail('build plan', ['Usage: build plan --file <path-to-markdown>']);
  }
  const resolved = resolve(projectRoot, file);
  if (relative(projectRoot, resolved).startsWith('..')) {
    return fail('build plan', [`Refusing path outside the project: ${file}`]);
  }
  let content: string;
  try {
    content = await readFile(resolved, 'utf-8');
  } catch {
    return fail('build plan', [`Cannot read plan file: ${file}`]);
  }
  const intake = planFromMarkdown(content, file);
  if (!intake.success) {
    return fail('build plan', [intake.error.message]);
  }
  const { graph, coverage, meta, source } = intake.data;
  const written = await writeGoal(projectRoot, graph);
  if (!written.success) {
    return fail('build plan', [`Failed to write goal: ${written.error.message}`]);
  }
  const slug = slugifyObjective(graph.objective);
  const state = await writeBuildState(projectRoot, slug, graph, source, coverage, meta);
  if (!state.success) {
    return fail('build plan', [`Failed to write build state: ${state.error.message}`]);
  }
  const ignored = coverage.reduce((n, c) => n + c.ignoredLines.length, 0);
  if (output === 'json') {
    return {
      code: 0,
      data: {
        success: true,
        command: 'build plan',
        source,
        objective: graph.objective,
        tasks: graph.tasks,
        coverage,
        dir: state.data.dir,
        file: '.codeconductor/current-goal.yml',
      },
    };
  }
  const lines = [
    `Objective: ${graph.objective}`,
    `Source: ${source} (${file})`,
    '',
    `Tasks: ${graph.tasks.length} total`,
    ...graph.tasks.map(
      (t) => `- ${t.id} [${t.type}/${t.risk}] ${t.title} (depends: ${t.depends_on.join(', ') || 'none'})`
    ),
    '',
    `Coverage: ${coverage.filter((c) => c.taskId).length} sections mapped, ${ignored} line(s) ignored`,
    `Verify plans: ${state.data.dir}/verify.json`,
    'File: .codeconductor/current-goal.yml',
  ];
  return {
    code: 0,
    data: { success: true, command: 'build plan', output: lines.join('\n') },
  };
}

async function handleNext(
  projectRoot: string,
  output: OutputMode,
  dispatch?: string
): BuildResult {
  const projectName = await getProjectName(projectRoot);
  const next = await claimNextTask(
    projectRoot,
    projectName,
    dispatch as DispatchMode | undefined
  );
  if (!next.success) {
    return fail('build next', [next.error.message]);
  }
  const plan = await findTaskVerifyPlan(projectRoot, next.data.task.id);
  if (output === 'json') {
    return {
      code: 0,
      data: {
        success: true,
        command: 'build next',
        task: next.data.task,
        envelope: next.data.envelope,
        readyCount: next.data.readyCount,
        dispatchMode: next.data.dispatchMode,
        verifyPlan: plan,
      },
    };
  }
  const lines = [
    `Next task: ${next.data.task.id} — ${next.data.task.title}`,
    `Agent: ${next.data.task.agentType}`,
    `Mode: ${next.data.dispatchMode}`,
    `Test: ${plan?.testCommand ?? '(pass --command to tdd capture)'} [${plan?.testCommandSource ?? 'none'}]`,
    `Scope: ${plan?.scope.in.join(', ') || 'unbounded'}`,
    `Gates: ${plan?.gates.join(', ') ?? 'acceptance_criteria_met, tests_passed'}`,
    `Ready tasks: ${next.data.readyCount}`,
  ];
  return { code: 0, data: { success: true, command: 'build next', output: lines.join('\n') } };
}

async function handleDone(
  projectRoot: string,
  output: OutputMode,
  taskId?: string,
  allowCompileCheck?: boolean
): BuildResult {
  if (!taskId) {
    return fail('build done', ['Usage: build done --task <id>']);
  }
  const goal = await loadGoal(projectRoot);
  if (!goal.success) {
    return fail('build done', [goal.error.message]);
  }
  const task = goal.data.tasks.find((t) => t.id === taskId);
  if (!task) {
    return fail('build done', [`Task "${taskId}" not found in goal graph`]);
  }
  if (task.status !== 'in-progress') {
    return fail('build done', [
      `Task "${taskId}" is ${task.status}: claim it with "build next" before completing it`,
    ]);
  }

  const strike = async (reason: string): BuildResult => {
    const recorded = await recordTaskStrike(projectRoot, taskId, reason);
    const suffix = recorded.success
      ? ` (strike ${recorded.data.failures}/3${recorded.data.tripped ? ', BREAKER TRIPPED' : ''})`
      : '';
    return fail('build done', [`${reason}${suffix}`]);
  };

  const verification = await runVerification(projectRoot, taskId, goal.data, {
    allowCompileCheck: allowCompileCheck === true,
  });
  if (!verification.success) {
    return strike(`verification error: ${verification.error.message}`);
  }
  if (!verification.data.passed) {
    const failed = verification.data.checks
      .filter((c) => !c.passed)
      .map((c) => `${c.name}: ${c.message}`);
    return strike(`verification failed: ${failed.join('; ')}`);
  }

  const required = inferEvidenceRequired(task);
  const gate = await gateTaskCompletion(projectRoot, taskId, required);
  if (!gate.success) {
    return strike(`evidence gate error: ${gate.error.message}`);
  }
  if (!gate.data) {
    return strike(
      `missing current passing evidence (${required.join(', ')}): capture it first, e.g. ` +
        `"tdd capture --task ${taskId} --phase green --command \\"<test-command>\\""`
    );
  }

  const receipts = await rddStatus(projectRoot, taskId);
  if (!receipts.some((r) => r.valid)) {
    return strike(`no valid RDD receipt for task "${taskId}": run "rdd capture --task ${taskId}"`);
  }

  const plan = await findTaskVerifyPlan(projectRoot, taskId);
  const allowedFiles = (plan?.scope.in ?? []).filter(isPathScope);
  if (allowedFiles.length > 0) {
    const scope = await checkScopeCompliance({ cwd: projectRoot, allowedFiles: [...allowedFiles] });
    if (!scope.passed) {
      const details =
        scope.error ??
        scope.violations.map((v) => `${v.file}: ${v.reason}`).join('; ');
      return strike(`scope-guard failed: ${details}`);
    }
  }

  const completed = await completeTask(projectRoot, taskId, verification.data.evidenceIds);
  if (!completed.success) {
    return strike(`completion failed: ${completed.error.message}`);
  }
  if (output === 'json') {
    return {
      code: 0,
      data: {
        success: true,
        command: 'build done',
        taskId,
        evidenceIds: verification.data.evidenceIds,
      },
    };
  }
  return {
    code: 0,
    data: {
      success: true,
      command: 'build done',
      output: `Task ${taskId} done (${verification.data.evidenceIds.length} evidence record(s))`,
    },
  };
}

async function handleStatus(projectRoot: string, output: OutputMode): BuildResult {
  const goal = await loadGoal(projectRoot);
  if (!goal.success) {
    return fail('build status', [goal.error.message]);
  }
  if (output === 'json') {
    return {
      code: 0,
      data: { success: true, command: 'build status', tasks: goal.data.tasks },
    };
  }
  return {
    code: 0,
    data: {
      success: true,
      command: 'build status',
      output: formatGoalStatus(goal.data),
    },
  };
}

export async function buildCommand(options: BuildOptions): BuildResult {
  switch (options.subcommand) {
    case 'plan':
      return handlePlan(options.projectRoot, options.output, options.file);
    case 'next':
      return handleNext(options.projectRoot, options.output, options.dispatch);
    case 'done':
      return handleDone(options.projectRoot, options.output, options.taskId, options.allowCompileCheck);
    case 'status':
      return handleStatus(options.projectRoot, options.output);
    default:
      return fail('build', [
        `Unknown subcommand: ${options.subcommand as string}. Use plan|next|done|status.`,
      ]);
  }
}
