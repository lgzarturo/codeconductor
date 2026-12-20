import { readFileWithinRoot } from '../core/filesystem/path-containment';
import { ITERATION_BUDGETS } from '../core/ccep/iteration-budgets';
import { evaluateConfirmationGate } from '../core/ccep/confirmation-gate';
import { compilePrompt } from '../core/ccep/prompt-compiler';
import { appendEvent } from '../core/memory/episodic-store';
import { parseJsonInput, validateOutputForRole } from '../core/ccep/output-validator';
import { parseCommand } from '../core/ccep/command-parser';
import { resolveContext } from '../core/ccep/context-resolver';
import {
  loadWorkflowProfile,
  resolveWorkflowPhase,
} from '../core/ccep/workflow-profile-loader';
import {
  councilConsensus,
  type ConsensusConfig,
  type CouncilVerdictInput,
} from '../domain/council/council-consensus';
import {
  defaultCouncilSpec,
  selectCouncilPanel,
} from '../domain/council/council-spec';
import { classifyRisk, type RiskLevel } from '../core/ccep/risk-classifier';
import { validateTaskCardForProfile } from '../core/ccep/task-card-validator';
import {
  CanonicalTaskCardSchema,
  ConsensusConfigSchema,
  CouncilVerdictInputSchema,
  validateExecutionContext,
  validatePlannerOutput,
  WorkflowCommandSchema,
} from '../validation/schemas';
import type { OutputMode } from '../utils/logger';

const CONTEXT_STRATEGIES = ['sticky', 'isolated', 'artifact', 'compact', 'fork', 'full'] as const;

export interface CcepOptions {
  readonly subcommand: string;
  readonly projectRoot: string;
  readonly output: OutputMode;
  readonly command?: string;
  readonly userRequest?: string;
  readonly phase?: string;
  readonly role?: string;
  readonly input?: string;
  readonly contextPath?: string;
  readonly promptVersion?: string;
  readonly view?: string;
  readonly recordTelemetry?: boolean;
  readonly executionId?: string;
  readonly taskId?: string;
  readonly contextStrategy?: string;
  /** Comma-separated affected files; enables scoped rule resolution. */
  readonly files?: string;
  readonly config?: string;
  readonly rest?: string[];
  readonly panel?: boolean;
  readonly panelType?: string;
  readonly panelScope?: string;
  readonly panelRisk?: string;
  readonly preset?: string;
}

function parseWorkflowCommand(command: string | undefined): {
  readonly ok: true;
  readonly command: ReturnType<typeof WorkflowCommandSchema.parse>;
} | {
  readonly ok: false;
  readonly error: string;
} {
  if (!command) {
    return { ok: false, error: 'Missing required --command flag' };
  }
  const result = WorkflowCommandSchema.safeParse(command);
  if (!result.success) {
    return { ok: false, error: `Unknown workflow command: ${command}` };
  }
  return { ok: true, command: result.data };
}

function containedContextError(contextPath: string): string {
  return (
    `Could not read --context file: ${contextPath}. ` +
    'It must be a regular file at a relative path inside the project root.'
  );
}

/**
 * Read a `--context` file confined to the project root. A missing, escaping or
 * symlinked path is reported as absent rather than raised, so every caller
 * fails closed with the same message.
 */
async function readContainedContext(
  projectRoot: string,
  contextPath: string,
): Promise<string | undefined> {
  try {
    return await readFileWithinRoot(projectRoot, contextPath);
  } catch {
    return undefined;
  }
}

async function readInputPayload(
  projectRoot: string,
  input?: string,
  rest?: string[],
): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  const raw = input ?? rest?.join(' ').trim();
  if (!raw) {
    return { ok: false, error: 'Missing required --input or inline JSON payload' };
  }

  if (raw.startsWith('@')) {
    const relPath = raw.slice(1);
    let content: string | undefined;
    try {
      content = await readFileWithinRoot(projectRoot, relPath);
    } catch (err) {
      return { ok: false, error: `Could not read input file: ${String(err)}` };
    }
    if (content === undefined) {
      return {
        ok: false,
        error:
          `Could not read input file: ${relPath}. ` +
          'It must be a regular file at a relative path inside the project root.',
      };
    }
    try {
      return { ok: true, data: parseJsonInput(content) };
    } catch (err) {
      return { ok: false, error: `Invalid JSON input: ${String(err)}` };
    }
  }

  try {
    return { ok: true, data: parseJsonInput(raw) };
  } catch (err) {
    return { ok: false, error: `Invalid JSON input: ${String(err)}` };
  }
}

