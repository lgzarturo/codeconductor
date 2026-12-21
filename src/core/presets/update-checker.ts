import { lstat, stat, readFile } from 'node:fs/promises';
import { resolve, join, basename, dirname, relative } from 'node:path';
import { loadManifest, loadModelConfig, PRESETS_DIR } from './manifest-loader';
import { renderTemplate, resolveEntryFiles, mergePresetSettings, resolveAgyGlobalEntry } from './file-copier';
import { rewriteClaudeHookCommandsForGlobal } from './hook-command-paths';
import { parseSkillFrontmatter, skillIdentifier } from './skill-frontmatter';
import { loadCouncilPreset } from './preset-loader';
import { createOpenCodeInstaller } from '../../adapters/opencode/opencode-installer';
import { createClaudeInstaller } from '../../adapters/claude/claude-installer';
import { createCodexInstaller } from '../../adapters/codex/codex-installer';
import { createGeminiInstaller } from '../../adapters/gemini/gemini-installer';
import { createAgyInstaller } from '../../adapters/agy/agy-installer';
import { createCursorInstaller } from '../../adapters/cursor/cursor-installer';
import { createPiInstaller } from '../../adapters/pi/pi-installer';
import { loadConfig } from '../config/config-loader';
import { mergeManagedBlock, MANAGED_BEGIN_MARKER, MANAGED_END_MARKER } from '../filesystem/safe-merger';
import { SRC_PRESETS_DIR, POLICY_PATH, SKILLS_REGISTRY_PATH } from './package-paths';
import type { InstallStrategy, SkillsRegistry } from '../../validation/schemas';
import { SkillsRegistrySchema } from '../../validation/schemas';
import { INDIVIDUAL_TARGETS, isRunnerTarget, type IndividualRunnerTarget } from '../runner/runner-target';
import { getManagedFileStatus, readInstallationState } from '../install/installation-state';
import { isSharedCodexSkill } from './codex-migration';

