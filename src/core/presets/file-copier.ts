import { lstat, mkdir, readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import {
  getLanguageInstruction,
  LOCALE_PLACEHOLDER,
  COMMIT_STYLE,
  COMMIT_WORKFLOW,
  type SupportedLocale,
} from '../i18n/language-instructions';
import type {
  InstallManifest,
  InstallStrategy,
  ManifestEntry,
  ModelConfig,
} from '../../validation/schemas';
import {
  MANAGED_BEGIN_MARKER,
  MANAGED_END_MARKER,
  mergeManagedBlock,
} from '../filesystem/safe-merger';
import { writeContainedFile } from '../filesystem/path-containment';
import { detectComplementaryTools } from './complementary-detector';
import { inspectLegacyCodexSkills, retireLegacyCodexSkills, codexDestinationConflict, legacyRootConflict } from './codex-migration';
import { rewriteClaudeHookCommandsForGlobal, rewriteClaudeHookCommandsForProject } from './hook-command-paths';

export type FileAction = 'written' | 'appended' | 'merged' | 'skipped' | 'error';

/**
 * Destinations that dogfooding this repo must keep when `install preset`
 * overwrites `.cursor/commands` and `.cursor/skills`. These files are not in
 * consumer presets; skipping them (including under `--force`) preserves
 * maintainer-only skills.
 */
const MAINTAINER_RESERVED_EXACT: ReadonlySet<string> = new Set([
  '.cursor/commands/cc-self-review.md',
  '.cursor/commands/cc/self-review.md',
  '.cursor/commands/cc-update-preset-models.md',
  '.cursor/commands/cc/update-preset-models.md',
]);

const MAINTAINER_RESERVED_PREFIXES: ReadonlyArray<string> = [
  '.cursor/skills/cc-self-review/',
  '.cursor/skills/cc-update-preset-models/',
];

export function isMaintainerReservedDest(baseDir: string, destPath: string): boolean {
  const rel = relative(baseDir, destPath).replace(/\\/g, '/');
  if (MAINTAINER_RESERVED_EXACT.has(rel)) return true;
  return MAINTAINER_RESERVED_PREFIXES.some(
    (prefix) => rel === prefix.slice(0, -1) || rel.startsWith(prefix)
  );
}

export interface FileCopyResult {
  src: string;
  dest: string;
  action: FileAction;
  dryRun?: boolean;
  error?: string;
  warnings?: string[];
  /**
   * Final content decided for this destination (post-render, post-merge).
   * Present on written/appended/merged results so verify passes can reuse it
   * instead of re-reading the file from disk.
   */
  renderedContent?: string;
}

export async function listFilesRecursive(dir: string, base = dir): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFilesRecursive(full, base)));
    } else {
      files.push(relative(base, full));
    }
  }
  // readdir order is filesystem-dependent; sort so installs are reproducible.
  return files.sort();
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
 * Resolve the effective base directory and manifest entry for a global agy
 * install. Antigravity CLI's real settings.json lives one level above the
 * shared `~/.gemini/config` tree (see presets/agy/README.md), so it needs a
 * distinct base — routing it through `.gemini/config` would put its `dest`
 * outside that root and every contained write would refuse it. Every other
 * agy entry keeps sharing `~/.gemini/config` with its `.agents/` prefix
 * stripped.
 */
export function resolveAgyGlobalEntry(
  entry: ManifestEntry,
  homeDir: string
): { readonly baseDir: string; readonly entry: ManifestEntry } {
  const isAntigravityCliSettings = entry.dest.startsWith('antigravity-cli/');
  return {
    baseDir: join(homeDir, '.gemini', ...(isAntigravityCliSettings ? [] : ['config'])),
    entry: isAntigravityCliSettings
      ? entry
      : { ...entry, dest: entry.dest.replace(/^\.agents\/?/, '') },
  };
}

export async function resolveEntryFiles(
  entry: ManifestEntry,
  presetsDir: string,
  baseDir: string
): Promise<Array<{ src: string; dest: string }>> {
  const srcAbsolute = resolve(presetsDir, entry.src);
  try {
    const s = await stat(srcAbsolute);
    if (s.isDirectory()) {
      const files = await listFilesRecursive(srcAbsolute);
      return files.map((f) => ({
        src: join(srcAbsolute, f),
        dest: resolve(baseDir, entry.dest, f),
      }));
    }
    return [{ src: srcAbsolute, dest: resolve(baseDir, entry.dest) }];
  } catch {
    return [];
  }
}

