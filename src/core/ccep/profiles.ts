import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import {
  validateWorkflowProfile,
  type WorkflowCommandInput,
  type WorkflowProfileInput,
} from '../../validation/schemas';
import { COUNCIL_FALLBACK_PROFILE } from './council-fallback.generated';

const baseGate = { stopOnHighRisk: true, stopOnQuestions: true };

/**
 * Mirror of the canonical council workflow (`workflows/council.yml`, same
 * directory as this file). The YAML is the single source of truth; this
 * entry live-reads it so the two can never drift in the repo.
 *
 * The packaged `node` bundle does not ship the YAML asset, so when the file
 * is absent (ENOENT only — parse/validation errors still throw) the
 * generated fallback below is used. That copy is generated from
 * `council.yml` by renderAll() — never hand-synced (Q3).
 */

function loadCouncilMirror(): WorkflowProfileInput {
  try {
    const raw = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'workflows', 'council.yml'),
      'utf-8',
    );
    return validateWorkflowProfile(parseYaml(raw));
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error;
    return COUNCIL_FALLBACK_PROFILE;
  }
}

const councilMirror = loadCouncilMirror();

export const WORKFLOW_PROFILES: Record<WorkflowCommandInput, WorkflowProfileInput> = {
  feature: {
    id: 'feature',
    version: 1,
    command: 'feature',
    taskCard: {
      type: 'feature',
      requiredFields: ['title', 'type', 'risk', 'scope', 'context', 'acceptanceCriteria'],
    },
    phases: [
      { id: 'wayfinding', agent: 'repo-explorer', outputSchema: 'agent-output' },
      { id: 'intake', agent: 'task-coach', outputSchema: 'planner-output', stopGate: 'confirmation' },
      { id: 'design', agent: 'architect', outputSchema: 'technical-plan', stopGate: 'approval' },
      { id: 'test', agent: 'tester', dependsOn: ['design'] },
      { id: 'implement', agent: 'implementer', dependsOn: ['test'] },
      { id: 'review', agent: 'reviewer' },
      { id: 'docs', agent: 'docs', parallelWith: ['review'] },
    ],
    routing: { default: ['wayfinding', 'intake', 'design', 'test', 'implement', 'review', 'docs'] },
    confirmationGate: baseGate,
  },
  fix: {
    id: 'fix',
    version: 1,
    command: 'fix',
    taskCard: {
      type: 'fix',
      requiredFields: [
        'actualBehavior',
        'expectedBehavior',
        'reproductionSteps',
        'risk',
        'scope',
      ],
    },
    phases: [
      { id: 'wayfinding', agent: 'repo-explorer', outputSchema: 'agent-output' },
      { id: 'intake', agent: 'task-coach', outputSchema: 'fix-intake-output', stopGate: 'confirmation' },
      { id: 'test', agent: 'tester' },
      { id: 'implement', agent: 'implementer', dependsOn: ['test'] },
      { id: 'review', agent: 'reviewer' },
    ],
    routing: {
      default: ['wayfinding', 'intake', 'test', 'implement'],
      riskRules: [
        { when: { risk: 'low' }, then: ['wayfinding', 'test', 'implement'] },
        { when: { risk: ['medium', 'high'] }, then: ['wayfinding', 'test', 'implement', 'review'] },
      ],
    },
    confirmationGate: baseGate,
  },
  refactor: {
    id: 'refactor',
    version: 1,
    command: 'refactor',
    taskCard: {
      type: 'refactor',
      requiredFields: ['title', 'risk', 'scope', 'acceptanceCriteria'],
    },
    phases: [
      { id: 'intake', agent: 'task-coach', outputSchema: 'planner-output' },
      { id: 'design', agent: 'architect', outputSchema: 'technical-plan' },
      { id: 'implement', agent: 'implementer' },
      { id: 'audit', agent: 'complexity-auditor', outputSchema: 'complexity-audit' },
      { id: 'review', agent: 'reviewer' },
    ],
    routing: { default: ['intake', 'design', 'implement', 'audit', 'review'] },
    confirmationGate: baseGate,
  },
  review: {
    id: 'review',
    version: 1,
    command: 'review',
    intakeSchema: 'review-target',
    phases: [
      { id: 'diff-collection', agent: 'reviewer', type: 'diff' },
      { id: 'review', agent: 'reviewer', outputSchema: 'review-report' },
    ],
    routing: { default: ['diff-collection', 'review'] },
    confirmationGate: { stopOnHighRisk: false, stopOnQuestions: false },
  },
  'test-plan': {
    id: 'test-plan',
    version: 1,
    command: 'test-plan',
    taskCard: { type: 'test', requiredFields: ['scope', 'acceptanceCriteria'] },
    phases: [
      { id: 'intake', agent: 'task-coach', outputSchema: 'planner-output' },
      { id: 'plan', agent: 'tester', outputSchema: 'test-plan' },
    ],
    routing: { default: ['intake', 'plan'] },
    confirmationGate: baseGate,
  },
  'tdd-cycle': {
    id: 'tdd-cycle',
    version: 1,
    command: 'tdd-cycle',
    taskCard: { type: 'test', requiredFields: ['scope', 'acceptanceCriteria'] },
    phases: [
      { id: 'test', agent: 'tester', requires: 'red-state' },
      { id: 'implement', agent: 'implementer', requires: 'green-state' },
      { id: 'refactor', agent: 'implementer', requires: 'refactor-state' },
    ],
    routing: { default: ['test', 'implement', 'refactor'] },
    confirmationGate: { stopOnHighRisk: false, stopOnQuestions: true },
  },
  'spec-mutation': {
    id: 'spec-mutation',
    version: 1,
    command: 'spec-mutation',
    taskCard: {
      type: 'feature',
      requiredFields: ['title', 'type', 'risk', 'scope', 'context', 'acceptanceCriteria'],
    },
    phases: [
      { id: 'refine', agent: 'task-coach', outputSchema: 'planner-output', stopGate: 'confirmation' },
      { id: 'spec', agent: 'contract-builder', outputSchema: 'api-contract', stopGate: 'approval' },
      { id: 'test', agent: 'tester', dependsOn: ['spec'], requires: 'red-state' },
      { id: 'implement', agent: 'implementer', dependsOn: ['test'], requires: 'green-state' },
      { id: 'judge', agent: 'reviewer', outputSchema: 'review-report', dependsOn: ['implement'] },
      { id: 'mutation', agent: 'tester', dependsOn: ['judge'] },
      { id: 'review', agent: 'reviewer', dependsOn: ['mutation'] },
    ],
    routing: {
      default: ['refine', 'spec', 'test', 'implement', 'judge', 'mutation', 'review'],
    },
    confirmationGate: baseGate,
  },
  'api-contract': {
    id: 'api-contract',
    version: 1,
    command: 'api-contract',
    taskCard: { type: 'feature', requiredFields: ['scope', 'acceptanceCriteria'] },
    phases: [
      { id: 'contract', agent: 'contract-builder', outputSchema: 'api-contract' },
      { id: 'design', agent: 'architect', outputSchema: 'technical-plan' },
    ],
    routing: { default: ['contract', 'design'] },
    confirmationGate: baseGate,
  },
  'db-migration': {
    id: 'db-migration',
    version: 1,
    command: 'db-migration',
    taskCard: { type: 'feature', requiredFields: ['scope', 'risk', 'acceptanceCriteria'] },
    phases: [
      { id: 'design', agent: 'architect', outputSchema: 'technical-plan' },
      { id: 'test', agent: 'tester' },
      { id: 'implement', agent: 'implementer', dependsOn: ['test'] },
      { id: 'review', agent: 'reviewer' },
    ],
    routing: { default: ['design', 'test', 'implement', 'review'] },
    confirmationGate: baseGate,
  },
  pagespeed: {
    id: 'pagespeed',
    version: 1,
    command: 'pagespeed',
    intakeSchema: 'pagespeed-url',
    phases: [
      { id: 'psi-fetch', agent: 'repo-explorer', type: 'external' },
      { id: 'report', agent: 'docs', outputSchema: 'pagespeed-report' },
    ],
    routing: { default: ['psi-fetch', 'report'] },
    confirmationGate: { stopOnHighRisk: false, stopOnQuestions: false },
  },
  openspec: {
    id: 'openspec',
    version: 1,
    command: 'openspec',
    intakeSchema: 'openspec-backlog-item',
    phases: [
      { id: 'validate-backlog', agent: 'orchestrator', type: 'cli-gate' },
      { id: 'discover', agent: 'repo-explorer' },
      { id: 'design', agent: 'architect' },
      { id: 'analyze', agent: 'orchestrator', type: 'cli-gate' },
      { id: 'test', agent: 'tester' },
      { id: 'implement', agent: 'implementer', dependsOn: ['test'] },
      { id: 'review', agent: 'reviewer' },
    ],
    routing: { default: ['validate-backlog', 'discover', 'design', 'analyze', 'test', 'implement', 'review'] },
    confirmationGate: baseGate,
  },
  odd: {
    id: 'odd',
    version: 1,
    command: 'odd',
    taskCard: {
      type: 'feature',
      requiredFields: ['title', 'type', 'risk', 'scope', 'context', 'acceptanceCriteria'],
    },
    phases: [
      { id: 'wayfinding', agent: 'repo-explorer', outputSchema: 'agent-output' },
      { id: 'intake', agent: 'task-coach', outputSchema: 'planner-output', stopGate: 'confirmation' },
      { id: 'ledger', agent: 'orchestrator', type: 'cli-gate' },
      { id: 'test', agent: 'tester', dependsOn: ['intake'] },
      { id: 'implement', agent: 'implementer', dependsOn: ['test'] },
      { id: 'review', agent: 'reviewer' },
    ],
    routing: { default: ['wayfinding', 'intake', 'ledger', 'test', 'implement', 'review'] },
    confirmationGate: baseGate,
  },
  backlog: {
    id: 'backlog',
    version: 1,
    command: 'backlog',
    taskCard: {
      type: 'feature',
      requiredFields: ['title', 'type', 'risk', 'scope', 'context', 'acceptanceCriteria'],
    },
    phases: [
      { id: 'wayfinding', agent: 'repo-explorer', outputSchema: 'agent-output' },
      { id: 'intake', agent: 'task-coach', outputSchema: 'planner-output', stopGate: 'confirmation' },
      { id: 'write-backlog', agent: 'docs' },
      { id: 'validate-backlog', agent: 'orchestrator', type: 'cli-gate' },
      { id: 'plan-changes', agent: 'orchestrator', type: 'cli-gate' },
    ],
    routing: { default: ['wayfinding', 'intake', 'write-backlog', 'validate-backlog', 'plan-changes'] },
    confirmationGate: baseGate,
  },
  scorecard: {
    id: 'scorecard',
    version: 1,
    command: 'scorecard',
    intakeSchema: 'scorecard-task-id',
    phases: [
      { id: 'analyze', agent: 'orchestrator', type: 'cli-gate' },
      { id: 'create', agent: 'orchestrator', type: 'cli-gate' },
      { id: 'evaluate', agent: 'reviewer', outputSchema: 'scorecard-record' },
    ],
    routing: { default: ['analyze', 'create', 'evaluate'] },
    confirmationGate: { stopOnHighRisk: false, stopOnQuestions: false },
  },
  council: councilMirror,
  iterative: {
    id: 'iterative',
    version: 1,
    command: 'iterative',
    taskCard: {
      type: 'feature',
      requiredFields: ['title', 'type', 'risk', 'scope', 'context', 'acceptanceCriteria'],
    },
    phases: [
      { id: 'wayfinding', agent: 'repo-explorer', outputSchema: 'agent-output' },
      { id: 'intake', agent: 'task-coach', outputSchema: 'planner-output', stopGate: 'confirmation' },
      { id: 'contract', agent: 'contract-builder', outputSchema: 'api-contract' },
      { id: 'design', agent: 'architect', outputSchema: 'technical-plan', stopGate: 'approval' },
      { id: 'test', agent: 'tester', dependsOn: ['design'] },
      { id: 'implement', agent: 'implementer', dependsOn: ['test'] },
      { id: 'council-review', skill: 'council', outputSchema: 'council-verdict' },
      { id: 'docs', agent: 'docs' },
    ],
    routing: {
      default: [
        'wayfinding',
        'intake',
        'contract',
        'design',
        'test',
        'implement',
        'council-review',
        'docs',
      ],
    },
    confirmationGate: baseGate,
  },
  explore: {
    id: 'explore',
    version: 1,
    command: 'explore',
    intakeSchema: 'explore-query',
    phases: [
      { id: 'map', agent: 'repo-explorer', outputSchema: 'agent-output' },
      { id: 'suggest-next', agent: 'orchestrator', outputSchema: 'agent-output' },
    ],
    routing: { default: ['map', 'suggest-next'] },
    confirmationGate: { stopOnHighRisk: false, stopOnQuestions: false },
  },
  plan: {
    id: 'plan',
    version: 1,
    command: 'plan',
    intakeSchema: 'plan-query',
    phases: [
      { id: 'investigate', agent: 'repo-explorer', outputSchema: 'agent-output' },
      { id: 'clarify', agent: 'task-coach', outputSchema: 'planner-output' },
      { id: 'draft', agent: 'architect', outputSchema: 'agent-output' },
    ],
    routing: { default: ['investigate', 'clarify', 'draft'] },
    confirmationGate: { stopOnHighRisk: false, stopOnQuestions: true },
  },
  triage: {
    id: 'triage',
    version: 1,
    command: 'triage',
    taskCard: {
      type: 'feature',
      requiredFields: ['title', 'type', 'risk', 'scope'],
    },
    phases: [
      { id: 'classify', agent: 'task-coach', outputSchema: 'planner-output', stopGate: 'confirmation' },
    ],
    routing: { default: ['classify'] },
    confirmationGate: baseGate,
  },
  prototype: {
    id: 'prototype',
    version: 1,
    command: 'prototype',
    taskCard: {
      type: 'feature',
      requiredFields: ['title', 'scope', 'acceptanceCriteria'],
    },
    phases: [
      { id: 'bounds', agent: 'architect', outputSchema: 'technical-plan', stopGate: 'approval' },
      { id: 'spike', agent: 'implementer' },
    ],
    routing: { default: ['bounds', 'spike'] },
    confirmationGate: baseGate,
  },
  handoff: {
    id: 'handoff',
    version: 1,
    command: 'handoff',
    intakeSchema: 'handoff-session',
    phases: [
      { id: 'compact', agent: 'docs', outputSchema: 'agent-output' },
    ],
    routing: { default: ['compact'] },
    confirmationGate: { stopOnHighRisk: true, stopOnQuestions: true },
  },
  clarify: {
    id: 'clarify',
    version: 1,
    command: 'clarify',
    intakeSchema: 'clarify-deliverable',
    phases: [
      { id: 're-explain', agent: 'task-coach', outputSchema: 'planner-output' },
    ],
    routing: { default: ['re-explain'] },
    confirmationGate: { stopOnHighRisk: false, stopOnQuestions: true },
  },
  security: {
    id: 'security',
    version: 1,
    command: 'security',
    taskCard: {
      type: 'fix',
      requiredFields: ['domain', 'authorization', 'risk', 'scope'],
    },
    phases: [
      { id: 'wayfinding', agent: 'repo-explorer', outputSchema: 'agent-output' },
      { id: 'intake', agent: 'task-coach', outputSchema: 'planner-output', stopGate: 'confirmation' },
      { id: 'design', agent: 'architect', stopGate: 'approval' },
      { id: 'test', agent: 'tester' },
      { id: 'implement', agent: 'implementer', dependsOn: ['test'] },
      { id: 'review', agent: 'reviewer' },
    ],
    routing: {
      default: ['wayfinding', 'intake', 'test', 'implement'],
      riskRules: [
        { when: { risk: 'low' }, then: ['wayfinding', 'intake', 'test', 'implement'] },
        {
          when: { risk: ['medium', 'high'] },
          then: ['wayfinding', 'intake', 'design', 'test', 'implement', 'review'],
        },
      ],
    },
    confirmationGate: baseGate,
  },
  'code-secure': {
    id: 'code-secure',
    version: 1,
    command: 'code-secure',
    intakeSchema: 'review-target',
    phases: [
      { id: 'patterns', agent: 'repo-explorer', outputSchema: 'agent-output' },
      { id: 'diff-review', agent: 'security-reviewer', outputSchema: 'review-report' },
      { id: 'flow-tests', agent: 'tester', outputSchema: 'test-plan' },
    ],
    routing: { default: ['patterns', 'diff-review', 'flow-tests'] },
    confirmationGate: { stopOnHighRisk: false, stopOnQuestions: false },
  },
  build: {
    id: 'build',
    version: 1,
    command: 'build',
    taskCard: {
      type: 'feature',
      requiredFields: ['title', 'type', 'risk', 'scope', 'context', 'acceptanceCriteria'],
    },
    phases: [
      { id: 'wayfinding', agent: 'repo-explorer', outputSchema: 'agent-output' },
      { id: 'intake', agent: 'task-coach', outputSchema: 'planner-output', stopGate: 'confirmation' },
      { id: 'decompose', agent: 'orchestrator', type: 'cli-gate' },
      { id: 'test', agent: 'tester', dependsOn: ['intake'] },
      { id: 'implement', agent: 'implementer', dependsOn: ['test'] },
      { id: 'verify', agent: 'orchestrator', type: 'cli-gate', dependsOn: ['implement'] },
      { id: 'review', agent: 'reviewer' },
    ],
    routing: { default: ['wayfinding', 'intake', 'decompose', 'test', 'implement', 'verify', 'review'] },
    confirmationGate: baseGate,
  },
};
