import { classifyRisk } from '../ccep/risk-classifier';
import { parseBacklogMarkdown } from '../openspec/backlog-parser';
import { validateBacklog } from '../openspec/backlog-validator';
import {
  GoalGraphSchema,
  type BacklogDocumentInput,
  type BacklogItemInput,
  type GoalGraphInput,
  type GoalTaskInput,
} from '../../validation/schemas';
import { err, ok, type Result } from '../../utils/result';

const GLOBAL_SECTION_RE = /^##\s+Global\s*$/i;
const H1_RE = /^#\s+(.*)$/;
const H2_RE = /^##\s+(.*)$/;
const H3_RE = /^###\s+(.*)$/;
const LIST_RE = /^\s*(?:[-*]|\d+[.)])\s+(.*)$/;
const KEY_VALUE_RE = /^(type|risk|depends|test)\s*:\s*(.+)$/i;
const FENCE_RE = /^```(.*)$/;

const GOAL_TYPES = ['feature', 'fix', 'refactor', 'test', 'docs'] as const;
const RISKS = ['low', 'medium', 'high'] as const;

export interface VerifyScript {
  readonly language: string;
  readonly body: string;
  readonly lines: readonly [number, number];
}

export interface TaskDraftMeta {
  readonly scopeIn: readonly string[];
  readonly scopeOut: readonly string[];
  readonly testCommand?: string;
  readonly scripts: readonly VerifyScript[];
}

export interface CoverageEntry {
  readonly section: string;
  readonly lines: readonly [number, number];
  readonly taskId: string | null;
  readonly ignoredLines: readonly number[];
}

export interface IntakeResult {
  readonly source: 'backlog' | 'markdown';
  readonly graph: GoalGraphInput;
  readonly coverage: readonly CoverageEntry[];
  readonly meta: Readonly<Record<string, TaskDraftMeta>>;
}

function slugify(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug.length > 0 ? slug : 'task';
}

function mapBacklogType(type: BacklogItemInput['type']): GoalTaskInput['type'] {
  switch (type) {
    case 'bug':
      return 'fix';
    case 'tech-debt':
    case 'refactor':
      return 'refactor';
    default:
      return 'feature';
  }
}

function splitScope(scope: string): string[] {
  return scope
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function backlogStatusToGoalStatus(
  status: BacklogItemInput['status']
): GoalTaskInput['status'] {
  switch (status) {
    case 'IN_PROGRESS':
      return 'in-progress';
    case 'BLOCKED':
      return 'blocked';
    default:
      return 'pending';
  }
}

function intakeFromBacklog(
  doc: BacklogDocumentInput,
  lines: readonly string[],
  objective: string
): Result<IntakeResult, Error> {
  const report = validateBacklog(doc);
  if (!report.valid) {
    const details = report.errors.map((e) => `${e.code}: ${e.message}`).join('; ');
    return err(new Error(`BACKLOG.md is invalid: ${details}`));
  }
  const items = doc.items.filter((item) => item.status !== 'DONE');
  if (items.length === 0) {
    return err(new Error('BACKLOG.md has no actionable items (all DONE or empty)'));
  }
  const ids = new Set(items.map((i) => i.id));
  const tasks: GoalTaskInput[] = [];
  const coverage: CoverageEntry[] = [];
  const meta: Record<string, TaskDraftMeta> = {};
  for (const item of items) {
    const type = mapBacklogType(item.type);
    const scopeIn = splitScope(item.scope);
    const lineIdx = lines.findIndex((l) => l.includes(item.id));
    tasks.push({
      id: item.id,
      title: item.title,
      type,
      risk: classifyRisk({
        type,
        targetFiles: scopeIn,
        signals: [item.type, item.scope, item.risks ?? '', item.description],
      }),
      priority: item.priority,
      status: backlogStatusToGoalStatus(item.status),
      depends_on: item.dependencies.filter((d) => ids.has(d)),
      acceptance_criteria: item.acceptanceCriteria,
      context_scope: 'isolated',
    });
    coverage.push({
      section: `BACKLOG.md:${item.id}`,
      lines: [lineIdx >= 0 ? lineIdx + 1 : 0, lineIdx >= 0 ? lineIdx + 1 : 0],
      taskId: item.id,
      ignoredLines: [],
    });
    meta[item.id] = {
      scopeIn,
      scopeOut: item.outOfScope ? [item.outOfScope] : [],
      scripts: [],
    };
  }
  const parsed = GoalGraphSchema.safeParse({
    objective,
    tasks,
    created_at: new Date().toISOString(),
  });
  if (!parsed.success) {
    return err(new Error(`Intake produced an invalid goal graph: ${parsed.error.message}`));
  }
  return ok({ source: 'backlog', graph: parsed.data, coverage, meta });
}

interface FreeTaskDraft {
  title: string;
  startLine: number;
  endLine: number;
  criteria: string[];
  scopeIn: string[];
  scopeOut: string[];
  type?: string;
  risk?: string;
  depends?: string;
  testCommand?: string;
  scripts: VerifyScript[];
  ignoredLines: number[];
}

function intakeFromMarkdown(
  lines: readonly string[],
  sourceName: string
): Result<IntakeResult, Error> {
  let objective: string | null = null;
  const drafts: FreeTaskDraft[] = [];
  let current: FreeTaskDraft | null = null;
  let subsection: string | null = null;
  let fence: { language: string; start: number; body: string[] } | null = null;
  const topIgnored: number[] = [];

  const closeFence = (endLine: number): void => {
    if (!fence) return;
    const script: VerifyScript = {
      language: fence.language,
      body: fence.body.join('\n').trim(),
      lines: [fence.start, endLine],
    };
    if (current) current.scripts.push(script);
    fence = null;
  };

  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const line = raw.trimEnd();
    const fenceMatch = FENCE_RE.exec(line.trim());
    if (fenceMatch) {
      if (fence) closeFence(lineNo);
      else fence = { language: fenceMatch[1].trim(), start: lineNo, body: [] };
      return;
    }
    if (fence) {
      fence.body.push(raw);
      return;
    }
    if (line.trim() === '') return;
    const h1 = H1_RE.exec(line);
    if (h1 && !line.startsWith('##')) {
      if (objective === null) objective = h1[1].trim();
      else if (current) current.ignoredLines.push(lineNo);
      else topIgnored.push(lineNo);
      return;
    }
    const h2 = H2_RE.exec(line);
    if (h2) {
      if (current) current.endLine = lineNo - 1;
      current = {
        title: h2[1].trim(),
        startLine: lineNo,
        endLine: lines.length,
        criteria: [],
        scopeIn: [],
        scopeOut: [],
        scripts: [],
        ignoredLines: [],
      };
      drafts.push(current);
      subsection = null;
      return;
    }
    const h3 = H3_RE.exec(line);
    if (h3) {
      subsection = h3[1].trim().toLowerCase();
      return;
    }
    if (!current) {
      topIgnored.push(lineNo);
      return;
    }
    const kv = KEY_VALUE_RE.exec(line.trim());
    if (kv) {
      const key = kv[1].toLowerCase();
      const value = kv[2].trim();
      if (key === 'type') current.type = value;
      else if (key === 'risk') current.risk = value;
      else if (key === 'depends') current.depends = value;
      else if (key === 'test') current.testCommand = value;
      return;
    }
    const list = LIST_RE.exec(line);
    if (list) {
      const item = list[1].trim();
      if (subsection === 'scope') current.scopeIn.push(item);
      else if (subsection === 'out of scope' || subsection === 'out-of-scope') {
        current.scopeOut.push(item);
      } else current.criteria.push(item);
      return;
    }
    current.ignoredLines.push(lineNo);
  });
  if (fence) closeFence(lines.length);

  if (objective === null || objective === '') {
    return err(
      new Error(`${sourceName} needs a "# <objective>" heading to plan from`)
    );
  }
  if (drafts.length === 0) {
    return err(
      new Error(`${sourceName} needs at least one "## <task>" section to plan from`)
    );
  }

  const usedIds = new Set<string>();
  const tasks: GoalTaskInput[] = [];
  const coverage: CoverageEntry[] = [];
  const meta: Record<string, TaskDraftMeta> = {};
  const byTitle = new Map(drafts.map((d) => [d.title.toLowerCase(), d]));
  const draftIds = new Map<FreeTaskDraft, string>();
  drafts.forEach((draft, i) => {
    let id = `build-${String(i + 1).padStart(2, '0')}-${slugify(draft.title)}`;
    let suffix = 2;
    while (usedIds.has(id)) id = `build-${String(i + 1).padStart(2, '0')}-${slugify(draft.title)}-${suffix++}`;
    usedIds.add(id);
    draftIds.set(draft, id);
  });

  for (let i = 0; i < drafts.length; i++) {
    const draft = drafts[i];
    const id = draftIds.get(draft) as string;
    if (draft.criteria.length === 0) {
      return err(
        new Error(
          `Section "## ${draft.title}" (line ${draft.startLine}) has no acceptance criteria: add at least one list item`
        )
      );
    }
    const type = (draft.type ?? 'feature').toLowerCase();
    if (!(GOAL_TYPES as readonly string[]).includes(type)) {
      return err(
        new Error(
          `Section "## ${draft.title}" declares unknown type "${draft.type}": use ${GOAL_TYPES.join(', ')}`
        )
      );
    }
    const riskRaw = draft.risk?.toLowerCase();
    if (riskRaw !== undefined && !(RISKS as readonly string[]).includes(riskRaw)) {
      return err(
        new Error(
          `Section "## ${draft.title}" declares unknown risk "${draft.risk}": use ${RISKS.join(', ')}`
        )
      );
    }
    let dependsOn: string[];
    if (draft.depends === undefined) {
      dependsOn = i === 0 ? [] : [draftIds.get(drafts[i - 1]) as string];
    } else if (draft.depends.toLowerCase() === 'none') {
      dependsOn = [];
    } else {
      dependsOn = [];
      for (const part of draft.depends.split(',')) {
        const ref = part.trim().toLowerCase();
        if (!ref) continue;
        const target =
          byTitle.get(ref) ?? drafts.find((d) => draftIds.get(d) === ref);
        if (!target) {
          return err(
            new Error(
              `Section "## ${draft.title}" depends on unknown task "${part.trim()}": reference a "##" title or id`
            )
          );
        }
        dependsOn.push(draftIds.get(target) as string);
      }
    }
    const taskType = type as GoalTaskInput['type'];
    tasks.push({
      id,
      title: draft.title,
      type: taskType,
      risk: (riskRaw as GoalTaskInput['risk'] | undefined) ??
        classifyRisk({
          type: taskType,
          targetFiles: [...draft.scopeIn],
          signals: [draft.title, draft.criteria.join(' ')],
        }),
      status: 'pending',
      depends_on: dependsOn,
      acceptance_criteria: [...draft.criteria],
      context_scope: 'isolated',
    });
    coverage.push({
      section: `## ${draft.title}`,
      lines: [draft.startLine, draft.endLine],
      taskId: id,
      ignoredLines: [...draft.ignoredLines],
    });
    meta[id] = {
      scopeIn: [...draft.scopeIn],
      scopeOut: [...draft.scopeOut],
      ...(draft.testCommand ? { testCommand: draft.testCommand } : {}),
      scripts: draft.scripts.map((s) => ({ ...s, lines: [...s.lines] as [number, number] })),
    };
  }
  if (topIgnored.length > 0) {
    coverage.push({
      section: '(before first task)',
      lines: [1, drafts[0].startLine - 1],
      taskId: null,
      ignoredLines: [...topIgnored],
    });
  }

  const parsed = GoalGraphSchema.safeParse({
    objective,
    tasks,
    created_at: new Date().toISOString(),
  });
  if (!parsed.success) {
    return err(new Error(`Intake produced an invalid goal graph: ${parsed.error.message}`));
  }
  return ok({ source: 'markdown', graph: parsed.data, coverage, meta });
}