export function mergeDeep(
  target: Record<string, unknown>,
  source: Record<string, unknown>
): Record<string, unknown> {
  const result = { ...target };
  for (const key of Object.keys(source)) {
    const srcVal = source[key];
    const tgtVal = target[key];
    if (Array.isArray(srcVal) && Array.isArray(tgtVal)) {
      const values: unknown[] = [...tgtVal];
      for (const value of srcVal) {
        if (!values.some(existing => isDeepStrictEqual(existing, value))) values.push(value);
      }
      result[key] = values;
    } else if (
      srcVal &&
      typeof srcVal === 'object' &&
      !Array.isArray(srcVal) &&
      tgtVal &&
      typeof tgtVal === 'object' &&
      !Array.isArray(tgtVal)
    ) {
      result[key] = mergeDeep(tgtVal as Record<string, unknown>, srcVal as Record<string, unknown>);
    } else {
      result[key] = srcVal;
    }
  }
  return result;
}

/** Settings refreshes keep the user's explicit model selections. */
export function mergePresetSettings(
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
): Record<string, unknown> {
  const merged = mergeDeep(existing, incoming);
  for (const key of ['model', 'small_model']) {
    if (Object.hasOwn(existing, key)) merged[key] = existing[key];
  }
  if (existing.agent && typeof existing.agent === 'object' && !Array.isArray(existing.agent)
    && merged.agent && typeof merged.agent === 'object' && !Array.isArray(merged.agent)) {
    const agents = merged.agent as Record<string, Record<string, unknown>>;
    for (const [role, settings] of Object.entries(existing.agent)) {
      if (settings && typeof settings === 'object' && Object.hasOwn(settings, 'model')
        && agents[role] && typeof agents[role] === 'object') {
        agents[role].model = (settings as Record<string, unknown>).model;
      }
    }
  }
  return merged;
}

/**
 * Extract the agent role from a file path (e.g., "architect.md" -> "architect")
 */
function extractAgentRole(filePath: string): string | null {
  const parts = filePath.replace(/\\/g, '/').split('/');
  const basename = parts[parts.length - 1];
  const name = basename.replace(/\.md$/, '');
  // Only match known agent roles
  const knownRoles = [
    'architect',
    'implementer',
    'tester',
    'orchestrator',
    'reviewer',
    'docs',
    'task-coach',
    'repo-explorer',
    'complexity-auditor',
    'security-reviewer',
    'goal-planner',
    'contract-builder',
    'planner',
    'devil',
  ];
  return knownRoles.includes(name) ? name : null;
}

/**
 * Render template placeholders in content using model config
 *
 * For individual agent files (e.g., architect.md), extracts the role from filename.
 * For monolithic files (e.g., codex/AGENTS.md), parses sections by ### headings.
 *
 * IMPORTANT: The monolithic parser assumes agent sections are delimited by ### <role>
 * headings and terminated by the next ### or ## heading or end of file. Nested ### headings
 * within an agent section (e.g., "### Routing Decision" inside "### orchestrator") must
 * appear AFTER the --- separator and before the next agent section to parse correctly.
 */
