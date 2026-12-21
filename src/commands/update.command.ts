import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { readFile, stat, unlink } from 'node:fs/promises';
import { createAgyInstaller } from '../adapters/agy/agy-installer';
import { createClaudeInstaller } from '../adapters/claude/claude-installer';
import { createCodexInstaller } from '../adapters/codex/codex-installer';
import { createCursorInstaller } from '../adapters/cursor/cursor-installer';
import { createGeminiInstaller } from '../adapters/gemini/gemini-installer';
import { createOpenCodeInstaller } from '../adapters/opencode/opencode-installer';
import { createPiInstaller } from '../adapters/pi/pi-installer';
import { configExists, loadConfig } from '../core/config/config-loader';
import { writeConfig } from '../core/config/config-writer';
import { writeGeneratedFiles } from '../core/filesystem/file-writer';
import { writeContainedFile } from '../core/filesystem/path-containment';
import {
  assessInstalledVersion,
  isValidSemver,
  compareSemver,
  upgradeAndReexecCli,
  type CliUpdaterDeps,
  type CliUpgradeResult,
  type VersionAssessment,
} from '../core/install/cli-updater';
import {
  installationStatePath,
  readInstallationState,
  recordManagedFiles,
  type InstallationState,
} from '../core/install/installation-state';
import { getLatestCliVersion } from '../core/install/registry-client';
import { UpdateTransaction } from '../core/install/update-transaction';
import { copyFromManifest, resolveAgyGlobalEntry, resolveEntryFiles } from '../core/presets/file-copier';
import { inspectClaudeHookCommandPaths } from '../core/presets/hook-command-paths';
import { loadManifest, loadModelConfig, PRESETS_DIR } from '../core/presets/manifest-loader';
import { POLICY_PATH, SRC_PRESETS_DIR } from '../core/presets/package-paths';
import { loadCouncilPreset } from '../core/presets/preset-loader';
import {
  checkUpdates,
  detectInstalledCodeConductorTargets,
  loadSkillsLock,
  validateAgentFileSizes,
  validateAgentMarkers,
  validateSkillFrontmatterFiles,
} from '../core/presets/update-checker';
import {
  getIndividualTargets,
  parseRunnerTarget,
  type IndividualRunnerTarget,
} from '../core/runner/runner-target';
import type { CouncilSpec } from '../domain/council/council-spec';
import type { OutputMode } from '../utils/logger';
import type { InstallStrategy } from '../validation/schemas';
import { doctorCommand } from './doctor.command';
import { initCommand } from './init.command';
import { installCommand, installPresetCommand } from './install.command';
import { migrateCommand } from './migrate.command';
import packageJson from '../../package.json';

export interface UpdateOptions {
  readonly dryRun: boolean;
  readonly force: boolean;
  readonly global: boolean;
  readonly output: OutputMode;
  readonly projectRoot: string;
  readonly check?: boolean;
  readonly target?: string;
  readonly reinstall?: boolean;
  readonly noCliUpdate?: boolean;
  /** Override home directory for global updates (tests). */
  readonly homeDir?: string;
}

export interface UpdateCommandDeps {
  readonly cliUpdater?: CliUpdaterDeps;
  readonly getLatestVersion?: (packageName: string) => Promise<string | null>;
}