/**
 * Plan a goal graph from a markdown document.
 *
 * A document containing a `## Global` section takes the strict BACKLOG.md
 * path (parse + validate, fail closed). Anything else uses the free-markdown
 * mapping: `#` objective, `##` tasks, list items as acceptance criteria,
 * `Type:`/`Risk:`/`Depends:`/`Test:` lines, `### Scope` lists, and fenced
 * blocks recorded as verification scripts (never executed here).
 */
export function planFromMarkdown(
  content: string,
  sourceName: string
): Result<IntakeResult, Error> {
  const lines = content.split('\n');
  if (lines.some((l) => GLOBAL_SECTION_RE.test(l))) {
    const parsed = parseBacklogMarkdown(content);
    if (!parsed.success) return err(parsed.error);
    const objectiveLine = lines.find((l) => {
      const m = H1_RE.exec(l);
      return m !== null && !l.startsWith('##') && m[1].trim() !== '';
    });
    const h1 =
      objectiveLine !== undefined
        ? (H1_RE.exec(objectiveLine) as RegExpExecArray)[1].trim()
        : '';
    const objective = h1 !== '' ? h1 : parsed.data.global.product;
    return intakeFromBacklog(parsed.data, lines, objective);
  }
  return intakeFromMarkdown(lines, sourceName);
}