export async function renderTemplate(content: string, modelConfig: ModelConfig, filePath: string, locale = 'en'): Promise<string> {
  const cleanLocale = (locale === 'es' || locale === 'en') ? locale : 'en';

  const tools = await detectComplementaryTools();
  let complementaryRules = '';
  if (cleanLocale === 'es') {
    if (tools.rtk) {
      complementaryRules += '\n- **RTK**: Ejecuta los comandos de bash con el prefijo rtk (ej. rtk test) para comprimir la salida.';
    }
    if (tools.codeReviewGraph) {
      complementaryRules += '\n- **code-review-graph**: Usa code-review-graph para calcular el radio de impacto antes de realizar revisiones.';
    }
    if (tools.tokenSavior) {
      complementaryRules += '\n- **token-savior**: Usa las herramientas MCP de token-savior para navegación de símbolos y memoria persistente.';
    }
    if (tools.caveman) {
      complementaryRules += '\n- **caveman**: Responde usando el estilo caveman (conciso y directo) para ahorrar tokens de salida.';
    }
    if (tools.engram) {
      complementaryRules += '\n- **engram**: Guarda y busca memorias de sesión usando las herramientas MCP de engram.';
    }
    if (tools.gentleAi) {
      complementaryRules += '\n- **gentle-ai**: Sigue las guías de Gentle AI SDD para flujos de trabajo multi-fase.';
    }
    if (complementaryRules) {
      complementaryRules = '\n\n## Herramientas Complementarias\n' + complementaryRules;
    }
  } else {
    if (tools.rtk) {
      complementaryRules += '\n- **RTK**: Run bash commands prefixed with rtk (e.g. rtk test) for compressed command output.';
    }
    if (tools.codeReviewGraph) {
      complementaryRules += '\n- **code-review-graph**: Use code-review-graph to map code impact radius before editing/reviewing.';
    }
    if (tools.tokenSavior) {
      complementaryRules += '\n- **token-savior**: Use token-savior MCP tools for symbol navigation/recall instead of full file reads.';
    }
    if (tools.caveman) {
      complementaryRules += '\n- **caveman**: Adopt Caveman style (terse, direct, no fluff) in your responses.';
    }
    if (tools.engram) {
      complementaryRules += '\n- **engram**: Save/search session memories using the engram MCP tools.';
    }
    if (tools.gentleAi) {
      complementaryRules += '\n- **gentle-ai**: Follow Gentle AI SDD guidelines for multi-phase workflows.';
    }
    if (complementaryRules) {
      complementaryRules = '\n\n## Complementary Tools\n' + complementaryRules;
    }
  }

  const templatedContent = content
    .replace(/\{\{COMMIT_STYLE\}\}/g, COMMIT_STYLE[cleanLocale])
    .replace(/\{\{COMMIT_WORKFLOW\}\}/g, COMMIT_WORKFLOW[cleanLocale])
    .replace(/\{\{COMPLEMENTARY_RULES\}\}/g, complementaryRules);

  const agentRole = extractAgentRole(filePath);

  // Handle single agent file (e.g., architect.md)
  if (agentRole && modelConfig.agents[agentRole]) {
    const agentModels = modelConfig.agents[agentRole];
    const targetModel =
      agentModels[modelConfig.target];
    let result = templatedContent
      .replace(/\{\{MODEL\}\}/g, targetModel ?? '')
      .replace(/\{\{MODEL_CLAUDE\}\}/g, agentModels.claude ?? '')
      .replace(/\{\{MODEL_OPENCODE\}\}/g, agentModels.opencode ?? '')
      .replace(/\{\{MODEL_CODEX\}\}/g, agentModels.codex ?? '')
      .replace(/\{\{MODEL_GEMINI\}\}/g, agentModels.gemini ?? '')
      .replace(/\{\{MODEL_CURSOR\}\}/g, agentModels.cursor ?? '')
      .replace(/\{\{MODEL_GROK\}\}/g, agentModels.grok ?? '')
      .replace(new RegExp(LOCALE_PLACEHOLDER.replace(/[{}]/g, '\\$&'), 'g'), getLanguageInstruction(locale));

    // Render tool/permission frontmatter for targets that define it.
    if (modelConfig.tools || modelConfig.permissions) {
      result = substituteToolNames(result, modelConfig);
    }

    return result;
  }

  // Handle monolithic files like codex AGENTS.md (contains all agent roles)
  // Split by agent sections and replace placeholders in each section
  const knownRoles = [
    'orchestrator',
    'task-coach',
    'architect',
    'implementer',
    'tester',
    'reviewer',
    'docs',
    'repo-explorer',
    'goal-planner',
    'complexity-auditor',
    'security-reviewer',
    'contract-builder',
    'planner',
    'devil',
  ];
  let result = templatedContent;

  for (const role of knownRoles) {
    if (!modelConfig.agents[role]) continue;

    const agentModels = modelConfig.agents[role];

    // Find the section for this agent role
    const sectionRegex = new RegExp(`(### ${role}[\\s\\S]*?)(?=### |## |$)`, 'gi');
    const sectionMatch = result.match(sectionRegex);

    if (sectionMatch) {
      for (const section of sectionMatch) {
        const targetModel =
          agentModels[modelConfig.target];
        const renderedSection = section
          .replace(/\{\{MODEL\}\}/g, targetModel ?? '')
          .replace(/\{\{MODEL_CLAUDE\}\}/g, agentModels.claude ?? '')
          .replace(/\{\{MODEL_OPENCODE\}\}/g, agentModels.opencode ?? '')
          .replace(/\{\{MODEL_CODEX\}\}/g, agentModels.codex ?? '')
          .replace(/\{\{MODEL_GEMINI\}\}/g, agentModels.gemini ?? '')
          .replace(/\{\{MODEL_CURSOR\}\}/g, agentModels.cursor ?? '')
      .replace(/\{\{MODEL_GROK\}\}/g, agentModels.grok ?? '');

        result = result.replace(section, renderedSection);
      }
    }
  }

  // Replace locale placeholder for monolithic files
  result = result.replace(
    new RegExp(LOCALE_PLACEHOLDER.replace(/[{}]/g, '\\$&'), 'g'),
    getLanguageInstruction(locale)
  );

  // Render tool/permission frontmatter for targets that define it.
  if (modelConfig.tools || modelConfig.permissions) {
    result = substituteToolNames(result, modelConfig);
  }

  return result;
}

