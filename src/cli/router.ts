import packageJson from '../../package.json';
import { z } from 'zod';
import type { DetectOptions } from '../commands/detect.command';
import type { DoctorOptions } from '../commands/doctor.command';
import type { InitOptions } from '../commands/init.command';
import type { InstallOptions, InstallPresetOptions } from '../commands/install.command';
import type { InstallLspOptions } from '../commands/install-lsp.command';
import type { DebtHarvestOptions } from '../commands/debt-harvest.command';
import type { GoalOptions } from '../commands/goal.command';
import type { CcepOptions } from '../commands/ccep.command';
import type { OpenspecOptions } from '../commands/openspec.command';
import type { ScorecardOptions } from '../commands/scorecard.command';
import type { HelpOptions } from '../commands/help.command';
import type { SeoAuditOptions, SeoLlmsOptions } from '../domain/seo/seo-types';
import type { UpdateOptions } from '../commands/update.command';
import type { MigrateOptions } from '../commands/migrate.command';
import type { IngestOptions } from '../commands/ingest.command';
import type { ProductOptions } from '../commands/product.command';
import type { OrchestrateOptions } from '../commands/orchestrate.command';
import type { ImpactOptions } from '../commands/impact.command';
import type { CodeIndexOptions } from '../commands/code-index.command';
import type { VerifyOptions } from '../commands/verify.command';
import type { RddOptions } from '../commands/rdd.command';
import type { AskOptions } from '../commands/ask.command';
import type { CorrectOptions } from '../commands/correct.command';
import type { SetupOptions } from '../commands/setup.command';
import type { StatusOptions } from '../commands/status.command';
import type { VersionOptions } from '../commands/version.command';
import type { OutputMode } from '../utils/logger';
import type { DispatchMode } from '../core/hooks/hook-runner';
import { RUNNER_TARGETS } from '../core/runner/runner-target';
import { renderCompletion, renderDocs, renderHelp } from './command-registry';
import { renderUsageGuide } from './usage-guide';

/**
 * Parsed CLI arguments
 */
export interface CliArgs {
  command: string;
  subcommand?: string;
  options: Record<string, unknown>;
  flags: {
    help: boolean;
    version: boolean;
    dryRun: boolean;
    force: boolean;
    output: OutputMode;
  };
  rest?: string[];
  validationErrors?: string[];
}

const OutputModeSchema = z.enum(['json', 'human']);
const SeoFormatSchema = z.enum(['cli', 'json', 'markdown']);
const SeoFailOnSchema = z.enum(['error', 'warning', 'never']);
const NonNegativeIntegerSchema = z.coerce.number().int().nonnegative();
const BOOLEAN_OPTIONS = new Set([
  'record-telemetry',
  'with-tool-details',
  'all',
  'compiled',
  'cheap',
  'dry-synthetic',
  'reinstall',
  'no-cli-update',
]);

/**
 * Parse command from args
 */