export interface CheckUpdatesOptions {
  readonly targets?: readonly IndividualRunnerTarget[];
  readonly smartTargetDetection?: boolean;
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

export interface UpdateCheckResults {
  readonly hasUpdates: boolean;
  readonly conflicts: string[];
  readonly preserved: readonly string[];
  readonly council: boolean;
  readonly policy: boolean;
  readonly targets: Array<{ target: string; hasUpdate: boolean; files: string[] }>;
  readonly skills: Array<{ id: string; currentVersion: string; latestVersion: string; hasUpdate: boolean }>;
  /**
   * Expected incoming content keyed by absolute destination, rendered during
   * the check. Pass it to copyFromManifest so the apply pass reuses the
   * render instead of reading and rendering every source again.
   */
  readonly rendered: Record<string, string>;
}

/**
 * Get installation directory path for a given target runner
 */
export function getTargetInstallationPath(
  target: IndividualRunnerTarget,
  basePath: string,
  isGlobal: boolean
): string {
  if (target === 'agy') {
    return isGlobal ? resolve(basePath, '.gemini', 'config') : resolve(basePath, '.agents');
  }
  if (target === 'muse' && isGlobal) {
    return resolve(basePath, '.agents');
  }
  return resolve(basePath, `.${target}`);
}

/**
 * Check if a target is installed (e.g. its target directory exists)
 */
export async function isTargetInstalled(
  target: IndividualRunnerTarget,
  basePath: string,
  isGlobal: boolean
): Promise<boolean> {
  const path = getTargetInstallationPath(target, basePath, isGlobal);
  try {
    const s = await stat(path);
    return s.isDirectory();
  } catch {
    return false;
  }
}

/** Check agent instruction files against their size limits. */
export async function validateAgentFileSizes(
  basePath: string,
  isGlobal: boolean
): Promise<Array<{ path: string; size: number; limitKiB: number }>> {
  const filesToCheck: string[] = [];

  // Claude: .claude/CLAUDE.md
  filesToCheck.push(resolve(basePath, '.claude', 'CLAUDE.md'));

  // Codex reads the root bootstrap; runner details are loaded conditionally.
  filesToCheck.push(resolve(basePath, 'AGENTS.md'));
  // Runner-specific Codex entry
  filesToCheck.push(resolve(basePath, '.codex', 'AGENTS.md'));

  // Agy:
  if (isGlobal) {
    filesToCheck.push(resolve(basePath, '.gemini', 'config', 'AGENTS.md'));
  } else {
    filesToCheck.push(resolve(basePath, '.agents', 'AGENTS.md'));
  }

  const largeFiles: Array<{ path: string; size: number; limitKiB: number }> = [];
  for (const filePath of filesToCheck) {
    try {
      const s = await stat(filePath);
      const limitKiB = filePath === resolve(basePath, 'AGENTS.md') || filePath === resolve(basePath, '.codex/AGENTS.md') ? 32 : 40;
      if (s.isFile() && s.size > limitKiB * 1024) {
        largeFiles.push({ path: filePath, size: s.size, limitKiB });
      }
    } catch {
      // File doesn't exist, ignore
    }
  }

  return largeFiles;
}

async function fileContains(path: string, needle: string): Promise<boolean> {
  try {
    const content = await readFile(path, 'utf-8');
    return content.toLowerCase().includes(needle.toLowerCase());
  } catch {
    return false;
  }
}

async function hasCodeConductorSentinel(
  target: IndividualRunnerTarget,
  basePath: string,
  isGlobal: boolean
): Promise<boolean> {
  const dir = getTargetInstallationPath(target, basePath, isGlobal);
  switch (target) {
    case 'claude':
      return (
        (await fileContains(join(dir, 'CLAUDE.md'), MANAGED_BEGIN_MARKER))
        || (await fileExists(join(dir, 'hooks', 'invoke-hook.cjs')))
        || (await fileExists(join(dir, 'commands', 'cc-feature.md')))
        || (await fileExists(join(dir, 'commands', 'cc', 'feature.md')))
        || (await fileExists(join(dir, 'prompts', 'v1.0.0')))
        || (await fileExists(join(dir, 'agents', 'orchestrator.md')))
        || (await fileExists(join(dir, 'agents', 'council-architect.md')))
      );
    case 'opencode':
      return (
        (await fileExists(join(dir, 'agents', 'orchestrator.md')))
        || (await fileExists(join(dir, 'agents', 'council-architect.md')))
        || (await fileExists(join(dir, 'commands', 'cc-feature.md')))
        || (await fileExists(join(dir, 'commands', 'cc', 'feature.md')))
        || (await fileExists(join(dir, 'prompts', 'v1.0.0')))
        || (await fileContains(join(dir, 'opencode.jsonc'), 'codeconductor'))
      );
    case 'codex':
      return (
        (await fileContains(join(dir, 'AGENTS.md'), MANAGED_BEGIN_MARKER))
        || (await fileExists(join(dir, 'agents', 'cc-architect.toml')))
        || (await fileExists(join(dir, 'prompts', 'v1.0.0')))
        || (await fileExists(join(dir, 'workflows', 'cc-feature.md')))
      );
    case 'gemini':
      return (
        (await fileExists(join(dir, 'commands', 'cc', 'feature.toml')))
        || (await fileExists(join(dir, 'agents', 'orchestrator.md')))
        || (await fileExists(join(dir, 'agents', 'council-architect.md')))
        || (await fileExists(join(dir, 'prompts', 'v1.0.0')))
      );
    case 'cursor':
      return (
        (await fileExists(join(dir, 'commands', 'cc-feature.md')))
        || (await fileExists(join(dir, 'commands', 'cc', 'feature.md')))
        || (await fileExists(join(dir, 'agents', 'orchestrator.md')))
        || (await fileExists(join(dir, 'prompts', 'v1.0.0')))
      );
    case 'agy':
      return (
        (await fileContains(join(dir, 'AGENTS.md'), MANAGED_BEGIN_MARKER))
        || (await fileExists(join(dir, 'workflows', 'cc-feature.md')))
        || (await fileExists(join(dir, 'agents', 'orchestrator.md')))
        || (await fileExists(join(dir, 'agents', 'council-architect.md')))
        || (await fileExists(join(dir, 'prompts', 'v1.0.0')))
      );
    case 'pi':
      return (
        (await fileContains(join(dir, 'AGENTS.md'), MANAGED_BEGIN_MARKER))
        || (await fileExists(join(dir, 'prompts', 'cc-feature.md')))
        || (await fileExists(join(dir, 'prompts', 'cc', 'feature.md')))
      );
    case 'muse':
      if (isGlobal) return false;
      return (
        (await fileContains(join(dir, 'AGENTS.md'), MANAGED_BEGIN_MARKER))
        || (await fileExists(join(dir, 'hooks', 'invoke-hook.cjs')))
      );
  }
}

/**
 * Detect targets where CodeConductor itself is installed (via install-state.json,
 * CodeConductor-specific sentinels/markers, or the configured defaults.target when
 * its directory exists). Avoids touching unrelated user tool directories.
 */
export async function detectInstalledCodeConductorTargets(
  basePath: string,
  isGlobal: boolean,
  options?: { readonly configTarget?: string }
): Promise<IndividualRunnerTarget[]> {
  const found = new Set<IndividualRunnerTarget>();
  const state = await readInstallationState(basePath);
  if (state?.targets) {
    for (const target of Object.keys(state.targets)) {
      if (isRunnerTarget(target) && target !== 'all') {
        found.add(target);
      }
    }
  }

  if (options?.configTarget && isRunnerTarget(options.configTarget) && options.configTarget !== 'all') {
    if (await isTargetInstalled(options.configTarget, basePath, isGlobal)) {
      found.add(options.configTarget);
    }
  }

  const probeResults = await Promise.all(
    INDIVIDUAL_TARGETS.map(async (target) => ({
      target,
      installed: await hasCodeConductorSentinel(target, basePath, isGlobal),
    }))
  );
  for (const result of probeResults) {
    if (result.installed) found.add(result.target);
  }

  return INDIVIDUAL_TARGETS.filter((target) => found.has(target));
}

/**
 * Check if installed agent files that use merge-managed strategy have valid markers
 */
export async function validateAgentMarkers(
  basePath: string,
  isGlobal: boolean,
  targets?: readonly IndividualRunnerTarget[]
): Promise<Array<{ path: string; error: string }>> {
  const targetsToCheck: readonly IndividualRunnerTarget[] = targets ?? INDIVIDUAL_TARGETS;

  const results: Array<{ path: string; error: string }> = [];

  for (const target of targetsToCheck) {
    if (!targets) {
      const isInstalled = await isTargetInstalled(target, basePath, isGlobal);
      if (!isInstalled) {
        continue;
      }
    }

    let manifest;
    try {
      manifest = await loadManifest(target);
    } catch {
      continue;
    }

    for (const entry of manifest.entries) {
      const strategy: InstallStrategy = isGlobal && entry.globalStrategy ? entry.globalStrategy : entry.strategy;
      if (strategy !== 'merge-managed') {
        continue;
      }

      let resolvedEntry = entry;
      let targetBaseDir = basePath;
      if (target === 'agy' && isGlobal) {
        const resolved = resolveAgyGlobalEntry(entry, basePath);
        targetBaseDir = resolved.baseDir;
        resolvedEntry = resolved.entry;
      }

      const files = await resolveEntryFiles(resolvedEntry, PRESETS_DIR, targetBaseDir);
      for (const { dest } of files) {
        try {
          const content = await readFile(dest, 'utf-8');
          const beginCount = content.split(MANAGED_BEGIN_MARKER).length - 1;
          const endCount = content.split(MANAGED_END_MARKER).length - 1;

          if (beginCount === 0 && endCount === 0) {
            results.push({ path: dest, error: 'Missing managed markers' });
          } else if (beginCount !== 1 || endCount !== 1) {
            results.push({
              path: dest,
              error: 'Must contain exactly one managed begin marker and one managed end marker',
            });
          } else if (content.indexOf(MANAGED_BEGIN_MARKER) > content.indexOf(MANAGED_END_MARKER)) {
            results.push({
              path: dest,
              error: 'Managed markers are in the wrong order',
            });
          }
        } catch {
          // File does not exist, ignore
        }
      }
    }
  }

  return results;
}

/**
 * Validate SKILL.md frontmatter for every skill CodeConductor's own manifest
 * installs: parseable YAML, a non-empty name/description, and an identifier
 * (id if present, else name) matching the skill's own directory.
 *
 * Scoped to manifest entries whose dest lands under a `skills` path segment,
 * resolved the same way validateAgentMarkers resolves managed files — a
 * blind glob over the installed skills/ directory would also flag unrelated
 * third-party skills a user happens to have installed alongside ours.
 */
export async function validateSkillFrontmatterFiles(
  basePath: string,
  isGlobal: boolean,
  targets?: readonly IndividualRunnerTarget[],
  preservedPaths?: ReadonlySet<string>
): Promise<Array<{ path: string; error: string }>> {
  const targetsToCheck: readonly IndividualRunnerTarget[] = targets ?? INDIVIDUAL_TARGETS;

  const results: Array<{ path: string; error: string }> = [];

  for (const target of targetsToCheck) {
    if (!targets) {
      const isInstalled = await isTargetInstalled(target, basePath, isGlobal);
      if (!isInstalled) continue;
    }

    let manifest;
    try {
      manifest = await loadManifest(target);
    } catch {
      continue;
    }

    for (const entry of manifest.entries) {
      if (!entry.dest.split(/[\\/]/).includes('skills')) continue;

      let resolvedEntry = entry;
      let targetBaseDir = basePath;
      if (target === 'agy' && isGlobal) {
        const resolved = resolveAgyGlobalEntry(entry, basePath);
        targetBaseDir = resolved.baseDir;
        resolvedEntry = resolved.entry;
      }

      const files = await resolveEntryFiles(resolvedEntry, PRESETS_DIR, targetBaseDir);
      for (const { dest } of files) {
        if (basename(dest) !== 'SKILL.md' || preservedPaths?.has(dest)) continue;

        let content: string;
        try {
          content = await readFile(dest, 'utf-8');
        } catch {
          continue; // manifest declares it but install hasn't produced it here
        }

        const parsed = parseSkillFrontmatter(content);
        if (!parsed.ok) {
          results.push({ path: dest, error: `${parsed.error.kind}: ${parsed.error.message}` });
          continue;
        }

        const dir = basename(dirname(dest));
        const ident = skillIdentifier(parsed.frontmatter);
        if (ident !== dir) {
          results.push({
            path: dest,
            error: `identifier "${ident}" does not match its directory "${dir}"`,
          });
        }
      }
    }
  }

  return results;
}

/**
 * Helper to check if two files differ in content
 */
async function fileContentDiffers(pathA: string, pathB: string): Promise<boolean> {
  try {
    const contentA = await readFile(pathA, 'utf-8');
    const contentB = await readFile(pathB, 'utf-8');
    return contentA.trim() !== contentB.trim();
  } catch {
    // If one of the files doesn't exist, we assume they differ only if the source (pathB) exists and target doesn't
    try {
      await stat(pathB);
      // pathB exists, but we failed to read pathA, so target doesn't exist or is not readable
      return true;
    } catch {
      return false;
    }
  }
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * Helper to load skills-lock.json if present
 */
export async function loadSkillsLock(basePath: string): Promise<Record<string, string> | null> {
  const paths = [
    resolve(basePath, '.codeconductor', 'skills-lock.json'),
    resolve(basePath, '.agents', 'skills-lock.json'),
  ];
  for (const p of paths) {
    try {
      const content = await readFile(p, 'utf-8');
      return JSON.parse(content) as Record<string, string>;
    } catch {
      // Ignore
    }
  }
  return null;
}

/**
 * Cached skills registry to avoid re-reading the file on every call
 */
let cachedRegistry: SkillsRegistry | undefined;
let registryLoadAttempted = false;

/**
 * Helper to load and cache the skills registry
 */
async function loadSkillsRegistry(): Promise<SkillsRegistry | null> {
  // Return cached result if already attempted
  if (registryLoadAttempted) {
    return cachedRegistry ?? null;
  }

  registryLoadAttempted = true;

  try {
    const content = await readFile(SKILLS_REGISTRY_PATH, 'utf-8');
    const parsed = JSON.parse(content);
    const result = SkillsRegistrySchema.safeParse(parsed);
    if (result.success) {
      cachedRegistry = result.data;
      return cachedRegistry;
    }
  } catch {
    // No registry available
  }
  return null;
}

/**
 * Helper to read a bundled skill's version from the skills registry.
 */
async function getLatestSkillVersion(skillId: string): Promise<string | null> {
  const registry = await loadSkillsRegistry();
  if (!registry) {
    return null;
  }
  return registry.skills[skillId]?.version ?? null;
}

/**
 * Create a council installer for targets that support generated council files.
 */
function createCouncilInstallerForTarget(
  target: IndividualRunnerTarget,
  spec: Parameters<typeof createOpenCodeInstaller>[0]
) {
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

/**
 * Check for updates for council presets, targets and skills
 */
export async function checkUpdates(
  basePath: string,
  isGlobal: boolean,
  includeConflicts = false,
  options?: CheckUpdatesOptions
): Promise<UpdateCheckResults> {
  // 1. Check council preset and policy
  const localCouncil = resolve(basePath, '.codeconductor', 'presets', 'council.yml');
  const bundledCouncil = resolve(SRC_PRESETS_DIR, 'council', 'council.yml');
  const localPolicy = resolve(basePath, '.codeconductor', 'presets', 'policy.yml');
  const localConfigPath = resolve(basePath, '.codeconductor', 'config.yml');
  const installationState = await readInstallationState(basePath);
  const [councilExists, policyExists, hasConfigFile] = await Promise.all([
    fileExists(localCouncil),
    fileExists(localPolicy),
    fileExists(localConfigPath),
  ]);
  // In global preset-only installs (~/.codeconductor/config.yml absent and no
  // local preset files), don't flag missing council/policy as pending updates.
  const shouldCheckPresets = !isGlobal || hasConfigFile || councilExists || policyExists;
  const localCouncilDiffers = shouldCheckPresets ? await fileContentDiffers(localCouncil, bundledCouncil) : false;
  const localPolicyDiffers = shouldCheckPresets ? await fileContentDiffers(localPolicy, POLICY_PATH) : false;
  const conflicts: string[] = [];
  const councilModified = shouldCheckPresets && installationState
    ? await getManagedFileStatus(basePath, localCouncil, installationState) === 'modified'
    : false;
  const policyModified = shouldCheckPresets && installationState
    ? await getManagedFileStatus(basePath, localPolicy, installationState) === 'modified'
    : false;
  const councilUntracked = localCouncilDiffers && councilExists && !installationState;
  const policyUntracked = localPolicyDiffers && policyExists && !installationState;
  if (localCouncilDiffers && (councilModified || councilUntracked)) conflicts.push(localCouncil);
  if (localPolicyDiffers && (policyModified || policyUntracked)) conflicts.push(localPolicy);
  const councilHasUpdate = localCouncilDiffers && (!(councilModified || councilUntracked) || includeConflicts);
  const policyHasUpdate = localPolicyDiffers && (!(policyModified || policyUntracked) || includeConflicts);

  // 2. Load config if available for locale / default target
  let locale = 'en';
  let configTarget: string | undefined;
  try {
    const configResult = await loadConfig(basePath);
    if (configResult.success) {
      locale = configResult.data.defaults.locale ?? 'en';
      configTarget = configResult.data.defaults.target;
    }
  } catch {
    // Ignore config load error
  }

  // 3. Check installed targets
  const explicitTargets = options?.targets;
  const targetsToCheck: readonly IndividualRunnerTarget[] = explicitTargets
    ? explicitTargets
    : options?.smartTargetDetection
      ? await detectInstalledCodeConductorTargets(basePath, isGlobal, { configTarget })
      : INDIVIDUAL_TARGETS;

  const targetResults: Array<{ target: string; hasUpdate: boolean; files: string[] }> = [];
  const preserved = new Set<string>();
  const rendered: Record<string, string> = {};

  const checkTarget = async (
    target: IndividualRunnerTarget
  ): Promise<{ target: string; hasUpdate: boolean; files: string[] } | null> => {
    if (!explicitTargets && !options?.smartTargetDetection) {
      const isInstalled = await isTargetInstalled(target, basePath, isGlobal);
      if (!isInstalled) {
        return null;
      }
    }

    let manifest;
    let modelConfig;
    try {
      manifest = await loadManifest(target);
      modelConfig = await loadModelConfig(target);
    } catch {
      return null; // Manifest/model config failed to load, ignore target
    }

    const changedFiles: string[] = [];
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
      const isTemplate = entry.template === true;

      for (const { src, dest } of files) {
        let expectedContent: string;
        try {
          const srcContent = await readFile(src, 'utf-8');
          expectedContent = isTemplate && modelConfig ? await renderTemplate(srcContent, modelConfig, src, locale) : srcContent;
          rendered[dest] = expectedContent;
        } catch {
          continue;
        }

        let destContent: string;
        try {
          destContent = await readFile(dest, 'utf-8');
        } catch {
          // Destination file doesn't exist, needs update
          changedFiles.push(dest);
          continue;
        }

        if (
          !includeConflicts && strategy === 'overwrite'
          && destContent !== expectedContent && isSharedCodexSkill(relative(basePath, dest))
          && (!installationState || await getManagedFileStatus(basePath, dest, installationState) === 'unknown')
          && (await lstat(dest).catch(() => undefined))?.isFile()
        ) {
          preserved.add(dest);
        }

        let fileHasUpdate = false;
        if (strategy === 'overwrite') {
          if (destContent.trim() !== expectedContent.trim()) {
            fileHasUpdate = true;
          }
        } else if (strategy === 'append') {
          if (!destContent.includes(expectedContent)) {
            fileHasUpdate = true;
          }
        } else if (strategy === 'merge-json') {
          try {
            const originalDestJson = JSON.parse(destContent) as Record<string, unknown>;
            let destJson = originalDestJson;
            let expectedJson = JSON.parse(expectedContent) as Record<string, unknown>;
            const isClaudeSettings = dest.replace(/\\/g, '/').endsWith('/.claude/settings.json')
              || dest.replace(/\\/g, '/').endsWith('.claude/settings.json');
            if (isGlobal && isClaudeSettings) {
              // Compare against on-disk content so relative global hooks still
              // count as an update even after both sides normalize to absolute.
              destJson = rewriteClaudeHookCommandsForGlobal(destJson, targetBaseDir).settings;
              expectedJson = rewriteClaudeHookCommandsForGlobal(expectedJson, targetBaseDir).settings;
              rendered[dest] = JSON.stringify(expectedJson, null, 2);
            }
            const merged = mergePresetSettings(destJson, expectedJson);
            if (JSON.stringify(merged) !== JSON.stringify(originalDestJson)) {
              fileHasUpdate = true;
            }
          } catch {
            fileHasUpdate = true;
          }
        } else if (strategy === 'merge-managed') {
          try {
            const merged = mergeManagedBlock(destContent, expectedContent);
            if (merged.content.trim() !== destContent.trim()) {
              fileHasUpdate = true;
            }
          } catch {
            fileHasUpdate = true;
          }
        }

        if (fileHasUpdate) {
          changedFiles.push(dest);
        }
      }
    }

    // Check generated council files if supported
    if (COUNCIL_TARGETS.has(target)) {
      const presetResult = await loadCouncilPreset(basePath);
      if (presetResult.success) {
        const installer = createCouncilInstallerForTarget(target, presetResult.data);
        if (installer) {
          try {
            const generatedFiles = await installer.generate();
            for (const f of generatedFiles) {
              let targetPath = f.path;
              let targetBase = basePath;

              if (target === 'agy' && isGlobal) {
                targetBase = resolve(basePath, '.gemini', 'config');
                targetPath = targetPath.replace(/^\.agents\/?/, '');
              }

              const dest = resolve(targetBase, targetPath);
              let destContent: string;
              try {
                destContent = await readFile(dest, 'utf-8');
                const expected = f.mergeExisting ? f.mergeExisting(destContent) : f.content;
                if (destContent.trim() !== expected.trim()) {
                  changedFiles.push(dest);
                }
              } catch {
                // File does not exist
                changedFiles.push(dest);
              }
            }
          } catch {
            // Ignore generator failures during update checking
          }
        }
      }
    }

    return { target, hasUpdate: changedFiles.length > 0, files: changedFiles };
  };

  const perTargetResults = await Promise.all(targetsToCheck.map(checkTarget));
  for (const r of perTargetResults) {
    if (r) {
      const files = r.files.filter((file) => !preserved.has(file));
      targetResults.push({ target: r.target, hasUpdate: files.length > 0, files });
    }
  }

  // 3. Check skills
  const skillResults: Array<{ id: string; currentVersion: string; latestVersion: string; hasUpdate: boolean }> = [];
  const skillsLock = await loadSkillsLock(basePath);
  if (skillsLock) {
    for (const [skillId, currentVersion] of Object.entries(skillsLock)) {
      const latestVersion = await getLatestSkillVersion(skillId);
      if (latestVersion && latestVersion !== currentVersion) {
        skillResults.push({
          id: skillId,
          currentVersion,
          latestVersion,
          hasUpdate: true,
        });
      } else {
        skillResults.push({
          id: skillId,
          currentVersion,
          latestVersion: latestVersion || currentVersion,
          hasUpdate: false,
        });
      }
    }
  }

  const hasPresetUpdates = councilHasUpdate || policyHasUpdate;
  const hasTargetUpdates = targetResults.some((t) => t.hasUpdate);
  const hasSkillUpdates = skillResults.some((s) => s.hasUpdate);

  return {
    hasUpdates: hasPresetUpdates || hasTargetUpdates || hasSkillUpdates,
    conflicts,
    preserved: [...preserved].sort(),
    council: councilHasUpdate,
    policy: policyHasUpdate,
    targets: targetResults,
    skills: skillResults,
    rendered,
  };
}

export { detectComplementaryTools, type ComplementaryToolsStatus } from './complementary-detector';