/**
 * Substitute legacy tool names in frontmatter for targets that still use tools.
 * OpenCode now uses permission blocks, so deprecated tools lines are removed.
 */
function substituteToolNames(content: string, modelConfig: ModelConfig): string {
  if (!modelConfig.tools && !modelConfig.permissions) return content;

  const target = modelConfig.target;

  const fmMatch = content.match(/^---(\r?\n)([\s\S]*?)\r?\n---/);
  if (!fmMatch) return content;

  // Reuse the file's own line ending for the `---` boundaries instead of a
  // hardcoded '\n', so a CRLF source file does not come out with the
  // frontmatter wrapper silently converted to LF while its body stays CRLF.
  const eol = fmMatch[1];
  const frontmatter = fmMatch[2];
  if (target === 'opencode' && modelConfig.permissions) {
    const updatedFrontmatter = frontmatter
      .replace(/^tools:\s*(.+)\r?\n?/m, '')
      .replace(/^(?:temperature|effort):[^\r\n]*\r?\n?/gm, '');
    return content.replace(fmMatch[0], `---${eol}${updatedFrontmatter}${eol}---`);
  }

  if (!modelConfig.tools) return content;

  const updatedFrontmatter = frontmatter.replace(
    /^tools:\s*(.+)$/m,
    (_match, toolsLine: string) => {
      const baseNames = toolsLine.split(',').map((t: string) => t.trim());
      const mappedNames = baseNames.map((baseName: string) => {
        const toolMapping = modelConfig.tools?.[baseName];
        if (toolMapping && toolMapping[target]) {
          return toolMapping[target];
        }
        return baseName;
      });
      return `tools: ${mappedNames.join(', ')}`;
    }
  );

  return content.replace(fmMatch[0], `---${eol}${updatedFrontmatter}${eol}---`);
}

async function injectMcpServers(jsonString: string, filePath: string): Promise<string> {
  const isAgyMcpConfig = filePath.endsWith('mcp_config.json');
  const isOpencodeJsonc = filePath.endsWith('opencode.jsonc') || filePath.endsWith('opencode.json');
  
  if (!isAgyMcpConfig && !isOpencodeJsonc) {
    return jsonString;
  }

  try {
    let cleanJson = jsonString;
    if (isOpencodeJsonc) {
      cleanJson = jsonString.replace(/\/\*[\s\S]*?\*\/|([^\\:]|^)\/\/.*$/gm, '$1');
    }
    
    const obj = JSON.parse(cleanJson);
    const tools = await detectComplementaryTools();
    const mcpServers: Record<string, any> = {};
    
    if (tools.tokenSavior) {
      mcpServers['token-savior-recall'] = {
        command: 'token-savior',
        env: {
          TOKEN_SAVIOR_CLIENT: isOpencodeJsonc ? 'opencode' : 'agy',
        }
      };
    }
    
    if (tools.codeReviewGraph) {
      mcpServers['code-review-graph'] = {
        command: 'code-review-graph',
        args: ['mcp']
      };
    }

    if (Object.keys(mcpServers).length === 0) {
      return jsonString;
    }

    if (isAgyMcpConfig) {
      obj.mcpServers = mergeDeep(obj.mcpServers || {}, mcpServers);
    } else if (isOpencodeJsonc) {
      const opencodeMcp: Record<string, any> = {};
      for (const [key, server] of Object.entries(mcpServers)) {
        const commandArray = typeof server.command === 'string'
          ? [server.command, ...(server.args || [])]
          : server.command;

        const formattedServer: Record<string, any> = {
          type: 'local',
          command: commandArray,
          enabled: true,
        };

        if (server.env) {
          formattedServer.environment = server.env;
        }

        opencodeMcp[key] = formattedServer;
      }
      obj.mcp = mergeDeep(obj.mcp || {}, opencodeMcp);
    }

    return JSON.stringify(obj, null, 2);
  } catch {
    return jsonString;
  }
}