export function parseArgs(args: string[]): CliArgs {
  const commandAcceptsOutputPath = args[0] === 'seo';
  const flags = {
    help: false,
    version: false,
    dryRun: false,
    force: false,
    output: 'human' as OutputMode,
  };

  const options: Record<string, unknown> = {};
  const validationErrors: string[] = [];

  // First pass: collect flags
  const remaining: string[] = [];
  for (const arg of args) {
    if (arg === '--help' || arg === '-h') {
      flags.help = true;
    } else if (arg === '--version' || arg === '-v') {
      flags.version = true;
    } else if (arg === '--json') {
      flags.output = 'json';
    } else if (arg === '--dry-run') {
      flags.dryRun = true;
    } else if (arg === '--force') {
      flags.force = true;
    } else if (arg === '--output' || arg === '-o') {
      // Will be handled in next iteration
      remaining.push(arg);
    } else if (arg.startsWith('--output=') || arg.startsWith('-o=')) {
      const value = arg.split('=')[1];
      const parsed = OutputModeSchema.safeParse(value);
      if (parsed.success) {
        flags.output = parsed.data;
      } else if (commandAcceptsOutputPath) {
        remaining.push(arg);
      } else {
        validationErrors.push(`Invalid --output: ${value}. Expected json or human.`);
      }
    } else {
      remaining.push(arg);
    }
  }

  // Handle --output -o value
  for (let i = 0; i < remaining.length; i++) {
    if ((remaining[i] === '--output' || remaining[i] === '-o') && remaining[i + 1]) {
      const value = remaining[i + 1];
      const parsed = OutputModeSchema.safeParse(value);
      if (parsed.success) {
        flags.output = parsed.data;
        remaining.splice(i, 2);
        i--;
      } else if (!commandAcceptsOutputPath) {
        validationErrors.push(`Invalid --output: ${value}. Expected json or human.`);
        remaining.splice(i, 2);
        i--;
      } else {
        // SEO also owns --output as a report path; leave it for option parsing.
      }
    }
  }

  // Remaining first arg is command, second (non-flag) is optional subcommand
  const command = remaining[0] || 'help';
  const subcommand = remaining[1] && !remaining[1].startsWith('-') ? remaining[1] : undefined;

  // Parse remaining args for options
  const consumed = new Set<number>();
  for (let i = 1; i < remaining.length; i++) {
    const arg = remaining[i];
    if (arg.startsWith('--')) {
      const [key, value] = arg.slice(2).split('=');
      if (key === 'lang') {
        // Parse comma-separated values for --lang
        const langValue = value !== undefined ? value : remaining[++i];
        consumed.add(i);
        if (langValue && typeof langValue === 'string') {
          options[key] = langValue.split(',').map((s) => s.trim());
        }
      } else if (value !== undefined) {
        options[key] = value;
        consumed.add(i);
      } else if (BOOLEAN_OPTIONS.has(key)) {
        options[key] = true;
        consumed.add(i);
      } else if (remaining[i + 1] && !remaining[i + 1].startsWith('-')) {
        options[key] = remaining[++i];
        consumed.add(i - 1);
        consumed.add(i);
      } else {
        options[key] = true;
        consumed.add(i);
      }
    }
  }

  const rest: string[] = [];
  const startIdx = subcommand ? 2 : 1;
  for (let i = startIdx; i < remaining.length; i++) {
    if (!consumed.has(i) && !remaining[i].startsWith('-')) {
      rest.push(remaining[i]);
    }
  }

  return {
    command,
    subcommand,
    options,
    flags,
    rest,
    validationErrors: validationErrors.length > 0 ? validationErrors : undefined,
  };
}

/**
 * Get version text
 */
export function getVersion(): string {
  return `${packageJson.name} v${packageJson.version}`;
}

/**
 * Get help text
 */
export function getHelp(): string {
  return renderHelp();
}

function cliContractError(command: string, errors: string[]) {
  return {
    code: 1,
    data: {
      success: false,
      command,
      errors,
    },
  };
}

function unknownSubcommand(command: string, subcommand: string, valid: readonly string[]) {
  return cliContractError(command, [
    `Unknown subcommand for ${command}: ${subcommand}. Use: ${valid.join(', ')}`,
  ]);
}

function parseSeoOptions(options: Record<string, unknown>):
  | {
      readonly success: true;
      readonly format?: z.infer<typeof SeoFormatSchema>;
      readonly failOn?: z.infer<typeof SeoFailOnSchema>;
      readonly delay?: number;
    }
  | { readonly success: false; readonly errors: string[] } {
  const errors: string[] = [];
  const format = options.format === undefined
    ? undefined
    : SeoFormatSchema.safeParse(options.format);
  const failOn = options['fail-on'] === undefined
    ? undefined
    : SeoFailOnSchema.safeParse(options['fail-on']);
  const delay = options.delay === undefined
    ? undefined
    : NonNegativeIntegerSchema.safeParse(options.delay);

  if (format && !format.success) {
    errors.push('Invalid --format. Expected cli, json, or markdown.');
  }
  if (failOn && !failOn.success) {
    errors.push('Invalid --fail-on. Expected error, warning, or never.');
  }
  if (delay && !delay.success) {
    errors.push('Invalid --delay. Expected a non-negative integer.');
  }
  if (errors.length > 0) {
    return { success: false, errors };
  }
  return {
    success: true,
    format: format?.data,
    failOn: failOn?.data,
    delay: delay?.data,
  };
}

/**
 * Route command to handler
 */