const COUNCIL_TARGETS: ReadonlySet<IndividualRunnerTarget> = new Set([
  'opencode',
  'claude',
  'codex',
  'gemini',
  'agy',
  'cursor',
  'pi',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

function createCouncilInstaller(target: IndividualRunnerTarget, spec: CouncilSpec) {
  switch (target) {
    case 'opencode':
      return createOpenCodeInstaller(spec);
    case 'claude':
      return createClaudeInstaller(spec);
    case 'codex':
      return createCodexInstaller(spec);
    case 'gemini':
      return createGeminiInstaller(spec);
    case 'agy':
      return createAgyInstaller(spec);
    case 'cursor':
      return createCursorInstaller(spec);
    case 'pi':
      return createPiInstaller(spec);
    default:
      return null;
  }
}

async function findBrokenJsonTargets(
  basePath: string,
  isGlobal: boolean,
  targets: readonly IndividualRunnerTarget[]
): Promise<string[]> {
  const broken: string[] = [];
  for (const target of targets) {
    let manifest;
    try {
      manifest = await loadManifest(target);
    } catch {
      continue;
    }
    for (const entry of manifest.entries) {
      const strategy: InstallStrategy = isGlobal && entry.globalStrategy ? entry.globalStrategy : entry.strategy;
      if (strategy !== 'merge-json') continue;

      let resolvedEntry = entry;
      let targetBaseDir = basePath;
      if (target === 'agy' && isGlobal) {
        const resolved = resolveAgyGlobalEntry(entry, basePath);
        targetBaseDir = resolved.baseDir;
        resolvedEntry = resolved.entry;
      }

      const files = await resolveEntryFiles(resolvedEntry, PRESETS_DIR, targetBaseDir);
      for (const { dest } of files) {
        let raw: string;
        try {
          raw = await readFile(dest, 'utf-8');
        } catch {
          continue;
        }
        try {
          const parsed: unknown = JSON.parse(raw);
          if (!isRecord(parsed)) {
            broken.push(dest);
          }
        } catch {
          broken.push(dest);
        }
      }
    }
  }
  return broken;
}

async function collectTargetDestinations(
  basePath: string,
  isGlobal: boolean,
  targets: readonly IndividualRunnerTarget[]
): Promise<string[]> {
  const destinations: string[] = [];
  const presetResult = await loadCouncilPreset(basePath);

  for (const target of targets) {
    let manifest;
    try {
      manifest = await loadManifest(target);
    } catch {
      continue;
    }
    for (const entry of manifest.entries) {
      const strategy: InstallStrategy = isGlobal && entry.globalStrategy ? entry.globalStrategy : entry.strategy;
      if (strategy === 'skip') continue;

      let resolvedEntry = entry;
      let targetBaseDir = basePath;
      if (target === 'agy' && isGlobal) {
        const resolved = resolveAgyGlobalEntry(entry, basePath);
        targetBaseDir = resolved.baseDir;
        resolvedEntry = resolved.entry;
      }
      const files = await resolveEntryFiles(resolvedEntry, PRESETS_DIR, targetBaseDir);
      for (const { dest } of files) {
        destinations.push(dest);
      }
    }

    if (presetResult.success && COUNCIL_TARGETS.has(target)) {
      const installer = createCouncilInstaller(target, presetResult.data);
      if (installer) {
        try {
          const generatedFiles = await installer.generate();
          const isAgyGlobal = target === 'agy' && isGlobal;
          const targetBase = isAgyGlobal ? resolve(basePath, '.gemini', 'config') : basePath;
          for (const f of generatedFiles) {
            destinations.push(resolve(targetBase, isAgyGlobal ? f.path.replace(/^\.agents\/?/, '') : f.path));
          }
        } catch {
          // Ignore council generation failures during destination planning
        }
      }
    }
  }

  return destinations;
}

interface DoctorCheckEntry {
  readonly name: string;
  readonly status: string;
  readonly message: string;
}

async function verifyPostUpdate(
  basePath: string,
  isGlobal: boolean,
  effectiveHome: string,
  targets: readonly IndividualRunnerTarget[],
  output: OutputMode,
  preservedPaths: ReadonlySet<string>
): Promise<void> {
  const doctor = await doctorCommand({
    projectRoot: basePath,
    homeDir: effectiveHome,
    global: isGlobal,
    staticMode: true,
    output,
  });
  if (doctor.code !== 0) {
    throw new Error('Post-update doctor check failed');
  }

  const malformedMarkers = (await validateAgentMarkers(basePath, isGlobal, targets))
    .filter((issue) => issue.error !== 'Missing managed markers');
  if (malformedMarkers.length > 0) {
    throw new Error(`Post-update marker validation failed: ${malformedMarkers.map((m) => m.path).join(', ')}`);
  }

  const skillIssues = await validateSkillFrontmatterFiles(basePath, isGlobal, targets, preservedPaths);
  if (skillIssues.length > 0) {
    throw new Error(`Post-update skill frontmatter validation failed: ${skillIssues.map((s) => s.path).join(', ')}`);
  }

  if (isGlobal) {
    const doctorData = isRecord(doctor.data) ? doctor.data : null;
    const checks = Array.isArray(doctorData?.checks)
      ? (doctorData.checks as DoctorCheckEntry[])
      : [];
    const globalHookCheck = checks.find((c) => c.name === 'global-hook-paths');
    if (globalHookCheck?.status === 'fail') {
      throw new Error(`Post-update global hook check failed: ${globalHookCheck.message}`);
    }
    if (targets.includes('claude')) {
      const settingsPath = join(effectiveHome, '.claude', 'settings.json');
      try {
        const raw = await readFile(settingsPath, 'utf-8');
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const issues = inspectClaudeHookCommandPaths(parsed, { requireAbsolute: true });
        if (issues.length > 0) {
          throw new Error(`Post-update global Claude hook paths are invalid (${issues.length} issue(s))`);
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
          throw error;
        }
      }
    }
  }
}

async function refreshSkillsLock(
  basePath: string,
  skills: readonly { readonly id: string; readonly latestVersion: string; readonly hasUpdate: boolean }[]
): Promise<string | null> {
  if (!skills.some((s) => s.hasUpdate)) {
    return null;
  }

  const currentLock = (await loadSkillsLock(basePath)) ?? {};
  const newSkillsLock: Record<string, string> = { ...currentLock };
  for (const s of skills) {
    newSkillsLock[s.id] = s.latestVersion;
  }

  let lockRel = join('.codeconductor', 'skills-lock.json');
  try {
    const statAgents = await stat(resolve(basePath, '.agents'));
    if (statAgents.isDirectory()) {
      const statCodeConductor = await stat(resolve(basePath, '.codeconductor')).catch(() => null);
      if (!statCodeConductor) {
        lockRel = join('.agents', 'skills-lock.json');
      }
    }
  } catch {
    // Default to .codeconductor/skills-lock.json
  }

  return writeContainedFile(basePath, lockRel, JSON.stringify(newSkillsLock, null, 2), { force: true });
}

function assessInstallationVersion(
  state: InstallationState | null,
  resolvedTargets: readonly IndividualRunnerTarget[],
  targetVersion: string
): VersionAssessment {
  const harnessAssessment = assessInstalledVersion(state?.harnessVersion, targetVersion);
  if (harnessAssessment.requiresReinstall) {
    return harnessAssessment;
  }

  for (const target of resolvedTargets) {
    const targetAssessment = assessInstalledVersion(state?.targets[target]?.version, targetVersion);
    if (targetAssessment.requiresReinstall) {
      return targetAssessment;
    }
  }

  return {
    requiresReinstall: false,
    installedVersion: state?.harnessVersion ?? null,
    targetVersion,
  };
}

function summarizeCliUpgrade(result: CliUpgradeResult): Record<string, unknown> | undefined {
  if (result.status === 'dry-run') {
    return {
      status: result.status,
      from: result.currentVersion,
      to: result.latestVersion,
      method: result.method,
      plannedCommands: result.plannedCommands,
    };
  }
  if (result.status === 'failed') {
    return {
      status: result.status,
      from: result.from,
      to: result.to,
      warning: result.warning,
    };
  }
  if (result.status === 'up-to-date') {
    return {
      status: result.status,
      current: result.currentVersion,
      latest: result.latestVersion,
    };
  }
  return undefined;
}

/**
 * Update installed CLI and/or harness presets globally or for a project.
 * Falls back to a backed-up full reinstall when incremental reconciliation cannot proceed or fails.
 */
export async function updateCommand(
  options: UpdateOptions,
  deps: UpdateCommandDeps = {}
): Promise<{ code: number; data?: unknown }> {
  const {
    dryRun,
    force,
    global: isGlobal,
    output,
    projectRoot,
    check = false,
    reinstall = false,
    noCliUpdate = false,
  } = options;
  const scope: 'global' | 'project' = isGlobal ? 'global' : 'project';
  const effectiveHome = options.homeDir ?? homedir();
  const basePath = isGlobal ? effectiveHome : projectRoot;

  let explicitTargets: IndividualRunnerTarget[] | undefined;
  if (options.target) {
    try {
      const parsed = parseRunnerTarget(options.target);
      explicitTargets = getIndividualTargets(parsed).filter(
        (t): t is IndividualRunnerTarget => t !== 'all'
      );
    } catch (error) {
      return {
        code: 1,
        data: {
          success: false,
          command: 'update',
          scope,
          errors: [error instanceof Error ? error.message : String(error)],
        },
      };
    }
  }

  let transaction: UpdateTransaction | undefined;

  try {
    // 1. Inspect current config, install state, and targets
    const stateFilePath = installationStatePath(basePath);
    const [configOnDisk, configResult, stateOnDisk, state] = await Promise.all([
      configExists(basePath),
      loadConfig(basePath),
      pathExists(stateFilePath),
      readInstallationState(basePath),
    ]);
    const config = configResult.success ? configResult.data : undefined;

    const resolvedTargets = explicitTargets
      ?? (await detectInstalledCodeConductorTargets(basePath, isGlobal, {
        configTarget: config?.defaults.target,
      }));

    const versionAssessment = assessInstallationVersion(state, resolvedTargets, packageJson.version);
    const defaultTarget: IndividualRunnerTarget = config?.defaults.target ?? 'opencode';
    const targetsToReinstall = resolvedTargets.length > 0 ? resolvedTargets : [defaultTarget];

    // 2. --check mode
    if (check) {
      const getLatest = deps.getLatestVersion ?? getLatestCliVersion;
      const checkTargets = config && versionAssessment.requiresReinstall ? targetsToReinstall : resolvedTargets;
      const [latest, updateResults] = await Promise.all([
        getLatest(packageJson.name),
        checkUpdates(basePath, isGlobal, force, {
          targets: checkTargets.length > 0 ? checkTargets : undefined,
          smartTargetDetection: true,
        }),
      ]);
      const updateAvailable = Boolean(
        latest
        && isValidSemver(latest)
        && isValidSemver(packageJson.version)
        && compareSemver(latest, packageJson.version) > 0
      );
      return {
        code: 0,
        data: {
          success: true,
          command: 'update',
          check: true,
          scope,
          initialized: configResult.success,
          targets: checkTargets,
          reinstallRequired: versionAssessment.requiresReinstall,
          reinstallReason: versionAssessment.reason ?? null,
          cli: { current: packageJson.version, latest, updateAvailable },
          harness: { installed: state?.harnessVersion ?? null, latest },
          sync: { available: updateResults.hasUpdates, conflicts: updateResults.conflicts },
          preserved: updateResults.preserved,
          message: updateAvailable
            ? `CLI update available: ${packageJson.version} → ${latest}`
            : 'Checked for updates',
        },
      };
    }

    // 3. Reject completely uninitialized directories unless explicitly targeting or reinstalling
    if (
      !configResult.success
      && !configOnDisk
      && !stateOnDisk
      && resolvedTargets.length === 0
      && !reinstall
      && !explicitTargets
    ) {
      return {
        code: 1,
        data: {
          success: false,
          command: 'update',
          scope,
          errors: ['No config found. Run `codeconductor init` first.'],
        },
      };
    }

    // 4. Attempt CLI self-update & re-exec with the new version first
    const cliUpgrade = await upgradeAndReexecCli(
      {
        packageName: packageJson.name,
        currentVersion: packageJson.version,
        global: isGlobal,
        projectRoot,
        dryRun,
        force,
        reinstall,
        target: options.target,
        noCliUpdate,
      },
      deps.cliUpdater
    );

    if (cliUpgrade.status === 'reexecuted') {
      const mergedData = isRecord(cliUpgrade.childData)
        ? cliUpgrade.childData
        : { raw: cliUpgrade.childData };
      return {
        code: cliUpgrade.childCode,
        data: {
          ...mergedData,
          cliUpgrade: {
            from: cliUpgrade.from,
            to: cliUpgrade.to,
            method: cliUpgrade.method,
            reexecuted: true,
          },
        },
      };
    }

    const cliUpgradeMeta = summarizeCliUpgrade(cliUpgrade);
    if (cliUpgrade.status === 'failed') {
      console.warn(`[WARNING] ${cliUpgrade.warning}`);
    }

    // 5. Detect conditions requiring immediate full reinstall fallback
    const markerIssues = await validateAgentMarkers(basePath, isGlobal, resolvedTargets);
    const brokenMarkers = markerIssues.filter((issue) => issue.error !== 'Missing managed markers');
    const brokenJsonFiles = await findBrokenJsonTargets(basePath, isGlobal, resolvedTargets);

    let reinstallReason: string | null = null;
    if (reinstall) {
      reinstallReason = 'explicit-reinstall';
    } else if (configOnDisk && !configResult.success) {
      reinstallReason = 'corrupt-config';
    } else if (!isGlobal && !configOnDisk) {
      reinstallReason = 'missing-config';
    } else if (stateOnDisk && !state) {
      reinstallReason = 'corrupt-install-state';
    } else if (brokenMarkers.length > 0) {
      reinstallReason = 'invalid-managed-markers';
    } else if (brokenJsonFiles.length > 0) {
      reinstallReason = 'invalid-target-json';
    } else if (versionAssessment.requiresReinstall && versionAssessment.reason) {
      reinstallReason = versionAssessment.reason;
    }

    // 6. Check updates and local customization conflicts
    const updateResults = await checkUpdates(basePath, isGlobal, force, {
      targets: reinstallReason ? targetsToReinstall : resolvedTargets,
      smartTargetDetection: true,
    });
    const preserved = updateResults.preserved;
    const preservedPaths = new Set(preserved);

    // When install-state is missing or corrupt (unknown-installed-version /
    // corrupt-install-state), we have no trustworthy SHA-256 baseline — allow
    // the automatic reinstall to proceed after UpdateTransaction backs up files.
    if (state !== null && updateResults.conflicts.length > 0 && !force) {
      return {
        code: 2,
        data: {
          success: false,
          command: 'update',
          scope,
          message: 'Local modifications require --force to overwrite',
          conflicts: updateResults.conflicts,
          wouldUpdate: [],
          updated: [],
          ...(cliUpgradeMeta ? { cliUpgrade: cliUpgradeMeta } : {}),
        },
      };
    }

    // 7. Warn on oversized agent instruction files
    const largeFiles = await validateAgentFileSizes(basePath, isGlobal);
    if (largeFiles.length > 0) {
      largeFiles.forEach((file) => {
        console.warn(`[WARNING] File exceeds ${file.limitKiB} KiB: ${file.path} (${(file.size / 1024).toFixed(1)} KiB)`);
      });
    }

    // 8. Build preview list
    const wouldUpdate: string[] = [];
    if (cliUpgrade.status === 'dry-run') {
      wouldUpdate.push(`CLI ${cliUpgrade.currentVersion} → ${cliUpgrade.latestVersion} (${cliUpgrade.method})`);
    }
    if (reinstallReason) {
      wouldUpdate.push(`full reinstall (${reinstallReason})`);
    }
    if (updateResults.council) wouldUpdate.push('council preset');
    if (updateResults.policy) wouldUpdate.push('policy file');
    for (const t of updateResults.targets) {
      if (t.hasUpdate) {
        wouldUpdate.push(`${t.target} target files`);
      }
    }
    for (const s of updateResults.skills) {
      if (s.hasUpdate) {
        wouldUpdate.push(`skill ${s.id} to v${s.latestVersion}`);
      }
    }

    if (dryRun) {
      return {
        code: 0,
        data: {
          success: true,
          command: 'update',
          scope,
          mode: reinstallReason ? 'reinstall' : 'incremental',
          ...(reinstallReason ? { reinstallReason } : {}),
          targets: reinstallReason ? targetsToReinstall : resolvedTargets,
          message: 'Dry run - would update',
          wouldUpdate,
          updated: [],
          preserved,
          ...(cliUpgradeMeta ? { cliUpgrade: cliUpgradeMeta } : {}),
        },
      };
    }

    // 9. Nothing to do
    if (!reinstallReason && !updateResults.hasUpdates) {
      return {
        code: 0,
        data: {
          success: true,
          command: 'update',
          scope,
          targets: resolvedTargets,
          message: 'Already up to date',
          wouldUpdate: [],
          updated: [],
          preserved,
          ...(cliUpgradeMeta ? { cliUpgrade: cliUpgradeMeta } : {}),
        },
      };
    }

    const locale: 'en' | 'es' = config?.defaults.locale === 'es' ? 'es' : 'en';

    // 10. Attempt incremental update first when eligible
    if (!reinstallReason) {
      const updatedTargets: IndividualRunnerTarget[] = [];
      const updatedByTarget = new Map<IndividualRunnerTarget, string[]>();
      const updated: string[] = [];

      try {
        const targetsWithUpdates = updateResults.targets
          .filter((t) => t.hasUpdate)
          .map((t) => t.target as IndividualRunnerTarget);
        const plannedDestinations = [
          resolve(basePath, '.codeconductor', 'presets', 'council.yml'),
          resolve(basePath, '.codeconductor', 'presets', 'policy.yml'),
          resolve(basePath, '.codeconductor', 'install-state.json'),
          resolve(basePath, '.codeconductor', 'skills-lock.json'),
          resolve(basePath, '.agents', 'skills-lock.json'),
          ...(await collectTargetDestinations(basePath, isGlobal, targetsWithUpdates)),
          ...updateResults.targets.flatMap((t) => (t.hasUpdate ? t.files : [])),
        ];

        transaction = await UpdateTransaction.begin(basePath, plannedDestinations.filter((path) => !preservedPaths.has(path)));

        // Update council preset
        if (updateResults.council) {
          const bundledCouncil = resolve(SRC_PRESETS_DIR, 'council', 'council.yml');
          const content = await readFile(bundledCouncil, 'utf-8');
          const written = await writeContainedFile(
            basePath,
            join('.codeconductor', 'presets', 'council.yml'),
            content,
            { force: true }
          );
          updated.push(written);
        }

        // Update policy file
        if (updateResults.policy) {
          const content = await readFile(POLICY_PATH, 'utf-8');
          const written = await writeContainedFile(
            basePath,
            join('.codeconductor', 'presets', 'policy.yml'),
            content,
            { force: true }
          );
          updated.push(written);
        }

        // Update target files
        for (const t of updateResults.targets) {
          if (!t.hasUpdate) continue;
          const targetName = t.target as IndividualRunnerTarget;
          const targetWritten: string[] = [];
          const manifest = await loadManifest(targetName);
          const modelConfig = await loadModelConfig(targetName);
          const results = await copyFromManifest(
            manifest,
            PRESETS_DIR,
            basePath,
            isGlobal,
            false,
            force,
            modelConfig,
            locale,
            updateResults.rendered,
            { updateManagedOverwrite: true, preservedPaths }
          );
          for (const r of results) {
            if (r.action !== 'skipped' && r.action !== 'error') {
              updated.push(r.dest);
              targetWritten.push(r.dest);
            } else if (r.action === 'error') {
              throw new Error(`Failed to copy target file ${r.dest}: ${r.error}`);
            }
          }

          // Regenerate council files if out of sync
          if (COUNCIL_TARGETS.has(targetName)) {
            const presetResult = await loadCouncilPreset(basePath);
            if (presetResult.success) {
              const installer = createCouncilInstaller(targetName, presetResult.data);
              if (installer) {
                const generatedFiles = await installer.generate();
                const isAgyGlobal = targetName === 'agy' && isGlobal;
                const targetBase = isAgyGlobal ? resolve(basePath, '.gemini', 'config') : basePath;
                const resolvedFiles = generatedFiles.map((f) => ({
                  ...f,
                  path: resolve(targetBase, isAgyGlobal ? f.path.replace(/^\.agents\/?/, '') : f.path),
                }));
                const filesToWrite = resolvedFiles.filter((f) => t.files.includes(f.path));
                if (filesToWrite.length > 0) {
                  const writeResults = await writeGeneratedFiles(filesToWrite, {
                    dryRun: false,
                    force: true,
                    config,
                    projectRoot: targetBase,
                  });
                  for (const wr of writeResults) {
                    if (wr.success) {
                      updated.push(wr.path);
                      targetWritten.push(wr.path);
                    } else {
                      throw new Error(`Failed to update council file ${wr.path}: ${wr.error}`);
                    }
                  }
                }
              }
            }
          }

          updatedTargets.push(targetName);
          updatedByTarget.set(targetName, targetWritten);
        }

        // Update skills lock file
        const lockWritten = await refreshSkillsLock(basePath, updateResults.skills);
        if (lockWritten) {
          updated.push(lockWritten);
        }

        // Validate resulting harness
        await verifyPostUpdate(basePath, isGlobal, effectiveHome, resolvedTargets, output, preservedPaths);

        // Record preset files and per-target versions
        const targetFileSet = new Set(Array.from(updatedByTarget.values()).flat());
        const topLevelFiles = updated.filter((file) => !targetFileSet.has(file));
        if (topLevelFiles.length > 0) {
          await recordManagedFiles(basePath, topLevelFiles, { cliVersion: packageJson.version });
        }
        for (const targetName of updatedTargets) {
          await recordManagedFiles(basePath, updatedByTarget.get(targetName) ?? [], {
            cliVersion: packageJson.version,
            target: targetName,
          });
        }
        if (topLevelFiles.length === 0 && updatedTargets.length === 0) {
          await recordManagedFiles(basePath, [], { cliVersion: packageJson.version });
        }

        await transaction.commit();
        transaction = undefined;

        return {
          code: 0,
          data: {
            success: true,
            command: 'update',
            scope,
            mode: 'incremental',
            targets: resolvedTargets,
            message: 'Updated successfully',
            wouldUpdate: [],
            updated,
            preserved,
            ...(cliUpgradeMeta ? { cliUpgrade: cliUpgradeMeta } : {}),
          },
        };
      } catch (incrementalError) {
        await transaction?.rollback();
        transaction = undefined;
        reinstallReason = incrementalError instanceof Error ? incrementalError.message : String(incrementalError);
      }
    }

    // 11. Full Reinstall Fallback (transactional, preserves backup on disk)
    if (resolvedTargets.length === 0 && updateResults.targets.length === 0) {
      const fallbackPlan = await checkUpdates(basePath, isGlobal, force, { targets: targetsToReinstall });
      for (const path of fallbackPlan.preserved) preservedPaths.add(path);
    }

    const reinstallDestinations = [
      resolve(basePath, '.codeconductor', 'config.yml'),
      resolve(basePath, '.codeconductor', 'presets', 'council.yml'),
      resolve(basePath, '.codeconductor', 'presets', 'policy.yml'),
      resolve(basePath, '.codeconductor', 'install-state.json'),
      resolve(basePath, '.codeconductor', 'skills-lock.json'),
      resolve(basePath, '.agents', 'skills-lock.json'),
      ...(await collectTargetDestinations(basePath, isGlobal, targetsToReinstall)),
    ];

    transaction = await UpdateTransaction.begin(basePath, reinstallDestinations.filter((path) => !preservedPaths.has(path)));
    const backupDir = transaction.backupDir;

    try {
      // Quarantine only malformed files so forced reinstall can recreate them cleanly.
      // Their original contents remain saved inside backupDir.
      const filesToQuarantine = new Set<string>([
        ...brokenMarkers.map((m) => m.path),
        ...brokenJsonFiles,
      ]);
      if (stateOnDisk && !state) {
        filesToQuarantine.add(stateFilePath);
      }
      for (const file of filesToQuarantine) {
        await unlink(file).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
        });
      }

      const reinstallUpdated: string[] = [];

      // Re-initialize config/presets when required
      if (!isGlobal && (!configResult.success || reinstall)) {
        const initRes = await initCommand({
          projectRoot: basePath,
          dryRun: false,
          force: true,
          global: false,
          output,
          locale,
        });
        if (initRes.code === 3) {
          // Directory has no detectable project signals (e.g. initialized manually or in tests)
          const fallbackConfig = {
            project: {
              name: basename(basePath) || 'unnamed-project',
              profile: 'unknown',
            },
            defaults: {
              target: targetsToReinstall[0],
              overwrite: true,
              locale,
            },
          };
          const writeCfgRes = await writeConfig(basePath, fallbackConfig, true);
          if (!writeCfgRes.success) {
            throw new Error(`Reinstall failed to write fallback config: ${writeCfgRes.error.message}`);
          }
          reinstallUpdated.push(resolve(basePath, '.codeconductor', 'config.yml'));

          const bundledCouncil = resolve(SRC_PRESETS_DIR, 'council', 'council.yml');
          const councilContent = await readFile(bundledCouncil, 'utf-8');
          reinstallUpdated.push(
            await writeContainedFile(basePath, join('.codeconductor', 'presets', 'council.yml'), councilContent, {
              force: true,
            })
          );
          const policyContent = await readFile(POLICY_PATH, 'utf-8');
          reinstallUpdated.push(
            await writeContainedFile(basePath, join('.codeconductor', 'presets', 'policy.yml'), policyContent, {
              force: true,
            })
          );
        } else if (initRes.code !== 0) {
          throw new Error(`Reinstall init failed with exit code ${initRes.code}`);
        } else if (isRecord(initRes.data) && Array.isArray(initRes.data.created)) {
          for (const rel of initRes.data.created) {
            if (typeof rel === 'string') {
              reinstallUpdated.push(resolve(basePath, rel));
            }
          }
        }
      } else if (isGlobal && (configOnDisk || reinstall)) {
        const initRes = await initCommand({
          projectRoot: basePath,
          homeDir: effectiveHome,
          dryRun: false,
          force: true,
          global: true,
          output,
          locale,
        });
        if (initRes.code !== 0) {
          throw new Error(`Global reinstall init failed with exit code ${initRes.code}`);
        }
        if (isRecord(initRes.data) && Array.isArray(initRes.data.created)) {
          for (const rel of initRes.data.created) {
            if (typeof rel === 'string') {
              reinstallUpdated.push(resolve(basePath, rel));
            }
          }
        }
      }

      // Refresh bundled council.yml and policy.yml on version/state-triggered reinstalls
      // when this installation uses .codeconductor/ presets (preserving valid config.yml).
      const shouldRefreshPresets =
        (reinstallReason === 'version-too-old'
          || reinstallReason === 'unknown-installed-version'
          || reinstallReason === 'corrupt-install-state')
        && (!isGlobal || configOnDisk);
      if (shouldRefreshPresets) {
        const refreshedPresets: string[] = [];
        const bundledCouncil = resolve(SRC_PRESETS_DIR, 'council', 'council.yml');
        const councilContent = await readFile(bundledCouncil, 'utf-8');
        refreshedPresets.push(
          await writeContainedFile(basePath, join('.codeconductor', 'presets', 'council.yml'), councilContent, {
            force: true,
          })
        );
        const policyContent = await readFile(POLICY_PATH, 'utf-8');
        refreshedPresets.push(
          await writeContainedFile(basePath, join('.codeconductor', 'presets', 'policy.yml'), policyContent, {
            force: true,
          })
        );
        await recordManagedFiles(basePath, refreshedPresets, { cliVersion: packageJson.version });
        reinstallUpdated.push(...refreshedPresets);
      }

      // Repair legacy settings, global hook paths, and orphaned prompt versions
      await migrateCommand({
        projectRoot: basePath,
        homeDir: effectiveHome,
        global: isGlobal,
        dryRun: false,
        output,
      });

      // Reinstall presets and council files for each target
      const hasCouncilPreset = (await loadCouncilPreset(basePath)).success;
      for (const targetName of targetsToReinstall) {
        const presetRes = await installPresetCommand({
          projectRoot: basePath,
          homeDir: effectiveHome,
          target: targetName,
          dryRun: false,
          force: true,
          allowUnownedCodexOverwrite: force,
          preservedPaths,
          global: isGlobal,
          output,
          locale,
        });
        const presetData = isRecord(presetRes.data) ? presetRes.data : {};
        const fileResults: unknown[] = Array.isArray(presetData.fileResults) ? presetData.fileResults : [];
        if (presetRes.code !== 0) {
          const errors = fileResults.flatMap((result) =>
            isRecord(result) && result.action === 'error' && typeof result.dest === 'string' && typeof result.error === 'string'
              ? [`${result.dest}: ${result.error}`]
              : []
          );
          if (Array.isArray(presetData.errors)) {
            errors.push(...presetData.errors.filter((error) => typeof error === 'string'));
          }
          throw new Error([`Reinstall preset failed for target "${targetName}" (exit code ${presetRes.code})`, ...errors].join('\n'));
        }
        for (const fr of fileResults) {
          if (isRecord(fr) && typeof fr.dest === 'string' && fr.action !== 'skipped' && fr.action !== 'error') {
            reinstallUpdated.push(fr.dest);
          }
        }

        if (hasCouncilPreset && COUNCIL_TARGETS.has(targetName)) {
          const councilRes = await installCommand({
            projectRoot: basePath,
            homeDir: effectiveHome,
            target: targetName,
            dryRun: false,
            force: true,
            global: isGlobal,
            output,
          });
          if (councilRes.code !== 0) {
            throw new Error(`Reinstall council failed for target "${targetName}" (exit code ${councilRes.code})`);
          }
          if (isRecord(councilRes.data) && Array.isArray(councilRes.data.written)) {
            for (const p of councilRes.data.written) {
              if (typeof p === 'string') {
                reinstallUpdated.push(p);
              }
            }
          }
        }
      }

      const lockWritten = await refreshSkillsLock(basePath, updateResults.skills);
      if (lockWritten) {
        reinstallUpdated.push(lockWritten);
      }

      await verifyPostUpdate(basePath, isGlobal, effectiveHome, targetsToReinstall, output, preservedPaths);

      await transaction.commit({ keepBackup: true });
      transaction = undefined;

      const uniqueUpdated = [...new Set(reinstallUpdated)];
      const fallbackTriggered = !reinstall;
      return {
        code: 0,
        data: {
          success: true,
          command: 'update',
          scope,
          mode: 'reinstall',
          fallbackTriggered,
          fallbackReason: reinstallReason,
          backupDir,
          targets: targetsToReinstall,
          message: fallbackTriggered
            ? `Incremental update failed (${reinstallReason}); completed full reinstall with backup at ${backupDir}`
            : `Reinstalled successfully with backup at ${backupDir}`,
          wouldUpdate: [],
          updated: uniqueUpdated,
          preserved: [...preservedPaths],
          ...(cliUpgradeMeta ? { cliUpgrade: cliUpgradeMeta } : {}),
        },
      };
    } catch (reinstallError) {
      await transaction?.rollback();
      transaction = undefined;
      return {
        code: 1,
        data: {
          success: false,
          command: 'update',
          scope,
          mode: 'reinstall',
          fallbackTriggered: !reinstall,
          fallbackReason: reinstallReason,
          rolledBack: true,
          errors: [reinstallError instanceof Error ? reinstallError.message : String(reinstallError)],
          ...(cliUpgradeMeta ? { cliUpgrade: cliUpgradeMeta } : {}),
        },
      };
    }
  } catch (error) {
    try {
      await transaction?.rollback();
    } catch (rollbackError) {
      return {
        code: 1,
        data: {
          success: false,
          command: 'update',
          scope,
          errors: [`${String(error)}; rollback failed: ${String(rollbackError)}`],
        },
      };
    }
    return {
      code: 1,
      data: {
        success: false,
        command: 'update',
        scope,
        errors: [error instanceof Error ? error.message : String(error)],
      },
    };
  }
}