function isClaudeSettingsDest(destPath: string): boolean {
  return destPath.replace(/\\/g, '/').endsWith('/.claude/settings.json')
    || destPath.replace(/\\/g, '/').endsWith('.claude/settings.json');
}

/**
 * Claude settings must not keep cwd-relative hook commands
 * (`node .claude/hooks/...`): they resolve against the process cwd and throw
 * MODULE_NOT_FOUND from other directories. Global installs get an absolute
 * path under `baseDir` (the install home); project installs get the
 * `${CLAUDE_PROJECT_DIR}` placeholder.
 */
function normalizeClaudeHookCommands(
  settings: Record<string, unknown>,
  baseDir: string | undefined,
  isGlobal: boolean
): ReturnType<typeof rewriteClaudeHookCommandsForProject> {
  return isGlobal && baseDir !== undefined
    ? rewriteClaudeHookCommandsForGlobal(settings, baseDir)
    : rewriteClaudeHookCommandsForProject(settings);
}

function maybeRewriteClaudeHookCommands(
  content: string,
  destPath: string,
  baseDir: string | undefined,
  isGlobal: boolean
): string {
  if (!isClaudeSettingsDest(destPath) || (isGlobal && baseDir === undefined)) {
    return content;
  }
  try {
    const parsed = JSON.parse(content) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return content;
    }
    const { settings, changes } = normalizeClaudeHookCommands(parsed, baseDir, isGlobal);
    if (changes.length === 0) return content;
    return JSON.stringify(settings, null, 2);
  } catch {
    return content;
  }
}