export async function routeCommand(
  args: CliArgs,
  projectRoot: string
): Promise<{ code: number; data?: unknown }> {
  const { command, subcommand, options, flags } = args;

  if (args.validationErrors?.length) {
    return cliContractError(command, args.validationErrors);
  }

  switch (command) {
    case 'setup': {
      const { setupCommand } = await import('../commands/setup.command');
      return setupCommand({
        projectRoot,
        target: typeof options.target === 'string' ? options.target : 'opencode',
        locale: options.locale === 'es' ? 'es' : 'en',
        dryRun: flags.dryRun,
        force: flags.force,
        yes: options.yes === true || options.yes === 'true',
        output: flags.output,
      } as SetupOptions);
    }

    case 'version': {
      const { versionCommand } = await import('../commands/version.command');
      return versionCommand({ projectRoot, output: flags.output } as VersionOptions);
    }

    case 'status': {
      const { statusCommand } = await import('../commands/status.command');
      return statusCommand({ projectRoot, output: flags.output } as StatusOptions);
    }

    case 'init': {
      const { initCommand } = await import('../commands/init.command');
      return initCommand({
        projectRoot,
        dryRun: flags.dryRun,
        force: flags.force,
        check: options.check === true || options.check === 'true',
        global: options.global === true || options.global === 'true',
        output: flags.output,
        locale: (options.locale === 'es' ? 'es' : 'en') as 'en' | 'es',
      } as InitOptions);
    }

    case 'detect': {
      const { detectCommand } = await import('../commands/detect.command');
      return detectCommand({
        projectRoot,
        output: flags.output,
      } as DetectOptions);
    }

    case 'install': {
      const isGlobal = options.global === true || options.global === 'true';
      const VALID_TARGETS: readonly string[] = RUNNER_TARGETS;
      const VALID_INSTALL_SUBCOMMANDS = ['council', 'preset', 'lsp', ...VALID_TARGETS];

      if (subcommand && !VALID_INSTALL_SUBCOMMANDS.includes(subcommand)) {
        return unknownSubcommand('install', subcommand, VALID_INSTALL_SUBCOMMANDS);
      }
      if (typeof options.target === 'string' && !VALID_TARGETS.includes(options.target)) {
        return cliContractError('install', [
          `Invalid --target: ${options.target}. Expected one of: ${VALID_TARGETS.join(', ')}`,
        ]);
      }

      // If subcommand is a runner name (not a preset name), treat it as --target
      let resolvedSubcommand = subcommand;
      let target = options.target as string;
      if (!target && subcommand && VALID_TARGETS.includes(subcommand)) {
        target = subcommand;
        resolvedSubcommand = undefined;
      }
      target = target || 'opencode';

      if (resolvedSubcommand === 'lsp') {
        const { installLspCommand } = await import('../commands/install-lsp.command');
        return installLspCommand({
          projectRoot,
          target,
          lang: options.lang as string[] | undefined,
          dryRun: flags.dryRun,
          force: flags.force,
          global: isGlobal,
          output: flags.output,
        } as InstallLspOptions);
      }

      const { installCommand, installPresetCommand } = await import('../commands/install.command');
      if (resolvedSubcommand === 'preset') {
        return installPresetCommand({
          projectRoot,
          target,
          dryRun: flags.dryRun,
          force: flags.force,
          global: isGlobal,
          output: flags.output,
          locale: options.locale === 'es' ? 'es' : options.locale === 'en' ? 'en' : undefined,
        } as InstallPresetOptions);
      }

      return installCommand({
        projectRoot,
        target,
        dryRun: flags.dryRun,
        force: flags.force,
        global: isGlobal,
        output: flags.output,
      } as InstallOptions);
    }

    case 'doctor': {
      const { doctorCommand } = await import('../commands/doctor.command');
      return doctorCommand({
        projectRoot,
        output: flags.output,
        staticMode: options.static === true || options.static === 'true',
      } as DoctorOptions);
    }

    case 'update': {
      if (typeof options.target === 'string' && !(RUNNER_TARGETS as readonly string[]).includes(options.target)) {
        return cliContractError('update', [
          `Invalid --target: ${options.target}. Expected one of: ${RUNNER_TARGETS.join(', ')}`,
        ]);
      }
      const { updateCommand } = await import('../commands/update.command');
      return updateCommand({
        projectRoot,
        dryRun: flags.dryRun,
        force: flags.force,
        check: options.check === true || options.check === 'true',
        global: options.global === true || options.global === 'true',
        target: typeof options.target === 'string' ? options.target : undefined,
        reinstall: options.reinstall === true || options.reinstall === 'true',
        noCliUpdate: options['no-cli-update'] === true || options['no-cli-update'] === 'true',
        output: flags.output,
      } as UpdateOptions);
    }

    case 'migrate': {
      const { migrateCommand } = await import('../commands/migrate.command');
      return migrateCommand({
        projectRoot,
        dryRun: flags.dryRun,
        global: options.global === true || options.global === 'true',
        output: flags.output,
        file: options.file as string | undefined,
      } as MigrateOptions);
    }

    case 'help':
      return {
        code: 0,
        data: {
          success: true,
          command: 'help',
          help: renderHelp(subcommand, args.rest?.[0]),
        },
      };

    case 'docs':
    case 'man':
      return { code: 0, data: { success: true, command, output: renderDocs(subcommand) } };

    case 'usage':
      return { code: 0, data: { success: true, command: 'usage', output: renderUsageGuide() } };

    case 'completion': {
      const output = renderCompletion(subcommand ?? '');
      return output
        ? { code: 0, data: { success: true, command: 'completion', output } }
        : cliContractError('completion', ['Expected shell: bash, zsh, fish, or powershell.']);
    }

    case 'ask': {
      const { askCommand } = await import('../commands/ask.command');
      const problem =
        subcommand && !subcommand.startsWith('-')
          ? [subcommand, ...(args.rest ?? [])].join(' ').trim()
          : (args.rest ?? []).join(' ').trim() || String(options.problem ?? '');
      return askCommand({
        problem,
        output: flags.output,
      } as AskOptions);
    }

    case 'correct': {
      const { correctCommand } = await import('../commands/correct.command');
      const signal =
        subcommand && !subcommand.startsWith('-')
          ? [subcommand, ...(args.rest ?? [])].join(' ').trim()
          : (args.rest ?? []).join(' ').trim() || String(options.signal ?? options.problem ?? '');
      return correctCommand({
        signal,
        output: flags.output,
      } as CorrectOptions);
    }

    case 'cc-help': {
      const { helpCommand } = await import('../commands/help.command');
      return helpCommand({
        projectRoot,
        target: options.target as string | undefined,
        output: flags.output,
        command: 'cc-help',
      } as HelpOptions);
    }

    case 'debt-harvest':
    case 'harvest': {
      const { debtHarvestCommand } = await import('../commands/debt-harvest.command');
      return debtHarvestCommand({
        projectRoot,
        dir: options.dir as string | undefined,
        output: flags.output,
      } as DebtHarvestOptions);
    }

    case 'goal':
    case 'cc-goal': {
      const { goalCommand, trackerCommand } = await import('../commands/goal.command');
      if (options.tracker === true || options.tracker === 'true') {
        return trackerCommand({
          projectRoot,
          output: flags.output,
          watch: options.watch === true || options.watch === 'true',
          intervalMs: options['interval-ms'] as string | undefined,
          rounds: options.rounds as string | undefined,
        });
      }
      return goalCommand({
        objective: subcommand || (options.objective as string) || args.rest?.join(' ') || '',
        projectRoot,
        output: flags.output,
        product: options.product === true || options.product === 'true',
        dryRun: flags.dryRun,
      } as GoalOptions);
    }

    case 'ingest': {
      const { ingestCommand } = await import('../commands/ingest.command');
      return ingestCommand({
        projectRoot,
        output: flags.output,
      } as IngestOptions);
    }

    case 'product':
    case 'cc-product': {
      const validSubs = ['graph', 'query', 'path', 'timeline', 'memory', 'decisions', 'insights', 'export'];
      if (subcommand && !validSubs.includes(subcommand)) {
        return unknownSubcommand(command, subcommand, validSubs);
      }
      const productSub = subcommand && validSubs.includes(subcommand) ? subcommand : 'graph';
      const queryText = productSub === 'query' ? args.rest?.join(' ') : undefined;
      const pathFrom = productSub === 'path' ? args.rest?.[0] : undefined;
      const pathTo = productSub === 'path' ? args.rest?.[1] : undefined;
      const { productCommand } = await import('../commands/product.command');
      return productCommand({
        subcommand: productSub,
        projectRoot,
        output: flags.output,
        query: queryText,
        from: pathFrom,
        to: pathTo,
        since: options.since as string | undefined,
        format: options.format as string | undefined,
      } as ProductOptions);
    }

    case 'orchestrate':
    case 'cc-orchestrate': {
      // runWorkflowPipeline() in src/core/pipeline/workflow-loop.ts is an
      // experimental library-only 8-phase loop — not a shipped CLI runtime.
      const validSubs = ['status', 'next', 'run', 'cycle'];
      if (subcommand && !validSubs.includes(subcommand)) {
        return unknownSubcommand(command, subcommand, validSubs);
      }
      const orchSub = subcommand && validSubs.includes(subcommand) ? subcommand : 'status';
      const { orchestrateCommand } = await import('../commands/orchestrate.command');
      return orchestrateCommand({
        subcommand: orchSub,
        projectRoot,
        output: flags.output,
        taskId: (options.task as string) ?? args.rest?.[0],
        complete: options.complete === true || options.complete === 'true',
        failed: options.failed === true || options.failed === 'true',
        reason: options.reason as string | undefined,
        allowCompileCheck:
          options['allow-compile-check'] === true || options['allow-compile-check'] === 'true',
        dispatch: options.dispatch as string | undefined,
      } as OrchestrateOptions);
    }

    case 'impact':
    case 'cc-impact': {
      const filesOpt = options.files as string | undefined;
      const files = filesOpt ? filesOpt.split(',').map((s) => s.trim()) : args.rest;
      const { impactCommand } = await import('../commands/impact.command');
      return impactCommand({
        projectRoot,
        output: flags.output,
        files: files?.length ? files : undefined,
        node: options.node as string | undefined,
        capability: options.capability as string | undefined,
        diff: options.diff === true || options.diff === 'true',
        base: options.base as string | undefined,
      } as ImpactOptions);
    }

    case 'debug': {
      const validSubs = ['handoff'];
      if (subcommand && !validSubs.includes(subcommand)) {
        return unknownSubcommand(command, subcommand, validSubs);
      }
      const { debugCommand } = await import('../commands/debug.command');
      return debugCommand({
        subcommand: subcommand ?? '',
        projectRoot,
        output: flags.output,
        taskId: (options.task as string | undefined) ?? args.rest?.[0],
      });
    }

    case 'sentry': {
      const validSubs = ['issue'];
      if (subcommand && !validSubs.includes(subcommand)) {
        return unknownSubcommand(command, subcommand, validSubs);
      }
      const { sentryCommand } = await import('../commands/sentry.command');
      return sentryCommand({
        subcommand: subcommand ?? '',
        projectRoot,
        output: flags.output,
        input: options.input as string | undefined,
        signature: options.signature as string | undefined,
        secret: options.secret as string | undefined,
        skipVerify: options['skip-verify'] === true || options['skip-verify'] === 'true',
      });
    }

    case 'code-index': {
      const validSubs = ['build', 'find', 'file', 'stats'];
      if (subcommand && !validSubs.includes(subcommand)) {
        return unknownSubcommand(command, subcommand, validSubs);
      }
      const { codeIndexCommand } = await import('../commands/code-index.command');
      return codeIndexCommand({
        subcommand: subcommand ?? '',
        projectRoot,
        output: flags.output,
        target: args.rest?.[0],
      } as CodeIndexOptions);
    }

    case 'verify':
    case 'cc-verify': {
      const { verifyCommand } = await import('../commands/verify.command');
      return verifyCommand({
        projectRoot,
        output: flags.output,
        taskId: (options.task as string) ?? args.rest?.[0] ?? '',
        allowCompileCheck:
          options['allow-compile-check'] === true || options['allow-compile-check'] === 'true',
      } as VerifyOptions);
    }

    case 'build': {
      const validSubs = ['plan', 'next', 'done', 'status'] as const;
      if (!subcommand || !validSubs.includes(subcommand as (typeof validSubs)[number])) {
        return unknownSubcommand('build', subcommand ?? '', [...validSubs]);
      }
      const { buildCommand } = await import('../commands/build.command');
      return buildCommand({
        subcommand: subcommand as 'plan' | 'next' | 'done' | 'status',
        projectRoot,
        output: flags.output,
        file: options.file as string | undefined,
        taskId: (options.task as string | undefined) ?? args.rest?.[0],
        allowCompileCheck:
          options['allow-compile-check'] === true || options['allow-compile-check'] === 'true',
        dispatch: options.dispatch as string | undefined,
      });
    }

    case 'tdd': {
      const { tddCommand } = await import('../commands/tdd.command');
      return tddCommand({
        subcommand: subcommand ?? '',
        projectRoot,
        output: flags.output,
        taskId: (options.task as string | undefined) ?? args.rest?.[0],
        phase: options.phase as string | undefined,
        command: options.command as string | undefined,
        allowCompileCheck:
          options['allow-compile-check'] === true || options['allow-compile-check'] === 'true',
        target: options.target as string | undefined,
        timeoutMs: options['timeout-ms'] as string | undefined,
        maxMutants: options['max-mutants'] as string | undefined,
        matrix: options.matrix as string | undefined,
        outFile: options.out as string | undefined,
      });
    }

    case 'harness': {
      const validSubs = ['seal', 'verify-seal', 'check-code', 'check-tests', 'index', 'collisions'] as const;
      if (!subcommand || !validSubs.includes(subcommand as (typeof validSubs)[number])) {
        return unknownSubcommand('harness', subcommand ?? '', [...validSubs]);
      }
      const { harnessCommand } = await import('../commands/harness.command');
      const list = (value: unknown): string[] | undefined =>
        typeof value === 'string' ? value.split(',').map((item) => item.trim()).filter(Boolean) : undefined;
      return harnessCommand({
        subcommand,
        projectRoot,
        output: flags.output,
        paths: list(options.paths),
        lockDir: options['lock-dir'] as string | undefined,
        domain: list(options.domain),
        outFile: options.out as string | undefined,
        mapFile: options.map as string | undefined,
        force: flags.force === true,
        expectedHash: options['expected-hash'] as string | undefined,
      });
    }

    case 'rdd': {
      const validSubs = ['capture', 'verify', 'status', 'git-check', 'install-hooks'] as const;
      if (!subcommand || !validSubs.includes(subcommand as (typeof validSubs)[number])) {
        return unknownSubcommand('rdd', subcommand ?? '', [...validSubs]);
      }
      const { rddCommand } = await import('../commands/rdd.command');
      const paths = typeof options.paths === 'string'
        ? options.paths.split(',').map((path) => path.trim()).filter(Boolean)
        : undefined;
      return rddCommand({
        subcommand: subcommand as RddOptions['subcommand'],
        projectRoot,
        taskId: (options.task as string | undefined) ?? args.rest?.[0],
        receiptId: options.receipt as string | undefined,
        phase: options.phase as RddOptions['phase'],
        paths,
        outcome: options.outcome as RddOptions['outcome'],
        command: options.command as string | undefined,
      });
    }

    case 'ccep': {
      const validSubs = ['parse', 'profile', 'resolve', 'compile', 'bundle', 'validate', 'evaluate', 'consensus', 'taskcard', 'ballot', 'context', 'structure'];
      if (subcommand && !validSubs.includes(subcommand)) {
        return unknownSubcommand('ccep', subcommand, validSubs);
      }
      const ccepSub = subcommand && validSubs.includes(subcommand) ? subcommand : 'parse';
      const workflowCommand = (options.command as string) || undefined;
      const requestParts = args.rest ?? [];
      const userRequest =
        ccepSub === 'profile' && !workflowCommand
          ? requestParts[0]
          : ['compile', 'resolve', 'parse', 'evaluate'].includes(ccepSub)
            ? requestParts.join(' ').trim()
            : requestParts.join(' ').trim();

      const validateRest =
        (ccepSub === 'validate' || ccepSub === 'evaluate' || ccepSub === 'consensus' || ccepSub === 'taskcard') && !options.input
          ? requestParts
          : undefined;

      const { ccepCommand } = await import('../commands/ccep.command');
      return ccepCommand({
        subcommand: ccepSub,
        projectRoot,
        output: flags.output,
        command: workflowCommand,
        userRequest: userRequest || undefined,
        phase: options.phase as string | undefined,
        role: options.role as string | undefined,
        input: options.input as string | undefined,
        contextPath: (options.context as string) || (options.contextPath as string),
        promptVersion: (options['prompt-version'] as string) || (options.promptVersion as string),
        view: options.view as string | undefined,
        recordTelemetry:
          options['record-telemetry'] === true || options['record-telemetry'] === 'true',
        executionId: options['execution-id'] as string | undefined,
        taskId: options['task-id'] as string | undefined,
        contextStrategy: options['context-strategy'] as string | undefined,
        files: options.files as string | undefined,
        config: options.config as string | undefined,
        rest: validateRest,
        panel: options.panel === true || options.panel === 'true',
        panelType: options.type as string | undefined,
        panelScope: options.scope as string | undefined,
        panelRisk: options.risk as string | undefined,
        preset: options.preset as string | undefined,
      } as CcepOptions);
    }

    case 'openspec':
    case 'cc-openspec': {
      const validSubs = [
        'validate',
        'scan',
        'plan',
        'analyze',
        'status',
        'next',
        'start',
        'done',
        'block',
        'unblock',
        'archive',
        'sync',
        'verify',
      ];
      let openspecSub = 'validate';
      let itemId: string | undefined = (options.item as string) || undefined;

      if (subcommand && validSubs.includes(subcommand)) {
        openspecSub = subcommand;
        itemId = itemId ?? args.rest?.[0];
      } else if (subcommand && /^BC-\d+$/i.test(subcommand)) {
        openspecSub = 'plan';
        itemId = subcommand;
      } else if (subcommand) {
        return unknownSubcommand(command, subcommand, validSubs);
      }

      const { openspecCommand } = await import('../commands/openspec.command');
      return openspecCommand({
        subcommand: openspecSub,
        itemId,
        reason: typeof options.reason === 'string' ? options.reason : undefined,
        allowUnchecked:
          options['allow-unchecked'] === true || options['allow-unchecked'] === 'true',
        projectRoot,
        output: flags.output,
      } as OpenspecOptions);
    }

    case 'odd': {
      const validSubs = ['create', 'read', 'reconcile', 'handoff'];
      if (!subcommand || !validSubs.includes(subcommand)) {
        return unknownSubcommand(command, subcommand ?? '', validSubs);
      }
      const { oddCommand } = await import('../commands/odd.command');
      return oddCommand({
        subcommand,
        projectRoot,
        input: options.input,
        id: (options.id as string | undefined) ?? args.rest?.[0],
      });
    }

    case 'code-secure': {
      const validSubs = ['scan'] as const;
      if (subcommand !== 'scan') {
        return unknownSubcommand('code-secure', subcommand ?? '', [...validSubs]);
      }
      const { codeSecureCommand } = await import('../commands/code-secure.command');
      return codeSecureCommand({
        projectRoot,
        output: flags.output,
        paths: args.rest,
      });
    }

    case 'hook': {
      const validHookEvents = [
        'pre-tool',
        'post-tool',
        'session-start',
        'session-end',
        'subagent-stop',
        'stop',
      ] as const;
      if (subcommand && !validHookEvents.includes(subcommand as (typeof validHookEvents)[number])) {
        return unknownSubcommand(command, subcommand, [...validHookEvents]);
      }
      const event = validHookEvents.includes(subcommand as (typeof validHookEvents)[number])
        ? (subcommand as (typeof validHookEvents)[number])
        : 'pre-tool';
      const { hookCommand, parseHookFormat, readStdinText } = await import('../commands/hook.command');
      const format = parseHookFormat(options.format);
      const stdinText = await readStdinText();
      const scopeOpt = options.scope;
      const scopeFiles = typeof scopeOpt === 'string' && scopeOpt.trim() !== ''
        ? (await import('../core/evaluation/scorecard-signals')).parseScopeFiles(scopeOpt)
        : undefined;
      const dispatchRaw = options.dispatch;
      let dispatchMode: DispatchMode | undefined;
      if (typeof dispatchRaw === 'string' && dispatchRaw.trim() !== '') {
        const { isDispatchMode, DISPATCH_MODES } = await import('../core/hooks/hook-runner');
        if (!isDispatchMode(dispatchRaw)) {
          return {
            code: 1,
            data: {
              success: false,
              command: 'hook',
              errors: [`Unknown dispatch mode: ${dispatchRaw}. Use: ${DISPATCH_MODES.join(', ')}`],
            },
          };
        }
        dispatchMode = dispatchRaw;
      }
      return hookCommand({
        event,
        projectRoot,
        output: flags.output,
        format,
        command: typeof options.command === 'string' ? options.command : undefined,
        filePath: typeof options.file === 'string' ? options.file : undefined,
        stdinText,
        scopeFiles,
        dispatchMode,
        leaf: options.leaf === true || options.leaf === 'true' || undefined,
      });
    }

    case 'telemetry': {
      const validSubs = ['otel-env', 'show', 'purge'] as const;
      if (!subcommand || !validSubs.includes(subcommand as (typeof validSubs)[number])) {
        return unknownSubcommand(command, subcommand ?? '', [...validSubs]);
      }
      const { telemetryCommand } = await import('../commands/telemetry.command');
      const portRaw = options.port;
      const port =
        typeof portRaw === 'string' || typeof portRaw === 'number'
          ? Number(portRaw)
          : undefined;
      return telemetryCommand({
        projectRoot,
        output: flags.output,
        subcommand: subcommand as (typeof validSubs)[number],
        port: Number.isFinite(port) ? port : undefined,
        withToolDetails:
          options['with-tool-details'] === true || options['with-tool-details'] === 'true',
        purgeScope: options.all === true || options.all === 'true' ? 'all' : 'project',
        runId: typeof options.run === 'string' ? options.run : undefined,
      });
    }

    case 'scorecard':
    case 'cc-scorecard': {
      const validSubs = [
        'create',
        'show',
        'record',
        'list',
        'aggregate',
        'models',
        'prompt-diff',
        'prompt-metrics',
        'regression',
        'matrix',
        'compare-models',
        'catalog',
        'fingerprint',
        'experiment',
        'ablation',
        'suite-run',
        'bench',
      ];
      if (subcommand && !validSubs.includes(subcommand)) {
        return unknownSubcommand(command, subcommand, validSubs);
      }
      let scorecardSub = subcommand && validSubs.includes(subcommand) ? subcommand : 'aggregate';
      if (!subcommand || !validSubs.includes(subcommand)) {
        scorecardSub = 'aggregate';
      }

      const modelsFilter =
        typeof options.models === 'string'
          ? options.models.split(',').map((s) => s.trim())
          : undefined;

      const { scorecardCommand } = await import('../commands/scorecard.command');
      return scorecardCommand({
        subcommand: scorecardSub,
        projectRoot,
        output: flags.output,
        id:
          scorecardSub === 'show' || scorecardSub === 'ablation'
            ? args.rest?.[0] ?? (options.id as string)
            : (options.id as string),
        taskId: (options.task as string) ?? options.item as string,
        agent: options.agent as string,
        model: options.model as string,
        fromDiff: options['from-diff'] === true || options.fromDiff === true,
        compiled:
          options.compiled === true ||
          options.compiled === 'true' ||
          options['compiled'] === true,
        cheap: options.cheap === true || options.cheap === 'true',
        drySynthetic:
          options['dry-synthetic'] === true || options['dry-synthetic'] === 'true',
        benchAction:
          scorecardSub === 'bench'
            ? (args.rest?.[0] as string | undefined)
            : undefined,
        cellsPath:
          typeof options.cells === 'string'
            ? options.cells
            : typeof options['cells'] === 'string'
              ? options['cells']
              : undefined,
        repetitions: options.n
          ? parseInt(String(options.n), 10)
          : options.repetitions
            ? parseInt(String(options.repetitions), 10)
            : undefined,
        seed: options.seed ? parseInt(String(options.seed), 10) : undefined,
        fromVersion:
          scorecardSub === 'prompt-diff'
            ? args.rest?.[0] ?? (options.from as string)
            : (options.from as string),
        toVersion:
          scorecardSub === 'prompt-diff'
            ? args.rest?.[1] ?? (options.to as string)
            : (options.to as string),
        profile: options.profile as string,
        costUsd: options.cost ? parseFloat(String(options.cost)) : undefined,
        tokens: options.tokens ? parseInt(String(options.tokens), 10) : undefined,
        durationMs: options.duration ? parseInt(String(options.duration), 10) : undefined,
        deliveryRoute: options.route as ScorecardOptions['deliveryRoute'],
        contextBytes: options['context-bytes'] ? parseInt(String(options['context-bytes']), 10) : undefined,
        handoffs: options.handoffs ? parseInt(String(options.handoffs), 10) : undefined,
        checks:
          typeof options.checks === 'string'
            ? options.checks.split(',').map((check) => check.trim()).filter(Boolean)
            : undefined,
        verdict: options.verdict as string,
        weightedScore: options.score ? parseFloat(String(options.score)) : undefined,
        source: options.source as string,
        since: options.since as string,
        modelsFilter,
        experimentId:
          (options.experiment as string) ??
          (scorecardSub === 'experiment' && args.rest?.[1] ? args.rest[1] : undefined) ??
          (scorecardSub === 'ablation' ? (args.rest?.[0] as string | undefined) : undefined),
        variantId: options.variant as string,
        suiteTaskId: (options['suite-task'] as string) ?? (options.suiteTask as string),
        suiteId: options.suite as string,
        suitePath: (options['suite-path'] as string) ?? (options.suitePath as string),
        components: options.components as string,
        experimentAction: scorecardSub === 'experiment' ? args.rest?.[0] : undefined,
      } as ScorecardOptions);
    }

    case 'seo': {
      const seoOptions = parseSeoOptions(options);
      if (!seoOptions.success) {
        return cliContractError('seo', seoOptions.errors);
      }
      if (subcommand === 'audit') {
        const { seoAuditCommand } = await import('../commands/seo-audit.command');
        return seoAuditCommand({
          url: options.url as string | undefined,
          sitemap: options.sitemap as string | undefined,
          format: seoOptions.format ?? (flags.output === 'json' ? 'json' : 'cli'),
          failOn: seoOptions.failOn ?? 'error',
          delay: seoOptions.delay ?? 500,
          output: options.output as string | undefined,
          followRedirects: options['follow-redirects'] === true,
          projectRoot,
          force: flags.force,
        } as SeoAuditOptions);
      }
      if (subcommand === 'llms') {
        const { seoLlmsCommand } = await import('../commands/seo-llms.command');
        return seoLlmsCommand({
          url: options.url as string | undefined,
          sitemap: options.sitemap as string | undefined,
          output: options.output as string | undefined,
          delay: seoOptions.delay ?? 500,
          projectRoot,
          force: flags.force,
        } as SeoLlmsOptions);
      }
      return {
        code: 1,
        data: {
          success: false,
          command: 'seo',
          errors: ['Usage: seo audit|llms. Run `codeconductor seo audit --help` for details.'],
        },
      };
    }

    default:
      return {
        code: 1,
        data: {
          success: false,
          command: 'unknown',
          errors: [`Unknown command: ${command}`],
        },
      };
  }
}
