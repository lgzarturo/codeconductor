import { stringify } from 'smol-toml';
import type { GeneratedFile } from '../../core/generation/generated-file';
import {
  checklistFor,
  responsibilitiesFor,
  vetoNoteFor,
  yamlString,
} from '../../domain/council/council-agent';
import type { CouncilSpec } from '../../domain/council/council-spec';
import { loadCodexModels } from './codex-agent-generator';

/**
 * Generate Codex council files
 */
export function generateCodexFiles(spec: CouncilSpec): GeneratedFile[] {
  const files: GeneratedFile[] = [];

  // Generate config
  files.push({
    path: '.codex/config.toml',
    content: generateCodexConfig(spec),
    overwrite: false,
    mergeExisting: (existing) => mergeCodexCouncilConfig(existing, spec),
  });

  // Generate agents as TOML
  for (const agent of spec.agents) {
    files.push({
      path: `.codex/agents/council_${agent.id}.toml`,
      content: generateCodexAgent(agent),
      overwrite: true,
      // Existing council definitions may be personalized; native preset roles
      // have separate ownership/hash checks for managed updates.
      mergeExisting: (existing) => existing,
    });
  }

  // Generate skills
  files.push({
    path: '.agents/skills/council/SKILL.md',
    content: generateCodexSkill(spec),
    overwrite: true,
  });

  return files;
}

function agentTable(agent: CouncilSpec['agents'][number]): string {
  const focusAreas = agent.focus.join(', ');
  return '\n' + stringify({ agents: { [agent.id]: {
    description: `${agent.role} council agent. Focus: ${focusAreas}. Context: ${agent.context}. Model hint: ${agent.modelHint}.`,
    config_file: `agents/council_${agent.id}.toml`,
    nickname_candidates: [agent.role, `Council ${agent.role}`],
  } } });
}

/**
 * Append council `[agents.<id>]` tables missing from an existing config.toml.
 * Existing content, including user edits and preset settings, is kept as-is.
 */
export function mergeCodexCouncilConfig(existing: string, spec: CouncilSpec): string {
  const missing = spec.agents.filter(
    (agent) => !existing.split('\n').some((line) => line.trim() === `[agents.${agent.id}]`)
  );
  if (missing.length === 0) return existing;
  return `${existing.trimEnd()}\n${missing.map(agentTable).join('\n')}\n`;
}

function generateCodexConfig(spec: CouncilSpec): string {
  const agentTables = spec.agents.map(agentTable).join('\n');

  return `# Codex Council Configuration

model = "${loadCodexModels().agents.orchestrator.codex}"
model_reasoning_effort = "medium"
${agentTables}
`;
}

function generateCodexAgent(agent: {
  id: string;
  role: string;
  context: string;
  modelHint: string;
  focus: readonly string[];
}): string {
  const focusAreas = agent.focus.join(', ');
  const responsibilities = responsibilitiesFor(agent.id).join('; ');
  const checklist = checklistFor(agent.id).join('; ');
  const veto = vetoNoteFor(agent.id);
  const vetoSentence = veto ? ` ${veto}` : '';
  const modelRoleByHint = {
    'strong-reasoning': 'architect',
    'security-reasoning': 'security-reviewer',
    balanced: 'task-coach',
    'practical-coding': 'implementer',
    analytical: 'complexity-auditor',
    adversarial: 'devil',
  } as const;
  const modelRole = modelRoleByHint[agent.modelHint as keyof typeof modelRoleByHint];
  if (!modelRole) throw new Error(`Unsupported Codex council model hint: ${agent.modelHint}`);
  return stringify({
    model: loadCodexModels().agents[modelRole].codex,
    model_reasoning_effort: 'medium',
    name: agent.role,
    description: `${agent.role} council agent. Focus: ${focusAreas}. Context: ${agent.context}. Model hint: ${agent.modelHint}.`,
    nickname_candidates: [agent.role, `Council ${agent.role}`],
    developer_instructions: `You are the ${agent.role} council agent. Your focus areas are: ${focusAreas}. Context: ${agent.context}. Apply ${agent.modelHint} reasoning to your analysis. Responsibilities: ${responsibilities}. Review checklist: ${checklist}.${vetoSentence} Categorize findings as CRITICAL (blocks the verdict), WARNING, or SUGGESTION. Do not edit repository files. Permissions are inherited from the parent session.`,
  });
}

function generateCodexSkill(spec: CouncilSpec): string {
  return `---
name: council
description: ${yamlString(spec.description)}
version: ${spec.version}
---

# Council Skill

> Redirect — this stub carries no roster. Canonical sources:
> roster \`src/presets/council/council.yml\`, role content \`ROLE_PROFILES\`
> in \`src/domain/council/council-agent.ts\`, workflow
> \`src/core/ccep/workflows/council.yml\`.
`;
}
