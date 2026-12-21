import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { readFile, stat } from 'node:fs/promises';
import { writeContainedFile } from '../core/filesystem/path-containment';
import { loadConfig } from '../core/config/config-loader';
import type { OutputMode } from '../utils/logger';
import {
  checkUpdates,
  validateAgentFileSizes,
  isTargetInstalled,
  loadSkillsLock
} from '../core/presets/update-checker';
import { copyFromManifest } from '../core/presets/file-copier';
import { loadManifest, loadModelConfig, PRESETS_DIR } from '../core/presets/manifest-loader';
import { SRC_PRESETS_DIR, POLICY_PATH } from '../core/presets/package-paths';
import type { IndividualRunnerTarget } from '../core/runner/runner-target';
import { readInstallationState, recordManagedFiles } from '../core/install/installation-state';
import { UpdateTransaction } from '../core/install/update-transaction';
import { getLatestCliVersion } from '../core/install/registry-client';
import packageJson from '../../package.json';

export interface UpdateOptions {
  readonly dryRun: boolean;
  readonly force: boolean;
  readonly global: boolean;
  readonly output: OutputMode;
  readonly projectRoot: string;
  readonly check?: boolean;
}

/**
 * Update installed presets
 */
export async function updateCommand(
  options: UpdateOptions
): Promise<{ code: number; data?: unknown }> {
  const { dryRun, force, global: isGlobal, output, projectRoot, check = false } = options;
  const basePath = isGlobal ? homedir() : projectRoot;
  let transaction: UpdateTransaction | undefined;

  try {
    // 1. Load current config
    const configResult = await loadConfig(basePath);
    if (!configResult.success) {
      return {
        code: 1,
        data: {
          success: false,
          command: 'update',
          errors: ['No config found. Run `codeconductor init` first.'],
        },
      };
    }
    const config = configResult.data;

    // 2. Perform updates check
    const updateResults = await checkUpdates(basePath, isGlobal, force);

    if (check) {
      const [latest, state] = await Promise.all([
        getLatestCliVersion(packageJson.name),
        readInstallationState(basePath),
      ]);
      return {
        code: 0,
        data: {
          success: true,
          command: 'update',
          check: true,
          cli: { current: packageJson.version, latest },
          harness: { installed: state?.harnessVersion ?? null, latest },
          sync: { available: updateResults.hasUpdates, conflicts: updateResults.conflicts },
          message: latest && latest !== packageJson.version
            ? `CLI update available: ${packageJson.version} → ${latest}`
            : 'Checked for updates',
        },
      };
    }

    if (updateResults.conflicts.length > 0 && !force) {
      return {
        code: 2,
        data: {
          success: false,
          command: 'update',
          message: 'Local modifications require --force to overwrite',
          conflicts: updateResults.conflicts,
          wouldUpdate: [],
          updated: [],
        },
      };
    }

    // 3. Print 40KB file size warnings
    const largeFiles = await validateAgentFileSizes(basePath, isGlobal);
    if (largeFiles.length > 0) {
      largeFiles.forEach((file) => {
        console.warn(`[WARNING] File exceeds 40KB: ${file.path} (${(file.size / 1024).toFixed(1)} KB)`);
      });
    }

    // If no updates available, return
    if (!updateResults.hasUpdates) {
      return {
        code: 0,
        data: {
          success: true,
          command: 'update',
          message: 'Already up to date',
          wouldUpdate: [],
          updated: [],
        },
      };
    }

    // Find what we would update
    const wouldUpdate: string[] = [];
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

    // 4. If dryRun, return now
    if (dryRun) {
      return {
        code: 0,
        data: {
          success: true,
          command: 'update',
          message: 'Dry run - would update',
          wouldUpdate,
          updated: [],
        },
      };
    }

    // 5. Apply updates
    const updated: string[] = [];
    const plannedDestinations = [
      resolve(basePath, '.codeconductor', 'presets', 'council.yml'),
      resolve(basePath, '.codeconductor', 'presets', 'policy.yml'),
      resolve(basePath, '.codeconductor', 'install-state.json'),
      resolve(basePath, '.codeconductor', 'skills-lock.json'),
      resolve(basePath, '.agents', 'skills-lock.json'),
      ...updateResults.targets.flatMap((target) => target.hasUpdate ? target.files : []),
    ];
    transaction = await UpdateTransaction.begin(basePath, plannedDestinations);

    // Update council preset
    if (updateResults.council) {
      const bundledCouncil = resolve(SRC_PRESETS_DIR, 'council', 'council.yml');
      try {
        const content = await readFile(bundledCouncil, 'utf-8');
        const written = await writeContainedFile(
          basePath,
          join('.codeconductor', 'presets', 'council.yml'),
          content,
          { force: true },
        );
        updated.push(written);
      } catch (e) {
        throw new Error(`Failed to update council.yml: ${e}`);
      }
    }

    // Update policy file
    if (updateResults.policy) {
      try {
        const content = await readFile(POLICY_PATH, 'utf-8');
        const written = await writeContainedFile(
          basePath,
          join('.codeconductor', 'presets', 'policy.yml'),
          content,
          { force: true },
        );
        updated.push(written);
      } catch (e) {
        throw new Error(`Failed to update policy.yml: ${e}`);
      }
    }

    // Update target files
    const locale = config?.defaults?.locale ?? 'en';
    for (const t of updateResults.targets) {
      if (t.hasUpdate) {
        const targetName = t.target as IndividualRunnerTarget;
        const manifest = await loadManifest(targetName);
        const modelConfig = await loadModelConfig(targetName);
        const results = await copyFromManifest(
          manifest,
          PRESETS_DIR,
          basePath,
          isGlobal,
          false, // dryRun
          force,
          modelConfig,
          locale,
          updateResults.rendered
        );
        for (const r of results) {
          if (r.action !== 'skipped' && r.action !== 'error') {
            updated.push(r.dest);
          } else if (r.action === 'error') {
            throw new Error(`Failed to copy target file ${r.dest}: ${r.error}`);
          }
        }

        // Re-generate and write council files if they were out-of-sync
        if (['opencode', 'claude', 'codex', 'gemini', 'agy'].includes(targetName)) {
          const { loadCouncilPreset } = await import('../core/presets/preset-loader');
          const { createOpenCodeInstaller } = await import('../adapters/opencode/opencode-installer');
          const { createClaudeInstaller } = await import('../adapters/claude/claude-installer');
          const { createCodexInstaller } = await import('../adapters/codex/codex-installer');
          const { createAgyInstaller } = await import('../adapters/agy/agy-installer');
          const { writeGeneratedFiles } = await import('../core/filesystem/file-writer');

          const presetResult = await loadCouncilPreset(basePath);
          if (presetResult.success) {
            const spec = presetResult.data;
            let installer;
            switch (targetName) {
              case 'opencode':
                installer = createOpenCodeInstaller(spec);
                break;
              case 'claude':
                installer = createClaudeInstaller(spec);
                break;
              case 'codex':
                installer = createCodexInstaller(spec);
                break;
              case 'gemini':
              case 'agy':
                installer = createAgyInstaller(spec);
                break;
            }

            if (installer) {
              const generatedFiles = await installer.generate();
              const isAgyGlobal =
                (targetName === 'agy' || targetName === 'gemini') && isGlobal;
              const targetBase = isAgyGlobal
                ? resolve(homedir(), '.gemini', 'config')
                : basePath;
              const resolvedFiles = generatedFiles.map((f) => ({
                ...f,
                path: resolve(
                  targetBase,
                  isAgyGlobal ? f.path.replace(/^\.agents\/?/, '') : f.path
                ),
              }));

              // Filter to files that actually need updates
              const filesToWrite = resolvedFiles.filter((f) => t.files.includes(f.path));
              if (filesToWrite.length > 0) {
                const writeResults = await writeGeneratedFiles(filesToWrite, { dryRun: false, force: true, config, projectRoot: targetBase });
                for (const wr of writeResults) {
                  if (wr.success) {
                    updated.push(wr.path);
                  } else {
                    throw new Error(`Failed to update council file ${wr.path}: ${wr.error}`);
                  }
                }
              }
            }
          }
        }
      }
    }

    // Update skills lock file
    if (updateResults.skills.some((s) => s.hasUpdate)) {
      // Build new skills lock content
      const newSkillsLock: Record<string, string> = {};
      // Load current lock content first
      const currentLock = await loadSkillsLock(basePath) || {};
      for (const [id, ver] of Object.entries(currentLock)) {
        newSkillsLock[id] = ver;
      }
      for (const s of updateResults.skills) {
        newSkillsLock[s.id] = s.latestVersion;
      }

      // Find where to write: if .codeconductor/presets exists or .agents exists
      let lockRel = join('.codeconductor', 'skills-lock.json');
      // If .codeconductor doesn't exist but .agents does, write to .agents/skills-lock.json
      try {
        const statAgents = await stat(resolve(basePath, '.agents'));
        if (statAgents.isDirectory()) {
          const statCodeConductor = await stat(resolve(basePath, '.codeconductor')).catch(() => null);
          if (!statCodeConductor) {
            lockRel = join('.agents', 'skills-lock.json');
          }
        }
      } catch {
        // Ignore
      }

      try {
        const written = await writeContainedFile(
          basePath,
          lockRel,
          JSON.stringify(newSkillsLock, null, 2),
          { force: true },
        );
        updated.push(written);
      } catch (e) {
        throw new Error(`Failed to write skills-lock.json: ${e}`);
      }
    }

    // A write plan is only committed when the resulting harness remains diagnosable.
    const { doctorCommand } = await import('./doctor.command');
    const doctor = await doctorCommand({ projectRoot: basePath, output });
    if (doctor.code !== 0) {
      throw new Error('Post-update doctor check failed');
    }

    await recordManagedFiles(basePath, updated, { cliVersion: packageJson.version });
    await transaction.commit();
    transaction = undefined;

    return {
      code: 0,
      data: {
        success: true,
        command: 'update',
        message: 'Updated successfully',
        wouldUpdate: [],
        updated,
      },
    };
  } catch (error) {
    try {
      await transaction?.rollback();
    } catch (rollbackError) {
      return {
        code: 1,
        data: {
          success: false,
          command: 'update',
          errors: [`${String(error)}; rollback failed: ${String(rollbackError)}`],
        },
      };
    }
    return {
      code: 1,
      data: {
        success: false,
        command: 'update',
        errors: [String(error)],
      },
    };
  }
}