function consensusExitCode(status: 'APPROVED' | 'REJECTED' | 'ESCALATED'): number {
  if (status === 'APPROVED') return 0;
  if (status === 'REJECTED') return 1;
  return 2;
}

function parseConsensusBallots(verdicts: unknown):
  | { ok: true; verdicts: CouncilVerdictInput[] }
  | { ok: false; error: string } {
  if (!Array.isArray(verdicts)) {
    return { ok: false, error: 'Consensus input must be a verdicts array or { verdicts, config? }' };
  }
  const parsed: CouncilVerdictInput[] = [];
  for (let i = 0; i < verdicts.length; i++) {
    const ballot = CouncilVerdictInputSchema.safeParse(verdicts[i]);
    if (!ballot.success) {
      return {
        ok: false,
        error: ballot.error.issues
          .map((issue) => `verdicts[${i}].${issue.path.join('.')}: ${issue.message}`)
          .join('; '),
      };
    }
    parsed.push(ballot.data);
  }
  return { ok: true, verdicts: parsed };
}

function parseConsensusPayload(data: unknown):
  | { ok: true; verdicts: CouncilVerdictInput[]; config?: ConsensusConfig }
  | { ok: false; error: string } {
  if (Array.isArray(data)) {
    return parseConsensusBallots(data);
  }
  if (typeof data !== 'object' || data === null) {
    return { ok: false, error: 'Consensus input must be a verdicts array or { verdicts, config? }' };
  }
  const record = data as { verdicts?: unknown; config?: unknown };
  const ballots = parseConsensusBallots(record.verdicts);
  if (!ballots.ok) {
    return ballots;
  }
  let config: ConsensusConfig | undefined;
  if (record.config !== undefined) {
    const parsed = ConsensusConfigSchema.safeParse(record.config);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; '),
      };
    }
    config = parsed.data;
  }
  return { ok: true, verdicts: ballots.verdicts, config };
}

function resolvePanelRisk(
  panelRisk: string | undefined,
  type: string,
  scope: readonly string[],
): { ok: true; risk: RiskLevel } | { ok: false; error: string } {
  if (panelRisk === undefined || panelRisk === '') {
    return { ok: true, risk: classifyRisk({ type, signals: scope }) };
  }
  if (panelRisk !== 'low' && panelRisk !== 'medium' && panelRisk !== 'high') {
    return {
      ok: false,
      error: `Invalid --risk: ${panelRisk}. Expected one of: low, medium, high`,
    };
  }
  return { ok: true, risk: panelRisk };
}

