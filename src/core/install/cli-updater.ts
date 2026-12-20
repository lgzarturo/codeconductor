import { spawnSync } from 'node:child_process';
import { access, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { getLatestCliVersion } from './registry-client';

export type ExecutionContext = 'dev' | 'bun' | 'npx' | 'global' | 'local';
export type ProjectPackageManager = 'bun' | 'pnpm' | 'yarn' | 'npm';
export type DependencySection = 'dependencies' | 'devDependencies';

export interface CommandExecutionResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
  readonly error?: string;
}

export type CommandExecutor = (
  command: string,
  args: readonly string[],
  options: {
    readonly cwd: string;
    readonly env: NodeJS.ProcessEnv;
  }
) => CommandExecutionResult;

export interface CliUpdaterDeps {
  readonly getLatestVersion?: (packageName: string) => Promise<string | null>;
  readonly execCommand?: CommandExecutor;
  readonly executionContext?: ExecutionContext;
  readonly env?: NodeJS.ProcessEnv;
  readonly fileExists?: (path: string) => Promise<boolean>;
}

export interface CliUpgradeOptions {
  readonly packageName: string;
  readonly currentVersion: string;
  readonly global: boolean;
  readonly projectRoot: string;
  readonly dryRun: boolean;
  readonly force: boolean;
  readonly reinstall: boolean;
  readonly target?: string;
  readonly noCliUpdate: boolean;
}

export interface PlannedCommand {
  readonly command: string;
  readonly args: readonly string[];
}

export type CliUpgradeResult =
  | {
      readonly status: 'skipped';
      readonly reason: 'disabled' | 'reexec-guard' | 'local-dev' | 'registry-unavailable' | 'invalid-version';
    }
  | {
      readonly status: 'up-to-date';
      readonly currentVersion: string;
      readonly latestVersion: string;
    }
  | {
      readonly status: 'dry-run';
      readonly currentVersion: string;
      readonly latestVersion: string;
      readonly method: string;
      readonly plannedCommands: readonly PlannedCommand[];
    }
  | {
      readonly status: 'reexecuted';
      readonly from: string;
      readonly to: string;
      readonly method: string;
      readonly childCode: number;
      readonly childData: unknown;
    }
  | {
      readonly status: 'failed';
      readonly from: string;
      readonly to: string;
      readonly warning: string;
    };

const SEMVER_REGEX = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;
const NUMERIC_ID = /^\d+$/;

export const MIN_INCREMENTAL_UPDATE_VERSION = '1.3.0';
export const MAX_INCREMENTAL_MINOR_GAP = 3;

export type ReinstallVersionReason = 'unknown-installed-version' | 'version-too-old';

export interface VersionAssessment {
  readonly requiresReinstall: boolean;
  readonly reason?: ReinstallVersionReason;
  readonly installedVersion: string | null;
  readonly targetVersion: string;
}

export function isValidSemver(version: string): boolean {
  return SEMVER_REGEX.test(version);
}

/**
 * Assess whether an installed version can safely receive an incremental update
 * or requires a backed-up full reinstall.
 */
export function assessInstalledVersion(
  installedVersion: string | null | undefined,
  targetVersion: string,
  options?: { readonly minSupportedVersion?: string; readonly maxMinorGap?: number }
): VersionAssessment {
  if (!installedVersion || !isValidSemver(installedVersion)) {
    return {
      requiresReinstall: true,
      reason: 'unknown-installed-version',
      installedVersion: installedVersion ?? null,
      targetVersion,
    };
  }

  const installed = parseSemver(installedVersion);
  const target = parseSemver(targetVersion);
  if (!installed || !target) {
    return {
      requiresReinstall: false,
      installedVersion,
      targetVersion,
    };
  }

  const minSupported = options?.minSupportedVersion ?? MIN_INCREMENTAL_UPDATE_VERSION;
  const maxMinorGap = options?.maxMinorGap ?? MAX_INCREMENTAL_MINOR_GAP;

  const isMajorBehind = installed.major < target.major;
  const isBelowMinSupported = isValidSemver(minSupported) && compareSemver(installedVersion, minSupported) < 0;
  const isMinorGapTooLarge = installed.major === target.major && target.minor - installed.minor > maxMinorGap;

  if (isMajorBehind || isBelowMinSupported || isMinorGapTooLarge) {
    return {
      requiresReinstall: true,
      reason: 'version-too-old',
      installedVersion,
      targetVersion,
    };
  }

  return {
    requiresReinstall: false,
    installedVersion,
    targetVersion,
  };
}