export async function applySingleFile(
  srcPath: string,
  destPath: string,
  strategy: InstallStrategy,
  force: boolean,
  dryRun: boolean,
  isTemplate: boolean,
  modelConfig: ModelConfig | null,
  locale: string,
  /** Containment root for the final write. Required for any non-dry-run write. */
  baseDir?: string,
  /**
   * Pre-rendered incoming content (post-render, pre-inject/merge). When
   * present the source read and template render are skipped; MCP injection,
   * strategy merge and the write still run.
   */
  preRendered?: string,
  /** When true, rewrite Claude hook commands to absolute paths under baseDir. */
  isGlobal = false,
  /** When true, allow updating existing `overwrite` files without forcing markerless/create-only overrides. */
  updateManagedOverwrite = false
): Promise<FileCopyResult> {
  if (strategy === 'skip') {
    return { src: srcPath, dest: destPath, action: 'skipped', dryRun };
  }

  if (baseDir !== undefined && isMaintainerReservedDest(baseDir, destPath)) {
    return { src: srcPath, dest: destPath, action: 'skipped', dryRun };
  }

  try {
    if ((await lstat(destPath)).isSymbolicLink()) {
      return {
        src: srcPath,
        dest: destPath,
        action: 'error',
        error: `Destination is a symlink: ${destPath}`,
      };
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      return { src: srcPath, dest: destPath, action: 'error', error: String(error) };
    }
  }

  if (
    ((strategy === 'overwrite' && !force && !updateManagedOverwrite) || strategy === 'create-only')
    && (await fileExists(destPath))
  ) {
    return { src: srcPath, dest: destPath, action: 'skipped', dryRun };
  }

  let incomingContent: string;
  if (preRendered !== undefined) {
    incomingContent = preRendered;
  } else {
    let content: string;
    try {
      content = await readFile(srcPath, 'utf-8');
    } catch (e) {
      return { src: srcPath, dest: destPath, action: 'error', error: `Cannot read source: ${e}` };
    }
    incomingContent =
      isTemplate && modelConfig ? await renderTemplate(content, modelConfig, srcPath, locale) : content;
  }
  incomingContent = await injectMcpServers(incomingContent, destPath);
  let finalContent = incomingContent;
  let action: FileAction = 'written';
  const warnings: string[] = [];

  if (strategy === 'append') {
    let existing = '';
    try {
      existing = await readFile(destPath, 'utf-8');
    } catch {
      /* no existing */
    }
    if (existing) {
      finalContent = existing + '\n\n---\n\n' + incomingContent;
    }
    action = 'appended';
  } else if (strategy === 'merge-json') {
    let existing: Record<string, unknown> = {};
    try {
      existing = JSON.parse(await readFile(destPath, 'utf-8')) as Record<string, unknown>;
      if (!existing || typeof existing !== 'object' || Array.isArray(existing)) {
        throw new Error('Existing JSON must be an object');
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        return { src: srcPath, dest: destPath, action: 'error', error: `Cannot merge existing JSON: ${error}` };
      }
    }
    try {
      let incoming = JSON.parse(incomingContent) as Record<string, unknown>;
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
        throw new Error('Incoming JSON must be an object');
      }
      if (srcPath.replace(/\\/g, '/').endsWith('/claude/settings.json')) {
        const permissions = existing.permissions as { allow?: unknown } | undefined;
        const allow = permissions?.allow;
        if (Array.isArray(allow)) {
          for (const rule of allow) {
            if (typeof rule === 'string' && /^(?:Bash\([^)]*\*[^)]*\)|WebFetch(?:\([^)]*\*[^)]*\))?)$/.test(rule)) {
              warnings.push(`${destPath}: preserved user permission ${rule}; review this broad permission.`);
            }
          }
        }
      }
      // Normalize both sides before array-union merge so the preset command
      // does not duplicate a hook entry already on disk under an older spelling
      // (cwd-relative in projects, relative or absolute in global installs).
      if (isClaudeSettingsDest(destPath) && !(isGlobal && baseDir === undefined)) {
        existing = normalizeClaudeHookCommands(existing, baseDir, isGlobal).settings;
        incoming = normalizeClaudeHookCommands(incoming, baseDir, isGlobal).settings;
      }
      finalContent = JSON.stringify(mergePresetSettings(existing, incoming), null, 2);
    } catch (e) {
      return { src: srcPath, dest: destPath, action: 'error', error: `JSON merge failed: ${e}` };
    }
    action = 'merged';
  } else if (strategy === 'merge-managed') {
    let existing: string | null = null;
    try {
      existing = await readFile(destPath, 'utf-8');
    } catch {
      /* no existing */
    }
    // A destination without markers is fully user-owned: mergeManagedBlock would
    // return the incoming content verbatim, so only overwrite it under --force.
    const markerless =
      existing !== null &&
      !existing.includes(MANAGED_BEGIN_MARKER) &&
      !existing.includes(MANAGED_END_MARKER);
    if (markerless && srcPath.replace(/\\/g, '/').endsWith('/shared/AGENTS.md')) {
      // The shared entrypoint can be added without discarding personal prose.
      finalContent = `${existing!.trimEnd()}\n\n${incomingContent}`;
      action = 'merged';
    } else {
      if (markerless && !force) {
        return { src: srcPath, dest: destPath, action: 'skipped', dryRun };
      }
      try {
        const merged = mergeManagedBlock(existing, incomingContent);
        finalContent = merged.content;
        action = merged.action;
      } catch (e) {
        return { src: srcPath, dest: destPath, action: 'error', error: `Managed merge failed: ${e}` };
      }
    }
  }

  finalContent = maybeRewriteClaudeHookCommands(finalContent, destPath, baseDir, isGlobal);

  if (dryRun) {
    return { src: srcPath, dest: destPath, action, dryRun: true, renderedContent: finalContent, ...(warnings.length ? { warnings } : {}) };
  }

  if (baseDir === undefined) {
    return {
      src: srcPath,
      dest: destPath,
      action: 'error',
      error: 'baseDir is required for contained writes',
    };
  }

  try {
    // The install target is the containment root: a junction planted inside it
    // must not redirect a preset file outside, and `.git`/`secrets` stay
    // off-limits even when a manifest names them.
    await writeContainedFile(baseDir, relative(baseDir, destPath), finalContent, {
      force: true,
    });
    return { src: srcPath, dest: destPath, action, renderedContent: finalContent, ...(warnings.length ? { warnings } : {}) };
  } catch (e) {
    return { src: srcPath, dest: destPath, action: 'error', error: String(e) };
  }
}

