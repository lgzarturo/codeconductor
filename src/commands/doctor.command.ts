import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { PACKAGE_ROOT, ROOT_PRESETS_DIR } from '../core/presets/package-paths';
import { configExists, loadConfig } from '../core/config/config-loader';
import { loadTargetSecurityCompatibility } from '../core/security/target-compatibility';
import {
  checkUpdates,
  validateAgentFileSizes,
  validateAgentMarkers,
  validateSkillFrontmatterFiles,
  detectComplementaryTools,
} from '../core/presets/update-checker';
import { validateCodexDiscovery } from '../core/presets/codex-doctor';
import { inspectClaudeHookCommandPaths } from '../core/presets/hook-command-paths';
import { loadManifest, loadModelConfig, loadTargetCapabilities } from '../core/presets/manifest-loader';
import { INDIVIDUAL_TARGETS } from '../core/runner/runner-target';
import type { OutputMode } from '../utils/logger';

export interface DoctorOptions {
  readonly output: OutputMode;
  readonly projectRoot: string;
  /** Override home directory when inspecting global Claude settings (tests). */
  readonly homeDir?: string;
  /**
   * When true, skip live process probes (hook runner spawn) and run only
   * deterministic static harness checks.
   */
  readonly staticMode?: boolean;
  /** When true, diagnose a global installation (config.yml is optional). */
  readonly global?: boolean;
}

/**
 * Validate configuration and generated files
 */