interface ParsedSemver {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly prerelease: readonly string[];
}

function parseSemver(version: string): ParsedSemver | null {
  const match = version.match(SEMVER_REGEX);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

/**
 * Compare two strict semver strings (ignoring build metadata).
 * Returns -1 when a < b, 0 when a === b, and 1 when a > b.
 */
export function compareSemver(a: string, b: string): number {
  const parsedA = parseSemver(a);
  const parsedB = parseSemver(b);
  if (!parsedA || !parsedB) {
    throw new Error(`Invalid semver comparison: "${a}" vs "${b}"`);
  }

  if (parsedA.major !== parsedB.major) return parsedA.major < parsedB.major ? -1 : 1;
  if (parsedA.minor !== parsedB.minor) return parsedA.minor < parsedB.minor ? -1 : 1;
  if (parsedA.patch !== parsedB.patch) return parsedA.patch < parsedB.patch ? -1 : 1;

  const preA = parsedA.prerelease;
  const preB = parsedB.prerelease;
  if (preA.length === 0 && preB.length === 0) return 0;
  if (preA.length === 0) return 1;
  if (preB.length === 0) return -1;

  const maxLen = Math.max(preA.length, preB.length);
  for (let i = 0; i < maxLen; i++) {
    const idA = preA[i];
    const idB = preB[i];
    if (idA === undefined) return -1;
    if (idB === undefined) return 1;
    if (idA === idB) continue;

    const aNum = NUMERIC_ID.test(idA);
    const bNum = NUMERIC_ID.test(idB);
    if (aNum && bNum) {
      return Number(idA) < Number(idB) ? -1 : 1;
    }
    if (aNum !== bNum) {
      return aNum ? -1 : 1;
    }
    return idA < idB ? -1 : 1;
  }

  return 0;
}

export function detectExecutionContext(argv1 = process.argv[1] ?? ''): ExecutionContext {
  const normalized = argv1.replace(/\\/g, '/');
  if (normalized.endsWith('.ts')) {
    return 'dev';
  }
  if (normalized.includes('/.bun/') || Boolean(process.versions.bun)) {
    return 'bun';
  }
  if (normalized.includes('_npx') || Boolean(process.env.npm_execpath)) {
    return 'npx';
  }
  const normalizedCwd = process.cwd().replace(/\\/g, '/');
  if (normalized.includes('/node_modules/') && normalized.startsWith(normalizedCwd)) {
    return 'local';
  }
  return 'global';
}

async function defaultFileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

export async function detectProjectPackageManager(
  projectRoot: string,
  fileExists: (path: string) => Promise<boolean> = defaultFileExists
): Promise<ProjectPackageManager> {
  if (
    (await fileExists(join(projectRoot, 'bun.lock')))
    || (await fileExists(join(projectRoot, 'bun.lockb')))
  ) {
    return 'bun';
  }
  if (await fileExists(join(projectRoot, 'pnpm-lock.yaml'))) {
    return 'pnpm';
  }
  if (await fileExists(join(projectRoot, 'yarn.lock'))) {
    return 'yarn';
  }
  return 'npm';
}

export async function findProjectDependencySection(
  projectRoot: string,
  packageName: string
): Promise<DependencySection | null> {
  try {
    const raw = await readFile(join(projectRoot, 'package.json'), 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const deps = parsed.dependencies;
    if (deps && typeof deps === 'object' && !Array.isArray(deps) && packageName in deps) {
      return 'dependencies';
    }
    const devDeps = parsed.devDependencies;
    if (devDeps && typeof devDeps === 'object' && !Array.isArray(devDeps) && packageName in devDeps) {
      return 'devDependencies';
    }
    return null;
  } catch {
    return null;
  }
}

export function buildForwardedUpdateArgs(options: {
  readonly global: boolean;
  readonly force: boolean;
  readonly reinstall: boolean;
  readonly target?: string;
}): string[] {
  const args = ['update', '--no-cli-update', '--output', 'json'];
  if (options.global) args.push('--global');
  if (options.force) args.push('--force');
  if (options.reinstall) args.push('--reinstall');
  if (options.target) args.push('--target', options.target);
  return args;
}

function defaultExecCommand(
  command: string,
  args: readonly string[],
  options: { readonly cwd: string; readonly env: NodeJS.ProcessEnv }
): CommandExecutionResult {
  const result = spawnSync(command, [...args], {
    cwd: options.cwd,
    env: options.env,
    encoding: 'utf-8',
    timeout: 120_000,
    shell: false,
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    error: result.error ? result.error.message : undefined,
  };
}

interface UpgradePlan {
  readonly method: string;
  readonly primary: readonly PlannedCommand[];
  readonly fallback: readonly PlannedCommand[];
}

function buildDependencyUpgradeCommand(
  pm: ProjectPackageManager,
  spec: string,
  section: DependencySection
): PlannedCommand {
  if (pm === 'bun') {
    return { command: 'bun', args: section === 'devDependencies' ? ['add', '-D', spec] : ['add', spec] };
  }
  if (pm === 'pnpm') {
    return { command: 'pnpm', args: section === 'devDependencies' ? ['add', '-D', spec] : ['add', spec] };
  }
  if (pm === 'yarn') {
    return { command: 'yarn', args: section === 'devDependencies' ? ['add', '-D', spec] : ['add', spec] };
  }
  return {
    command: 'npm',
    args: section === 'devDependencies' ? ['install', '--save-dev', spec] : ['install', '--save', spec],
  };
}

async function buildUpgradePlan(
  options: CliUpgradeOptions,
  latest: string,
  executionContext: ExecutionContext,
  fileExists: (path: string) => Promise<boolean>
): Promise<UpgradePlan> {
  const spec = `${options.packageName}@${latest}`;
  const forwardedArgs = buildForwardedUpdateArgs({
    global: options.global,
    force: options.force,
    reinstall: options.reinstall,
    target: options.target,
  });

  if (options.global) {
    if (executionContext === 'bun') {
      return {
        method: 'bun-global',
        primary: [
          { command: 'bun', args: ['add', '-g', spec] },
          { command: 'cc-codeconductor', args: forwardedArgs },
        ],
        fallback: [
          { command: 'bunx', args: [spec, ...forwardedArgs] },
        ],
      };
    }
    return {
      method: 'npm-global',
      primary: [
        { command: 'npm', args: ['install', '-g', spec] },
        { command: 'cc-codeconductor', args: forwardedArgs },
      ],
      fallback: [
        { command: 'npx', args: ['--yes', spec, ...forwardedArgs] },
      ],
    };
  }

  const depSection = await findProjectDependencySection(options.projectRoot, options.packageName);
  if (depSection) {
    const pm = await detectProjectPackageManager(options.projectRoot, fileExists);
    const localBin = resolve(options.projectRoot, 'node_modules', '.bin', 'cc-codeconductor');
    const reexecCmd: PlannedCommand = (await fileExists(localBin))
      ? { command: localBin, args: forwardedArgs }
      : { command: 'npx', args: ['--no-install', 'cc-codeconductor', ...forwardedArgs] };
    const fallbackCmd: PlannedCommand = pm === 'bun'
      ? { command: 'bunx', args: [spec, ...forwardedArgs] }
      : { command: 'npx', args: ['--yes', spec, ...forwardedArgs] };
    return {
      method: `${pm}-project`,
      primary: [
        buildDependencyUpgradeCommand(pm, spec, depSection),
        reexecCmd,
      ],
      fallback: [fallbackCmd],
    };
  }

  if (executionContext === 'bun') {
    return {
      method: 'bunx',
      primary: [{ command: 'bunx', args: [spec, ...forwardedArgs] }],
      fallback: [{ command: 'npx', args: ['--yes', spec, ...forwardedArgs] }],
    };
  }
  return {
    method: 'npx',
    primary: [{ command: 'npx', args: ['--yes', spec, ...forwardedArgs] }],
    fallback: [],
  };
}

function parseChildResult(result: CommandExecutionResult): unknown {
  const trimmed = result.stdout.trim();
  if (trimmed) {
    try {
      return JSON.parse(trimmed);
    } catch {
      // Fall through to wrapped output below
    }
  }
  return {
    success: result.status === 0,
    command: 'update',
    output: result.stdout,
    ...(result.stderr ? { errors: [result.stderr] } : {}),
  };
}

function isJsonObjectOutput(stdout: string): boolean {
  const trimmed = stdout.trim();
  if (!trimmed) return false;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

function runSequence(
  sequence: readonly PlannedCommand[],
  execCommand: CommandExecutor,
  cwd: string,
  env: NodeJS.ProcessEnv
): { readonly ok: boolean; readonly lastResult: CommandExecutionResult | null; readonly failureDetail?: string } {
  let lastResult: CommandExecutionResult | null = null;
  for (let i = 0; i < sequence.length; i++) {
    const step = sequence[i];
    const isLast = i === sequence.length - 1;
    const result = execCommand(step.command, step.args, { cwd, env });
    lastResult = result;
    if (result.error) {
      return {
        ok: false,
        lastResult,
        failureDetail: `${step.command} failed: ${result.error}`,
      };
    }
    if (result.status !== 0 && (!isLast || !isJsonObjectOutput(result.stdout))) {
      const detail = result.stderr.trim() || result.stdout.trim() || `exit code ${result.status}`;
      return {
        ok: false,
        lastResult,
        failureDetail: `${step.command} exited with ${result.status}: ${detail}`,
      };
    }
  }
  return { ok: lastResult !== null, lastResult };
}

export async function upgradeAndReexecCli(
  options: CliUpgradeOptions,
  deps: CliUpdaterDeps = {}
): Promise<CliUpgradeResult> {
  const env = deps.env ?? process.env;
  if (options.noCliUpdate) {
    return { status: 'skipped', reason: 'disabled' };
  }
  if (env.CC_UPDATE_REEXEC === '1') {
    return { status: 'skipped', reason: 'reexec-guard' };
  }

  const executionContext = deps.executionContext ?? detectExecutionContext();
  if (executionContext === 'dev') {
    return { status: 'skipped', reason: 'local-dev' };
  }

  const getLatest = deps.getLatestVersion ?? getLatestCliVersion;
  const latest = await getLatest(options.packageName);
  if (!latest) {
    return { status: 'skipped', reason: 'registry-unavailable' };
  }
  if (!isValidSemver(latest)) {
    return { status: 'skipped', reason: 'invalid-version' };
  }
  if (!isValidSemver(options.currentVersion)) {
    return { status: 'skipped', reason: 'invalid-version' };
  }
  if (compareSemver(latest, options.currentVersion) <= 0) {
    return {
      status: 'up-to-date',
      currentVersion: options.currentVersion,
      latestVersion: latest,
    };
  }

  const fileExists = deps.fileExists ?? defaultFileExists;
  const plan = await buildUpgradePlan(options, latest, executionContext, fileExists);
  if (options.dryRun) {
    return {
      status: 'dry-run',
      currentVersion: options.currentVersion,
      latestVersion: latest,
      method: plan.method,
      plannedCommands: plan.primary,
    };
  }

  const execCommand = deps.execCommand ?? defaultExecCommand;
  const childEnv: NodeJS.ProcessEnv = { ...env, CC_UPDATE_REEXEC: '1' };

  const primaryOutcome = runSequence(plan.primary, execCommand, options.projectRoot, childEnv);
  if (primaryOutcome.ok && primaryOutcome.lastResult) {
    return {
      status: 'reexecuted',
      from: options.currentVersion,
      to: latest,
      method: plan.method,
      childCode: primaryOutcome.lastResult.status,
      childData: parseChildResult(primaryOutcome.lastResult),
    };
  }

  if (plan.fallback.length > 0) {
    const fallbackOutcome = runSequence(plan.fallback, execCommand, options.projectRoot, childEnv);
    if (fallbackOutcome.ok && fallbackOutcome.lastResult) {
      const fallbackMethod = plan.fallback[0].command;
      return {
        status: 'reexecuted',
        from: options.currentVersion,
        to: latest,
        method: fallbackMethod,
        childCode: fallbackOutcome.lastResult.status,
        childData: parseChildResult(fallbackOutcome.lastResult),
      };
    }
    return {
      status: 'failed',
      from: options.currentVersion,
      to: latest,
      warning: `Could not upgrade CLI from ${options.currentVersion} to ${latest}: ${primaryOutcome.failureDetail ?? 'primary failed'}; ${fallbackOutcome.failureDetail ?? 'fallback failed'}`,
    };
  }

  return {
    status: 'failed',
    from: options.currentVersion,
    to: latest,
    warning: `Could not upgrade CLI from ${options.currentVersion} to ${latest}: ${primaryOutcome.failureDetail ?? 'upgrade failed'}`,
  };
}