export async function copyFromManifest(
  manifest: InstallManifest,
  presetsDir: string,
  baseDir: string,
  isGlobal: boolean,
  dryRun: boolean,
  force: boolean,
  modelConfig: ModelConfig | null = null,
  locale = 'en',
  /**
   * Pre-rendered incoming content keyed by absolute destination, as produced
   * by checkUpdates. Entries present here skip the source read and render.
   */
  preRendered?: Readonly<Record<string, string>>,
  options: {
    /** Refresh existing `overwrite` files during incremental updates. */
    readonly updateManagedOverwrite?: boolean;
    /** User consent to overwrite unowned Codex files during a reinstall. */
    readonly allowUnownedCodexOverwrite?: boolean;
    /** Local shared skills excluded from this update across all targets. */
    readonly preservedPaths?: ReadonlySet<string>;
  } = {}
): Promise<FileCopyResult[]> {
  const { updateManagedOverwrite = false, allowUnownedCodexOverwrite = force, preservedPaths } = options;
  const results: FileCopyResult[] = [];
  if (manifest.entries.some(entry => entry.src === 'shared/AGENTS.md' && (!isGlobal || entry.globalStrategy !== 'skip'))) {
    const conflict = await legacyRootConflict(baseDir);
    if (conflict) return [conflict];
  }
  const legacy = manifest.target === 'codex'
    ? await inspectLegacyCodexSkills(baseDir, { force, presetsDir })
    : { retired: [], conflicts: [], warnings: [] };
  if (legacy.conflicts.length > 0) return legacy.conflicts;

  // Preflight every Codex destination before any writes. An identical shared
  // dispatcher from another runner is safe; changed/user-owned files are not.
  if (manifest.target === 'codex' || manifest.target === 'agy' && !isGlobal) {
    for (const entry of manifest.entries) {
      const strategy: InstallStrategy =
        isGlobal && entry.globalStrategy ? entry.globalStrategy : entry.strategy;
      if (strategy === 'skip') continue;
      for (const { src, dest } of await resolveEntryFiles(entry, presetsDir, baseDir)) {
        if (preservedPaths?.has(dest)) continue;
        if (
          ((strategy === 'overwrite' && !force && !updateManagedOverwrite) || strategy === 'create-only')
          && await fileExists(dest)
        ) {
          continue;
        }
        const conflict = await codexDestinationConflict(baseDir, dest, {
          strategy,
          force: allowUnownedCodexOverwrite,
        });
        if (conflict) {
          let incoming = preRendered?.[dest];
          if (incoming === undefined) {
            incoming = await readFile(src, 'utf8');
            if (entry.template && modelConfig) incoming = await renderTemplate(incoming, modelConfig, src, locale);
          }
          if (incoming !== await readFile(dest, 'utf8')) results.push({ src, dest, action: 'error', error: conflict });
        }
      }
    }
    if (results.length > 0) return results;
  }

  for (const entry of manifest.entries) {
    const strategy: InstallStrategy =
      isGlobal && entry.globalStrategy ? entry.globalStrategy : entry.strategy;

    let resolvedBaseDir = baseDir;
    let resolvedEntry = entry;
    if (manifest.target === 'agy' && isGlobal) {
      const resolved = resolveAgyGlobalEntry(entry, baseDir);
      resolvedBaseDir = resolved.baseDir;
      resolvedEntry = resolved.entry;
      if (!dryRun) {
        await mkdir(resolvedBaseDir, { recursive: true });
      }
    }

    const files = await resolveEntryFiles(resolvedEntry, presetsDir, resolvedBaseDir);
    const isTemplate = entry.template === true;

    for (const { src, dest } of files) {
      if (preservedPaths?.has(dest)) {
        results.push({ src, dest, action: 'skipped', dryRun });
        continue;
      }
      results.push(
        await applySingleFile(
          src,
          dest,
          strategy,
          force,
          dryRun,
          isTemplate,
          modelConfig,
          locale,
          resolvedBaseDir,
          preRendered?.[dest],
          isGlobal,
          updateManagedOverwrite
        )
      );
    }
  }

  if (legacy.warnings.length > 0) {
    if (results.length > 0) {
      results[0] = {
        ...results[0],
        warnings: [...(results[0].warnings ?? []), ...legacy.warnings],
      };
    } else {
      results.push({ src: '', dest: '', action: 'skipped', dryRun, warnings: legacy.warnings });
    }
  }

  if (!dryRun && legacy.retired.length > 0 && !results.some(result => result.action === 'error')) {
    await retireLegacyCodexSkills(baseDir, legacy.retired);
  }
  return results;
}