export async function ccepCommand(
  options: CcepOptions,
): Promise<{ code: number; data?: unknown }> {
  const {
    subcommand,
    projectRoot,
    output,
    command,
    userRequest,
    phase,
    role,
    input,
    contextPath,
    promptVersion = 'v1.0.0',
    view = 'full',
    recordTelemetry = false,
    executionId,
    taskId,
    contextStrategy,
    files,
    config,
    rest,
    panel,
    panelType,
    panelScope,
    panelRisk,
    preset,
  } = options;

  switch (subcommand) {
    case 'parse': {
      const parsed = parseWorkflowCommand(command);
      if (!parsed.ok) {
        return {
          code: 1,
          data: { success: false, command: 'ccep parse', errors: [parsed.error] },
        };
      }
      const envelope = parseCommand(parsed.command, userRequest ?? '', projectRoot);
      return {
        code: 0,
        data: { success: true, command: 'ccep parse', envelope },
      };
    }

    case 'profile': {
      const cmd = command ?? userRequest;
      const parsed = parseWorkflowCommand(cmd);
      if (!parsed.ok) {
        return {
          code: 1,
          data: { success: false, command: 'ccep profile', errors: [parsed.error] },
        };
      }
      const profile = loadWorkflowProfile(parsed.command, projectRoot);
      return {
        code: 0,
        data: { success: true, command: 'ccep profile', profile },
      };
    }

    case 'resolve': {
      const parsed = parseWorkflowCommand(command);
      if (!parsed.ok) {
        return {
          code: 1,
          data: { success: false, command: 'ccep resolve', errors: [parsed.error] },
        };
      }
      const profile = loadWorkflowProfile(parsed.command, projectRoot);
      const envelope = parseCommand(parsed.command, userRequest ?? '', projectRoot);
      const context = await resolveContext(envelope, profile, projectRoot);
      return {
        code: 0,
        data: { success: true, command: 'ccep resolve', context, phase },
      };
    }

    case 'compile': {
      if (!['prompt', 'layers', 'full'].includes(view)) {
        return {
          code: 1,
          data: {
            success: false,
            command: 'ccep compile',
            errors: [`Unknown compile view: ${view}`],
          },
        };
      }
      if (
        contextStrategy !== undefined &&
        !CONTEXT_STRATEGIES.includes(
          contextStrategy as (typeof CONTEXT_STRATEGIES)[number],
        )
      ) {
        return {
          code: 1,
          data: {
            success: false,
            command: 'ccep compile',
            errors: [
              `Invalid context strategy: ${contextStrategy}. Expected one of: ${CONTEXT_STRATEGIES.join(', ')}`,
            ],
          },
        };
      }

      const parsed = parseWorkflowCommand(command);
      if (!parsed.ok) {
        return {
          code: 1,
          data: { success: false, command: 'ccep compile', errors: [parsed.error] },
        };
      }

      const profile = loadWorkflowProfile(parsed.command, projectRoot);
      const phaseId = phase ?? profile.phases[0]?.id;
      if (!phaseId) {
        return {
          code: 1,
          data: { success: false, command: 'ccep compile', errors: ['Workflow has no phases'] },
        };
      }

      const resolvedPhase = resolveWorkflowPhase(profile, phaseId);
      if (!resolvedPhase) {
        return {
          code: 1,
          data: {
            success: false,
            command: 'ccep compile',
            errors: [`Unknown phase: ${phaseId}`],
          },
        };
      }

      const agentRole = role ?? resolvedPhase.role;
      let context;

      if (contextPath) {
        const content = await readContainedContext(projectRoot, contextPath);
        if (content === undefined) {
          return {
            code: 1,
            data: {
              success: false,
              command: 'ccep compile',
              errors: [containedContextError(contextPath)],
            },
          };
        }
        context = validateExecutionContext(parseJsonInput(content));
      } else {
        const envelope = parseCommand(parsed.command, userRequest ?? '', projectRoot);
        const scopeFiles = files?.split(',').map((f) => f.trim()).filter(Boolean) ?? [];
        context = await resolveContext(envelope, profile, projectRoot, { files: scopeFiles, role: agentRole });
        context = {
          ...context,
          currentPhase: phaseId,
          outputSchema: resolvedPhase.outputSchema,
        };
      }

      const blockedRules = context.scopedContext?.manifest.diagnostics.filter((d) => d.severity === 'blocking') ?? [];
      if (blockedRules.length > 0) {
        return {
          code: 1,
          data: {
            success: false,
            command: 'ccep compile',
            errors: blockedRules.map((d) => `${d.code}: ${d.message}`),
          },
        };
      }

      const compileStartedAt = Date.now();
      const compiled = compilePrompt({
        role: agentRole,
        phase: phaseId,
        context,
        promptVersion,
      });

      if (recordTelemetry) {
        const event = await appendEvent(projectRoot, {
          type: 'context.compiled',
          timestamp: new Date().toISOString(),
          payload: {
            workflow: parsed.command,
            phase: phaseId,
            agent: agentRole,
            executionId: executionId ?? 'unknown',
            taskId: taskId ?? 'unknown',
            contextStrategy: contextStrategy ?? 'unknown',
            promptVersion,
            view,
            source: 'compiler',
            success: true,
            provider: 'unknown',
            model: 'unknown',
            effort: 'unknown',
            sessionId: 'unknown',
            parentSessionId: 'unknown',
            requestedModel: 'unknown',
            effectiveModel: 'unknown',
            inputTokens: 'unknown',
            outputTokens: 'unknown',
            reasoningTokens: 'unknown',
            cacheReadTokens: 'unknown',
            cacheWriteTokens: 'unknown',
            cachedTokens: 'unknown',
            contextTokensEstimate: 'unknown',
            filesRead: 'unknown',
            uniqueFilesRead: 'unknown',
            repeatedFileReads: 'unknown',
            toolCalls: 'unknown',
            retries: 'unknown',
            compactions: 'unknown',
            modelSwitches: 'unknown',
            promptBytes: Buffer.byteLength(compiled.prompt, 'utf-8'),
            layerBytes: Object.fromEntries(
              compiled.layers.map((layer) => [
                layer.name,
                Buffer.byteLength(layer.content, 'utf-8'),
              ]),
            ),
            durationMs: Date.now() - compileStartedAt,
          },
        });
        if (!event.success) {
          return {
            code: 1,
            data: {
              success: false,
              command: 'ccep compile',
              errors: [`Could not record compile telemetry: ${event.error.message}`],
            },
          };
        }
      }

      const representation = view === 'prompt'
        ? { prompt: compiled.prompt }
        : view === 'layers'
          ? { layers: compiled.layers }
          : { layers: compiled.layers, prompt: compiled.prompt };

      return {
        code: 0,
        data: {
          success: true,
          command: 'ccep compile',
          phase: phaseId,
          role: agentRole,
          phaseRoles: resolvedPhase.roles,
          outputSchema: compiled.outputSchema,
          promptVersion,
          ...representation,
        },
      };
    }

    case 'bundle': {
      const parsed = parseWorkflowCommand(command);
      if (!parsed.ok) {
        return {
          code: 1,
          data: { success: false, command: 'ccep bundle', errors: [parsed.error] },
        };
      }

      const profile = loadWorkflowProfile(parsed.command, projectRoot);
      if (profile.phases.length === 0) {
        return {
          code: 1,
          data: { success: false, command: 'ccep bundle', errors: ['Workflow has no phases'] },
        };
      }

      const envelope = parseCommand(parsed.command, userRequest ?? '', projectRoot);
      const scopeFiles = files?.split(',').map((f) => f.trim()).filter(Boolean) ?? [];
      const baseContext = await resolveContext(envelope, profile, projectRoot, { files: scopeFiles, role: role ?? 'orchestrator' });

      const blockedRules = baseContext.scopedContext?.manifest.diagnostics.filter((d) => d.severity === 'blocking') ?? [];
      if (blockedRules.length > 0) {
        return {
          code: 1,
          data: {
            success: false,
            command: 'ccep bundle',
            errors: blockedRules.map((d) => `${d.code}: ${d.message}`),
          },
        };
      }

      const phases = profile.phases.map((phase) => {
        const resolved = resolveWorkflowPhase(profile, phase.id);
        const agentRole = role ?? resolved?.role ?? 'orchestrator';
        const compiled = compilePrompt({
          role: agentRole,
          phase: phase.id,
          context: {
            ...baseContext,
            currentPhase: phase.id,
            outputSchema: resolved?.outputSchema ?? 'agent-output',
          },
          promptVersion,
        });
        return {
          id: phase.id,
          role: agentRole,
          outputSchema: compiled.outputSchema,
          prompt: compiled.prompt,
        };
      });

      return {
        code: 0,
        data: {
          success: true,
          command: 'ccep bundle',
          profile,
          promptVersion,
          budgets: ITERATION_BUDGETS,
          phases,
        },
      };
    }

    case 'validate': {
      const parsed = parseWorkflowCommand(command);
      if (!parsed.ok) {
        return {
          code: 1,
          data: { success: false, command: 'ccep validate', errors: [parsed.error] },
        };
      }

      const profile = loadWorkflowProfile(parsed.command, projectRoot);
      const phaseId = phase ?? profile.phases[0]?.id;
      if (!phaseId) {
        return {
          code: 1,
          data: { success: false, command: 'ccep validate', errors: ['Workflow has no phases'] },
        };
      }

      const resolvedPhase = resolveWorkflowPhase(profile, phaseId);
      if (!resolvedPhase) {
        return {
          code: 1,
          data: {
            success: false,
            command: 'ccep validate',
            errors: [`Unknown phase: ${phaseId}`],
          },
        };
      }

      const agentRole = role ?? resolvedPhase.role;
      const payload = await readInputPayload(projectRoot, input, rest);
      if (!payload.ok) {
        return {
          code: 1,
          data: { success: false, command: 'ccep validate', errors: [payload.error] },
        };
      }

      if (profile.taskCard && CanonicalTaskCardSchema.safeParse(payload.data).success) {
        const issues = validateTaskCardForProfile(profile, payload.data);
        return {
          code: issues.length === 0 ? 0 : 1,
          data: {
            success: issues.length === 0,
            command: 'ccep validate',
            phase: phaseId,
            role: agentRole,
            schema: 'taskcard',
            valid: issues.length === 0,
            issues,
            errors: issues.map((issue) => issue.message),
          },
        };
      }

      const result = validateOutputForRole(
        agentRole,
        resolvedPhase.outputSchema,
        payload.data,
      );

      return {
        code: result.valid ? 0 : 1,
        data: {
          success: result.valid,
          command: 'ccep validate',
          phase: phaseId,
          role: agentRole,
          schema: result.schema,
          valid: result.valid,
          errors: result.errors,
          data: result.data,
        },
      };
    }

    case 'taskcard': {
      const parsed = parseWorkflowCommand(command);
      if (!parsed.ok) {
        return {
          code: 1,
          data: { success: false, command: 'ccep taskcard', errors: [parsed.error] },
        };
      }
      const profile = loadWorkflowProfile(parsed.command, projectRoot);
      if (!profile.taskCard) {
        return {
          code: 1,
          data: {
            success: false,
            command: 'ccep taskcard',
            errors: [`Workflow "${parsed.command}" does not declare a taskCard contract`],
          },
        };
      }
      const payload = await readInputPayload(projectRoot, input, rest);
      if (!payload.ok) {
        return {
          code: 1,
          data: { success: false, command: 'ccep taskcard', errors: [payload.error] },
        };
      }
      const issues = validateTaskCardForProfile(profile, payload.data);
      return {
        code: issues.length === 0 ? 0 : 1,
        data: {
          success: issues.length === 0,
          command: 'ccep taskcard',
          workflow: parsed.command,
          issues,
          errors: issues.map((issue) => issue.message),
        },
      };
    }

    case 'structure': {
      const request = (userRequest ?? '').trim();
      if (!request) {
        return {
          code: 1,
          data: {
            success: false,
            command: 'ccep structure',
            errors: ['Usage: ccep structure "<request>" [--scope <csv>] [--role <role>] [--type <type>]'],
          },
        };
      }
      const entries = (panelScope ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      const { structurePrompt } = await import('../core/ccep/prompt-structurer');
      const result = await structurePrompt(projectRoot, {
        request,
        scope: entries,
        role,
        type: panelType,
      });
      if (output === 'json') {
        return {
          code: 0,
          data: {
            success: true,
            command: 'ccep structure',
            card: result.card,
            envelope: result.envelope,
            warnings: result.warnings,
          },
        };
      }
      return {
        code: 0,
        data: { success: true, command: 'ccep structure', output: result.envelope },
      };
    }

    case 'context': {
      const entries = (panelScope ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      if (entries.length === 0) {
        return {
          code: 1,
          data: {
            success: false,
            command: 'ccep context',
            errors: ['Usage: ccep context --scope <csv paths>'],
          },
        };
      }
      const { resolveScopeFiles } = await import('../core/code-index/code-index');
      const { injectScopedContext } = await import('../core/context/context-injector');
      const resolved = await resolveScopeFiles(projectRoot, { in: entries });
      if (!resolved.success) {
        return {
          code: 1,
          data: { success: false, command: 'ccep context', errors: [resolved.error.message] },
        };
      }
      const payload = await injectScopedContext(projectRoot, {
        scopeFiles: resolved.data,
        mode: 'isolated',
      });
      if (output === 'json') {
        return { code: 0, data: { success: true, command: 'ccep context', ...payload } };
      }
      const lines = [
        `Scope: ${entries.join(', ')}`,
        `Files: ${payload.fileCount} (${payload.totalBytes} bytes${payload.truncated ? ', truncated' : ''})`,
        ...Object.keys(payload.files).map((file) => `  - ${file}`),
        ...payload.deferred.map((file) => `  ~ ${file} (deferred)`),
      ];
      return { code: 0, data: { success: true, command: 'ccep context', output: lines.join('\n') } };
    }

    case 'ballot': {
      const { castBallot, clearBallots, listBallots, tallyBallots } = await import(
        '../core/council/ballot-box'
      );
      const action = (userRequest ?? '').split(/\s+/).filter(Boolean)[0] ?? '';
      if (!['cast', 'tally', 'list', 'clear'].includes(action)) {
        return {
          code: 1,
          data: {
            success: false,
            command: 'ccep ballot',
            errors: ['Usage: ccep ballot <cast|tally|list|clear> [--input @ballot.json] [--config @config.json] [--preset <name>]'],
          },
        };
      }
      const ballotPreset = preset?.trim() ? preset.trim() : undefined;

      if (action === 'cast') {
        const payload = await readInputPayload(projectRoot, input, rest);
        if (!payload.ok) {
          return {
            code: 1,
            data: { success: false, command: 'ccep ballot cast', errors: [payload.error] },
          };
        }
        const casted = await castBallot(projectRoot, payload.data, ballotPreset);
        if (!casted.success) {
          return {
            code: 1,
            data: { success: false, command: 'ccep ballot cast', errors: [casted.error.message] },
          };
        }
        return {
          code: 0,
          data: { success: true, command: 'ccep ballot cast', preset: ballotPreset ?? 'default', ...casted.data },
        };
      }

      if (action === 'tally') {
        let tallyConfig: ConsensusConfig | undefined;
        if (config) {
          const configPayload = await readInputPayload(projectRoot, config);
          if (!configPayload.ok) {
            return {
              code: 1,
              data: {
                success: false,
                command: 'ccep ballot tally',
                errors: [`Invalid --config: ${configPayload.error}`],
              },
            };
          }
          const parsedConfig = ConsensusConfigSchema.safeParse(configPayload.data);
          if (!parsedConfig.success) {
            return {
              code: 1,
              data: {
                success: false,
                command: 'ccep ballot tally',
                errors: parsedConfig.error.issues.map(
                  (issue) => `${issue.path.join('.')}: ${issue.message}`,
                ),
              },
            };
          }
          tallyConfig = parsedConfig.data;
        }
        const result = await tallyBallots(projectRoot, tallyConfig, ballotPreset);
        if (!result.success) {
          return {
            code: 1,
            data: { success: false, command: 'ccep ballot tally', errors: [result.error.message] },
          };
        }
        return {
          code: consensusExitCode(result.data.status),
          data: {
            success: result.data.status === 'APPROVED',
            command: 'ccep ballot tally',
            preset: ballotPreset ?? 'default',
            verdict: result.data,
          },
        };
      }

      if (action === 'list') {
        const listed = await listBallots(projectRoot, ballotPreset);
        if (!listed.success) {
          return {
            code: 1,
            data: { success: false, command: 'ccep ballot list', errors: [listed.error.message] },
          };
        }
        return {
          code: 0,
          data: { success: true, command: 'ccep ballot list', preset: ballotPreset ?? 'default', ballots: listed.data, count: listed.data.length },
        };
      }

      const cleared = await clearBallots(projectRoot, ballotPreset);
      if (!cleared.success) {
        return {
          code: 1,
          data: { success: false, command: 'ccep ballot clear', errors: [cleared.error.message] },
        };
      }
      return {
        code: 0,
        data: { success: true, command: 'ccep ballot clear', preset: ballotPreset ?? 'default', ...cleared.data },
      };
    }

    case 'consensus': {
      let panelConfig: ConsensusConfig | undefined;
      if (panel) {
        const type = panelType ?? '';
        const scope = (panelScope ?? '')
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s.length > 0);
        const risk = resolvePanelRisk(panelRisk, type, scope);
        if (!risk.ok) {
          return {
            code: 1,
            data: { success: false, command: 'ccep consensus', errors: [risk.error] },
          };
        }
        panelConfig = selectCouncilPanel(defaultCouncilSpec(), { type, risk: risk.risk, scope });
        const hasBallots = (input ?? rest?.join(' ').trim() ?? '') !== '';
        if (!hasBallots) {
          return {
            code: 0,
            data: {
              success: true,
              command: 'ccep consensus',
              panel: panelConfig,
            },
          };
        }
      }

      const payload = await readInputPayload(projectRoot, input, rest);
      if (!payload.ok) {
        return {
          code: 1,
          data: { success: false, command: 'ccep consensus', errors: [payload.error] },
        };
      }

      const parsedBallots = parseConsensusPayload(payload.data);
      if (!parsedBallots.ok) {
        return {
          code: 1,
          data: { success: false, command: 'ccep consensus', errors: [parsedBallots.error] },
        };
      }

      let mergedConfig = panelConfig ?? parsedBallots.config;
      if (config) {
        const configPayload = await readInputPayload(projectRoot, config);
        if (!configPayload.ok) {
          return {
            code: 1,
            data: {
              success: false,
              command: 'ccep consensus',
              errors: [`Invalid --config: ${configPayload.error}`],
            },
          };
        }
        const parsedConfig = ConsensusConfigSchema.safeParse(configPayload.data);
        if (!parsedConfig.success) {
          return {
            code: 1,
            data: {
              success: false,
              command: 'ccep consensus',
              errors: parsedConfig.error.issues.map(
                (issue) => `${issue.path.join('.')}: ${issue.message}`,
              ),
            },
          };
        }
        mergedConfig = { ...mergedConfig, ...parsedConfig.data };
      }

      let currentCandidateHash: string | undefined;
      if (mergedConfig?.candidateHash !== undefined) {
        const { captureReceipt, collectReceiptPaths } = await import('../core/verification/rdd-receipt');
        const receipt = await captureReceipt(projectRoot, {
          taskId: 'council',
          phase: 'review',
          paths: await collectReceiptPaths(projectRoot),
          outcome: 'passed',
          coverage: 'project',
        });
        currentCandidateHash = receipt.manifestHash;
        mergedConfig = { ...mergedConfig, candidateHash: currentCandidateHash };
      }

      const verdict = councilConsensus(parsedBallots.verdicts, mergedConfig);
      return {
        code: consensusExitCode(verdict.status),
        data: {
          success: verdict.status === 'APPROVED',
          command: 'ccep consensus',
          candidateHash: currentCandidateHash,
          verdict,
        },
      };
    }

    case 'evaluate': {
      const parsed = parseWorkflowCommand(command);
      if (!parsed.ok) {
        return {
          code: 1,
          data: { success: false, command: 'ccep evaluate', errors: [parsed.error] },
        };
      }

      const payload = await readInputPayload(projectRoot, input, rest);
      if (!payload.ok) {
        return {
          code: 1,
          data: {
            success: false,
            command: 'ccep evaluate',
            errors: [
              payload.error.includes('Missing required')
                ? 'Missing required planner --input (JSON or @file) for ConfirmationGate evaluation'
                : payload.error,
            ],
          },
        };
      }

      let planner;
      try {
        planner = validatePlannerOutput(payload.data);
      } catch (err) {
        return {
          code: 1,
          data: {
            success: false,
            command: 'ccep evaluate',
            errors: [`Invalid planner output: ${String(err)}`],
          },
        };
      }

      let context;
      try {
        if (contextPath) {
          const content = await readContainedContext(projectRoot, contextPath);
          if (content === undefined) {
            throw new Error(containedContextError(contextPath));
          }
          context = validateExecutionContext(parseJsonInput(content));
        } else {
          const profile = loadWorkflowProfile(parsed.command, projectRoot);
          const envelope = parseCommand(parsed.command, userRequest ?? '', projectRoot);
          context = await resolveContext(envelope, profile, projectRoot);
        }
      } catch (err) {
        return {
          code: 1,
          data: {
            success: false,
            command: 'ccep evaluate',
            errors: [`Could not resolve execution context: ${String(err)}`],
          },
        };
      }

      const decision = evaluateConfirmationGate(context, planner);
      return {
        code: decision.stop ? 1 : 0,
        data: {
          success: !decision.stop,
          command: 'ccep evaluate',
          stop: decision.stop,
          decision,
        },
      };
    }

    default:
      return {
        code: 1,
        data: {
          success: false,
          command: 'ccep',
          errors: [
            `Unknown subcommand: ${subcommand}. Use: parse, profile, resolve, compile, validate, evaluate, consensus, taskcard`,
          ],
        },
      };
  }
}