export async function doctorCommand(
  options: DoctorOptions
): Promise<{ code: number; data?: unknown }> {
  const { projectRoot, output } = options;
  const home = options.homeDir ?? homedir();
  const staticMode = options.staticMode === true;
  const isGlobal = options.global === true;

  const checks: { name: string; status: 'pass' | 'fail' | 'warn' | 'info'; message: string }[] = [];

  try {
    // Check 1: Config exists
    const hasConfig = await configExists(projectRoot);
    let configResult: Awaited<ReturnType<typeof loadConfig>> | null = null;
    if (hasConfig) {
      checks.push({
        name: 'config-exists',
        status: 'pass',
        message: '.codeconductor/config.yml exists',
      });

      // Check 2: Config is valid
      configResult = await loadConfig(projectRoot);
      if (configResult.success) {
        checks.push({
          name: 'config-valid',
          status: 'pass',
          message: 'Config is valid',
        });
      } else {
        checks.push({
          name: 'config-valid',
          status: 'fail',
          message: `Config validation failed: ${configResult.error.message}`,
        });
        return {
          code: 1,
          data: {
            success: false,
            command: 'doctor',
            checks,
            staticMode,
          },
        };
      }
    } else if (isGlobal) {
      checks.push({
        name: 'config-exists',
        status: 'info',
        message: 'Global installation without ~/.codeconductor/config.yml (preset-only)',
      });
    } else {
      checks.push({
        name: 'config-exists',
        status: 'fail',
        message: '.codeconductor/config.yml not found. Run `codeconductor init` first.',
      });
      return {
        code: 4,
        data: {
          success: false,
          command: 'doctor',
          checks,
          staticMode,
        },
      };
    }

    // Check 3: Runner directories (skipped under --static or --global)
    if (staticMode || isGlobal) {
      checks.push({
        name: 'hook-runner',
        status: 'info',
        message: isGlobal
          ? 'Skipped for global diagnostic (project-scoped probe)'
          : 'Skipped under --static (no live process probe)',
      });
    } else {
      const hookProbe = spawnSync(process.execPath, [join(ROOT_PRESETS_DIR, 'shared', 'invoke-hook.cjs'), '--check'], {
        cwd: projectRoot,
        input: '',
        encoding: 'utf8',
        timeout: 12000,
        env: { ...process.env, PROJECT_ROOT: projectRoot },
      });
      let hookOperational = false;
      try {
        hookOperational = hookProbe.status === 0 && JSON.parse(hookProbe.stdout).operational === true;
      } catch { /* An invalid probe is an unavailable guard. */ }
      checks.push({
        name: 'hook-runner',
        status: hookOperational ? 'pass' : 'warn',
        message: hookOperational
          ? 'CodeConductor hook runner is operational.'
          : 'Hook guard unavailable. Install cc-codeconductor locally; CC_DEV=1 is reserved for trusted development. CC_HOOK_FAIL_CLOSED=1 denies pre-tool when unavailable.',
      });
    }

    // Global Claude hooks must use absolute script paths. Relative
    // `node .claude/hooks/...` commands resolve against the process cwd and
    // throw MODULE_NOT_FOUND outside the home directory — the guard never runs.
    // Doctor is detect-only (no --fix); repair with `migrate --global` or
    // `install preset --target claude --global --force`.
    const globalClaudeSettingsPath = join(home, '.claude', 'settings.json');
    try {
      const globalSettingsRaw = readFileSync(globalClaudeSettingsPath, 'utf-8');
      const globalSettings = JSON.parse(globalSettingsRaw) as Record<string, unknown>;
      const hookPathIssues = inspectClaudeHookCommandPaths(globalSettings, { requireAbsolute: true });
      if (hookPathIssues.length === 0) {
        checks.push({
          name: 'global-hook-paths',
          status: 'pass',
          message: 'Global Claude hook commands use absolute, existing script paths.',
        });
      } else {
        const relativeCount = hookPathIssues.filter((i) => i.reason === 'relative').length;
        const missingCount = hookPathIssues.filter((i) => i.reason === 'missing').length;
        const details: string[] = [];
        if (relativeCount > 0) details.push(`${relativeCount} relative`);
        if (missingCount > 0) details.push(`${missingCount} missing`);
        checks.push({
          name: 'global-hook-paths',
          status: 'warn',
          message:
            `Global Claude hooks have ${details.join(' and ')} command path(s) in ${globalClaudeSettingsPath}. ` +
            'Repair with `npx cc-codeconductor migrate --global` or reinstall with ' +
            '`npx cc-codeconductor install preset --target claude --global --force`.',
        });
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        checks.push({
          name: 'global-hook-paths',
          status: 'info',
          message: 'No global Claude settings.json found (optional).',
        });
      } else {
        checks.push({
          name: 'global-hook-paths',
          status: 'warn',
          message: `Could not inspect global Claude hook paths: ${String(error)}`,
        });
      }
    }

    const runnerDirs = ['.opencode', '.claude', '.codex'];
    for (const dir of runnerDirs) {
      try {
        const { access } = await import('node:fs/promises');
        await access(join(projectRoot, dir));
        checks.push({
          name: `dir-${dir}`,
          status: 'pass',
          message: `${dir}/ exists`,
        });
      } catch {
        checks.push({
          name: `dir-${dir}`,
          status: 'warn',
          message: `${dir}/ not found (optional)`,
        });
      }
    }

    // Check 4: Preset version
    if (configResult?.success && configResult.data.presets.council.enabled) {
      checks.push({
        name: 'council-enabled',
        status: 'pass',
        message: `Council preset enabled (v${configResult.data.presets.council.version})`,
      });
    }

    // Check updates availability
    const localUpdates = isGlobal ? null : await checkUpdates(projectRoot, false);
    const globalUpdates = await checkUpdates(home, true);

    const updateDetails: string[] = [];
    if (localUpdates?.hasUpdates) {
      if (localUpdates.council) updateDetails.push('local council preset');
      if (localUpdates.policy) updateDetails.push('local policy');
      const updatedLocalTargets = localUpdates.targets.filter(t => t.hasUpdate).map(t => t.target);
      if (updatedLocalTargets.length > 0) {
        updateDetails.push(`local targets (${updatedLocalTargets.join(', ')})`);
      }
      const updatedLocalSkills = localUpdates.skills.filter(s => s.hasUpdate).map(s => s.id);
      if (updatedLocalSkills.length > 0) {
        updateDetails.push(`local skills (${updatedLocalSkills.join(', ')})`);
      }
    }
    if (globalUpdates.hasUpdates) {
      if (globalUpdates.council) updateDetails.push('global council preset');
      if (globalUpdates.policy) updateDetails.push('global policy');
      const updatedGlobalTargets = globalUpdates.targets.filter(t => t.hasUpdate).map(t => t.target);
      if (updatedGlobalTargets.length > 0) {
        updateDetails.push(`global targets (${updatedGlobalTargets.join(', ')})`);
      }
      const updatedGlobalSkills = globalUpdates.skills.filter(s => s.hasUpdate).map(s => s.id);
      if (updatedGlobalSkills.length > 0) {
        updateDetails.push(`global skills (${updatedGlobalSkills.join(', ')})`);
      }
    }

    if (updateDetails.length > 0) {
      checks.push({
        name: 'updates-available',
        status: 'warn',
        message: `Updates available for: ${updateDetails.join(', ')}`,
      });
    } else {
      checks.push({
        name: 'updates-available',
        status: 'pass',
        message: 'All presets, targets, and skills are up to date',
      });
    }

    // Check agent file sizes
    const largeFilesLocal = isGlobal ? [] : await validateAgentFileSizes(projectRoot, false);
    const largeFilesGlobal = await validateAgentFileSizes(home, true);
    const allLargeFiles = [...largeFilesLocal, ...largeFilesGlobal];

    if (allLargeFiles.length > 0) {
      checks.push({
        name: 'agent-file-sizes',
        status: 'warn',
        message: `The following files exceed 40KB: ${allLargeFiles.map((f) => f.path).join(', ')}`,
      });
    } else {
      checks.push({
        name: 'agent-file-sizes',
        status: 'pass',
        message: 'All agent files (AGENTS.md/CLAUDE.md) are under 40KB',
      });
    }

    // Check agent file markers
    const missingMarkersLocal = isGlobal ? [] : await validateAgentMarkers(projectRoot, false);
    const missingMarkersGlobal = await validateAgentMarkers(home, true);
    const allMissingMarkers = [...missingMarkersLocal, ...missingMarkersGlobal];

    if (allMissingMarkers.length > 0) {
      checks.push({
        name: 'agent-file-markers',
        status: 'warn',
        message: `The following files have missing or invalid managed markers: ${allMissingMarkers.map((f) => `${f.path} (${f.error})`).join(', ')}`,
      });
    } else {
      checks.push({
        name: 'agent-file-markers',
        status: 'pass',
        message: 'All agent files have valid managed markers',
      });
    }

    // Manifests must parse against InstallManifestSchema for every target —
    // loadManifest() already validates internally; a thrown parse error here
    // means a hand-edited manifest is broken before anyone tries to install it.
    const manifestErrors: string[] = [];
    for (const target of INDIVIDUAL_TARGETS) {
      try {
        await loadManifest(target);
      } catch (e) {
        manifestErrors.push(`${target}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (manifestErrors.length > 0) {
      checks.push({
        name: 'manifest-schema',
        status: 'fail',
        message: `Invalid manifest(s): ${manifestErrors.join('; ')}`,
      });
    } else {
      checks.push({
        name: 'manifest-schema',
        status: 'pass',
        message: `All ${INDIVIDUAL_TARGETS.length} target manifests are valid`,
      });
    }

    // Target capability matrix must parse against TargetCapabilitiesSchema
    // for every target — loadTargetCapabilities() already validates
    // internally; a thrown error here means a hand-edited
    // src/presets/targets/<target>.yml is broken.
    const targetCapabilityErrors: string[] = [];
    for (const target of INDIVIDUAL_TARGETS) {
      try {
        await loadTargetCapabilities(target);
      } catch (e) {
        targetCapabilityErrors.push(`${target}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (targetCapabilityErrors.length > 0) {
      checks.push({
        name: 'target-capabilities',
        status: 'fail',
        message: `Invalid target capability file(s): ${targetCapabilityErrors.join('; ')}`,
      });
    } else {
      checks.push({
        name: 'target-capabilities',
        status: 'pass',
        message: `All ${INDIVIDUAL_TARGETS.length} target capability files are valid`,
      });
    }

    // Skills registry must parse against SkillsRegistrySchema
    const { readFile } = await import('node:fs/promises');
    const { SkillsRegistrySchema } = await import('../validation/schemas');
    const { SKILLS_REGISTRY_PATH } = await import('../core/presets/package-paths');
    try {
      const registryContent = await readFile(SKILLS_REGISTRY_PATH, 'utf-8');
      const registryData = JSON.parse(registryContent);
      const registryResult = SkillsRegistrySchema.safeParse(registryData);
      if (registryResult.success) {
        const skillCount = Object.keys(registryResult.data.skills).length;
        checks.push({
          name: 'skills-registry',
          status: 'pass',
          message: `Skills registry is valid (${skillCount} skills)`,
        });
      } else {
        checks.push({
          name: 'skills-registry',
          status: 'fail',
          message: `Skills registry validation failed: ${registryResult.error.message}`,
        });
      }
    } catch (e) {
      checks.push({
        name: 'skills-registry',
        status: 'fail',
        message: `Skills registry error: ${e instanceof Error ? e.message : String(e)}`,
      });
    }

    // Cross-target model config parity — a role added to one target's
    // models/*.yml and missed in another silently falls back to an empty
    // model name for that target at render time.
    const modelConfigs = await Promise.all(
      INDIVIDUAL_TARGETS.map(async (target) => {
        try {
          const agents = (await loadModelConfig(target)).agents;
          return { target, agents };
        } catch {
          return null;
        }
      })
    );
    const loadedConfigs = modelConfigs.filter((c): c is NonNullable<(typeof modelConfigs)[number]> => c !== null);
    const allRoles = new Set(loadedConfigs.flatMap((c) => Object.keys(c.agents)));
    const roleGaps: string[] = [];
    for (const role of allRoles) {
      const missingIn = loadedConfigs.filter((c) => !(role in c.agents)).map((c) => c.target);
      if (missingIn.length > 0) {
        roleGaps.push(`${role} missing in ${missingIn.join(', ')}`);
      }
    }
    if (roleGaps.length > 0) {
      checks.push({
        name: 'model-config-parity',
        status: 'warn',
        message: `Role parity gaps across target model configs: ${roleGaps.join('; ')}`,
      });
    } else {
      checks.push({
        name: 'model-config-parity',
        status: 'pass',
        message: `All ${allRoles.size} agent roles are defined for every target`,
      });
    }

    // Installed skill frontmatter — same rule the frontmatter-parity test
    // enforces on the preset sources, applied here to what actually landed
    // in this project after install.
    const skillFrontmatterLocal = isGlobal ? [] : await validateSkillFrontmatterFiles(projectRoot, false);
    const skillFrontmatterGlobal = await validateSkillFrontmatterFiles(home, true);
    const allSkillFrontmatterErrors = [...skillFrontmatterLocal, ...skillFrontmatterGlobal];
    if (allSkillFrontmatterErrors.length > 0) {
      checks.push({
        name: 'skill-frontmatter',
        status: 'warn',
        message: `Invalid skill frontmatter: ${allSkillFrontmatterErrors.map((f) => `${f.path} (${f.error})`).join(', ')}`,
      });
    } else {
      checks.push({
        name: 'skill-frontmatter',
        status: 'pass',
        message: 'All installed skills have valid frontmatter',
      });
    }

    const codexIssues = await validateCodexDiscovery(projectRoot);
    checks.push({
      name: 'codex-discovery',
      status: codexIssues.length > 0 ? 'warn' : 'pass',
      message: codexIssues.length > 0 ? codexIssues.join('; ') : 'Installed Codex native agents and shared skills have valid discovery entries',
    });

    // Check 5: Target security compatibility
    const securityCompatibility = await loadTargetSecurityCompatibility();
    for (const compatibility of securityCompatibility) {
      checks.push({
        name: `security-${compatibility.target}`,
        status: compatibility.status,
        message:
          compatibility.status === 'pass'
            ? `${compatibility.target} can represent the canonical policy model`
            : `${compatibility.target} cannot enforce: ${compatibility.unsupportedRules.join(', ') || 'see warnings'}`,
      });
    }

    // Static harness: matrix must cover every registered runner target.
    const matrixTargets = new Set(securityCompatibility.map((c) => c.target));
    const missingMatrix = INDIVIDUAL_TARGETS.filter((t) => !matrixTargets.has(t));
    const failedMatrix = securityCompatibility.filter((c) => c.status === 'fail');
    if (missingMatrix.length > 0 || failedMatrix.length > 0) {
      checks.push({
        name: 'security-matrix-coverage',
        status: 'fail',
        message: missingMatrix.length > 0
          ? `Security matrix missing targets: ${missingMatrix.join(', ')}`
          : `Security matrix has no policy entry for: ${failedMatrix.map((c) => c.target).join(', ')}`,
      });
    } else {
      checks.push({
        name: 'security-matrix-coverage',
        status: 'pass',
        message: `Security matrix covers all ${INDIVIDUAL_TARGETS.length} runner targets`,
      });
    }

    // Static harness: specialized output schemas must reject a bare agent envelope.
    const {
      SPECIALIZED_OUTPUT_SCHEMAS,
      validateAgentOutputBySchema,
      isRegisteredOutputSchema,
    } = await import('../core/ccep/output-validator');
    const genericEnvelope = { status: 'success', confidence: 0.9 };
    const weakSchemas: string[] = [];
    for (const name of SPECIALIZED_OUTPUT_SCHEMAS) {
      if (!isRegisteredOutputSchema(name)) {
        weakSchemas.push(`${name} (unregistered)`);
        continue;
      }
      if (validateAgentOutputBySchema(name, genericEnvelope).valid) {
        weakSchemas.push(`${name} (accepts generic agent-output)`);
      }
    }
    checks.push({
      name: 'specialized-output-schemas',
      status: weakSchemas.length === 0 ? 'pass' : 'fail',
      message: weakSchemas.length === 0
        ? `Specialized schemas enforce deliverable fields (${SPECIALIZED_OUTPUT_SCHEMAS.join(', ')})`
        : `Specialized schemas too weak: ${weakSchemas.join('; ')}`,
    });

    // Static harness: referential integrity across workflow profiles.
    const { checkWorkflowReferentialIntegrity } = await import('../core/ccep/workflow-referential');
    // Prefer package workflows when doctor runs against a consumer project root.
    const referentialRoot = join(PACKAGE_ROOT, 'src', 'core', 'ccep', 'workflows');
    const { existsSync } = await import('node:fs');
    const referential = await checkWorkflowReferentialIntegrity(
      existsSync(referentialRoot) ? PACKAGE_ROOT : projectRoot,
    );
    const referentialFails = referential.findings.filter((f) => f.severity === 'fail');
    const referentialWarns = referential.findings.filter((f) => f.severity === 'warn');
    if (referentialFails.length > 0) {
      checks.push({
        name: 'workflow-referential',
        status: 'fail',
        message: `Workflow referential errors: ${referentialFails.map((f) => f.message).join('; ')}`,
      });
    } else if (referentialWarns.length > 0) {
      checks.push({
        name: 'workflow-referential',
        status: 'warn',
        message: `Workflow referential warnings: ${referentialWarns.map((f) => f.message).join('; ')}`,
      });
    } else {
      checks.push({
        name: 'workflow-referential',
        status: 'pass',
        message: `Workflow referential integrity ok (${referential.profilesChecked} profiles)`,
      });
    }
    // Keep the specialized-schema name for compatibility with prior doctor JSON consumers.
    checks.push({
      name: 'workflow-output-schemas',
      status: referentialFails.some((f) => f.code === 'unknown_output_schema') ? 'fail' : 'pass',
      message: referentialFails.some((f) => f.code === 'unknown_output_schema')
        ? `Unknown outputSchema references: ${referentialFails.filter((f) => f.code === 'unknown_output_schema').map((f) => f.message).join('; ')}`
        : 'All workflow outputSchema references are registered',
    });

    // Stack verifiers: detect native adapters (missing tools stay unverified at verify-time).
    const { detectStackVerifiers } = await import('../core/verification/stack-verifier');
    const detectedStacks = await detectStackVerifiers(projectRoot);
    checks.push({
      name: 'stack-verifiers',
      status: 'pass',
      message:
        detectedStacks.length > 0
          ? `Detected stack verifiers: ${detectedStacks.map((v) => `${v.id}[${v.capabilities.join(',')}]`).join(', ')}`
          : 'No stack verifiers detected for this project root',
    });

    // Product OS artifacts
    const { ProductGraphSchema } = await import('../validation/schemas');
    const graphPath = join(projectRoot, '.codeconductor', 'product-graph.json');
    if (existsSync(graphPath)) {
      try {
        const { readFile } = await import('node:fs/promises');
        const raw = await readFile(graphPath, 'utf-8');
        const graph = ProductGraphSchema.parse(JSON.parse(raw));
        checks.push({
          name: 'product-graph',
          status: 'pass',
          message: `Product graph valid (${graph.nodes.length} nodes, ${graph.edges.length} edges)`,
        });
      } catch (e) {
        checks.push({
          name: 'product-graph',
          status: 'warn',
          message: `Product graph exists but invalid: ${e instanceof Error ? e.message : String(e)}`,
        });
      }
    } else {
      checks.push({
        name: 'product-graph',
        status: 'info',
        message: 'No product graph yet. Run `codeconductor ingest` to build product memory.',
      });
    }

    // Check complementary tools
    const compTools = await detectComplementaryTools();
    const toolDetails = [
      { name: 'rtk', key: 'rtk' as const, label: 'RTK', desc: 'Run `brew install rtk` to compress command outputs' },
      { name: 'code-review-graph', key: 'codeReviewGraph' as const, label: 'code-review-graph', desc: 'Run `pipx install code-review-graph` to navigate symbol graph' },
      { name: 'token-savior', key: 'tokenSavior' as const, label: 'token-savior', desc: 'Run `pip install token-savior-recall` to use symbol navigation and persistent memory' },
      { name: 'caveman', key: 'caveman' as const, label: 'caveman', desc: 'Install JuliusBrussee/caveman plugin to shorten agent outputs' },
      { name: 'engram', key: 'engram' as const, label: 'Engram', desc: 'Install gentleman-programming/engram to persist session memories' },
      { name: 'gentle-ai', key: 'gentleAi' as const, label: 'Gentle AI', desc: 'Install Gentleman-Programming/gentle-ai to coordinate agent ecosystems' },
    ];

    for (const tool of toolDetails) {
      if (compTools[tool.key]) {
        checks.push({
          name: `tool-${tool.name}`,
          status: 'pass',
          message: `${tool.label} is installed and available`,
        });
      } else {
        checks.push({
          name: `tool-${tool.name}`,
          status: 'info',
          message: `${tool.label} is not installed. ${tool.desc}.`,
        });
      }
    }

    // All checks passed
    const failedCount = checks.filter((c) => c.status === 'fail').length;
    if (failedCount > 0) {
      return {
        code: 4,
        data: {
          success: false,
          command: 'doctor',
          checks,
          staticMode,
        },
      };
    }

    return {
      code: 0,
      data: {
        success: true,
        command: 'doctor',
        checks,
        securityCompatibility,
        staticMode,
      },
    };
  } catch (error) {
    return {
      code: 1,
      data: {
        success: false,
        command: 'doctor',
        errors: [String(error)],
        staticMode,
      },
    };
  }
}
