import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, test } from 'bun:test';
import { parse } from 'yaml';
import { evaluateCommand, evaluateRoleAccess, formatHookOutput, parseAgyPayload } from '../src/core/hooks/hook-runner';
import { loadManifest, loadModelConfig } from '../src/core/presets/manifest-loader';
import { copyFromManifest, renderTemplate } from '../src/core/presets/file-copier';
import {
  isProjectScopedClaudeHookCommand,
  isRelativeClaudeHookCommand,
  parseClaudeHookCommand,
} from '../src/core/presets/hook-command-paths';

const ROOT = resolve(import.meta.dir, '..');
const HOOK = join(ROOT, 'presets/shared/invoke-hook.cjs');

function invoke(payload: unknown, format?: string) {
  return spawnSync('bun', ['run', join(ROOT, 'src/cli/main.ts'), 'hook', 'pre-tool', ...(format ? [`--format=${format}`] : [])], {
    cwd: ROOT, input: JSON.stringify(payload), encoding: 'utf8',
    env: { ...process.env, CLAUDE_TOOL_INPUT_COMMAND: '', CLAUDE_TOOL_INPUT_FILE_PATH: '' },
  });
}

describe('hook host contracts and portability', () => {
  test('Claude stdin blocks a destructive command without custom environment variables', () => {
    const result = invoke({ tool_name: 'Bash', tool_input: { command: 'git push origin main' } });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('autoridad');
  });

  test('Claude PowerShell tool reaches the same pre-tool guardrail', () => {
    const result = invoke({ tool_name: 'PowerShell', tool_input: { command: 'git reset --hard' } });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('autoridad');
  });

  test('Claude asks for confirmation through its native JSON contract', () => {
    const result = invoke({ tool_name: 'Bash', tool_input: { command: 'git commit -m example' } });
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).hookSpecificOutput.permissionDecision).toBe('ask');
  });

  test('Claude evaluates sensitive read paths', () => {
    expect(invoke({ tool_name: 'Read', tool_input: { file_path: 'C:\\project\\.env' } }).status).toBe(2);
  });

  test('Antigravity accepts the documented toolCall payload', () => {
    expect(parseAgyPayload(JSON.stringify({ toolCall: { name: 'run_command', args: { CommandLine: 'git push', Cwd: 'C:\\project' } } }))).toEqual({
      ok: true,
      input: { toolName: 'run_command', command: 'git push', filePath: undefined },
    });
    const result = invoke({ toolCall: { name: 'view_file', args: { AbsolutePath: 'C:\\project\\.env' } } }, 'agy');
    expect(JSON.parse(result.stdout).decision).toBe('deny');
  });

  test('Antigravity explains denials using reason', () => {
    expect(JSON.parse(formatHookOutput(evaluateCommand('git push'), 'agy')).reason).toContain('autoridad');
  });

  test('empty and malformed Antigravity payloads fail closed instead of allowing', () => {
    for (const input of ['', '{', 'null', '[]']) {
      const parsed = parseAgyPayload(input);
      expect(parsed.ok).toBe(false);
    }
    const legacy = parseAgyPayload('{"toolName":"run_command","arguments":{"CommandLine":"git status"}}');
    expect(legacy.ok).toBe(true);
    if (legacy.ok) expect(legacy.input.command).toBe('git status');
  });

  for (const command of ['C:\\Git\\bin\\git.exe push', '"C:\\Program Files\\Git\\bin\\git.exe" push', '& "C:\\Program Files\\Git\\bin\\git.exe" reset --hard', '/usr/bin/git push', 'git -C "C:\\project" push', 'git status && git push']) {
    test(`blocks ${command}`, () => expect(evaluateCommand(command).action).toBe('deny'));
  }

  test('Windows separators preserve role restrictions', () => {
    expect(evaluateRoleAccess('implementer', 'C:\\project\\tests\\example.ts').allowed).toBe(false);
    expect(evaluateRoleAccess('tester', 'C:\\project\\tests\\example.ts').allowed).toBe(true);
    expect(evaluateRoleAccess('architect', 'C:\\project\\docs\\diagram.json').allowed).toBe(true);
    expect(evaluateRoleAccess('tester', 'C:\\project\\src\\example.ts').allowed).toBe(false);
    expect(evaluateRoleAccess('implementer', 'C:\\project\\Tests\\example.ts').allowed).toBe(false);
  });

  test('native Windows recursive deletion commands obey the destructive-path policy', () => {
    for (const command of ['Remove-Item -Recurse -Force C:\\project', 'rd /s /q C:\\project', 'del /s /q C:\\project\\*']) {
      expect(evaluateCommand(command).action).toBe('deny');
    }
    expect(evaluateCommand('Remove-Item -LiteralPath build.log').action).toBe('allow');
    expect(evaluateCommand('Get-Content src\\file.ts').action).toBe('allow');
  });

  test('fallback runners receive the original stdin after an earlier runner consumes it', () => {
    const root = mkdtempSync(join(tmpdir(), 'cc-hook-replay-'));
    try {
      mkdirSync(join(root, 'src/cli'), { recursive: true });
      mkdirSync(join(root, 'node_modules/cc-codeconductor/dist'), { recursive: true });
      writeFileSync(join(root, 'package.json'), '{}');
      writeFileSync(join(root, 'src/cli/main.ts'), "import {readFileSync} from 'node:fs'; readFileSync(0, 'utf8'); process.exit(1);");
      writeFileSync(join(root, 'node_modules/cc-codeconductor/dist/index.js'), "const raw=require('node:fs').readFileSync(0,'utf8'); process.stdout.write(JSON.stringify({decision:raw.includes('git push')?'deny':'allow'}));");
      const result = spawnSync('node', [HOOK, 'pre-tool', '--format=agy'], { cwd: root, env: { ...process.env, PROJECT_ROOT: root }, input: '{"command":"git push"}', encoding: 'utf8' });
      expect(result.status).toBe(0);
      expect(JSON.parse(result.stdout).decision).toBe('deny');
    } finally { rmSync(root, { recursive: true, force: true }); }
  });

  for (const format of ['claude', 'agy']) {
    test(`${format} post-tool reads its host payload and runs a local JS formatter`, () => {
      const root = mkdtempSync(join(tmpdir(), 'cc-formatter-'));
      try {
        mkdirSync(join(root, 'node_modules/prettier'), { recursive: true });
        writeFileSync(join(root, 'package.json'), '{}');
        writeFileSync(join(root, 'node_modules/prettier/package.json'), '{"name":"prettier","bin":{"prettier":"cli.cjs"}}');
        writeFileSync(join(root, 'node_modules/prettier/cli.cjs'), "require('node:fs').writeFileSync(process.argv.at(-1), 'formatted');");
        writeFileSync(join(root, 'file with spaces.md'), 'unformatted');
        const payload = format === 'claude'
          ? { tool_name: 'Write', tool_input: { file_path: 'file with spaces.md' } }
          : { toolCall: { name: 'write_to_file', args: { TargetFile: 'file with spaces.md' } } };
        const result = spawnSync('bun', ['run', join(ROOT, 'src/cli/main.ts'), 'hook', 'post-tool', `--format=${format}`], {
          cwd: root, input: JSON.stringify(payload), encoding: 'utf8',
          env: { ...process.env, CLAUDE_TOOL_INPUT_FILE_PATH: '' },
        });
        expect(result.status).toBe(0);
        expect(readFileSync(join(root, 'file with spaces.md'), 'utf8')).toBe('formatted');
        expect(result.stdout.trim()).toBe(format === 'agy' ? '{}' : '');
      } finally { rmSync(root, { recursive: true, force: true }); }
    });
  }
});

describe('global Claude hook path portability', () => {
  test('relative hook commands fail with MODULE_NOT_FOUND from another cwd (pre-fix reproduction)', () => {
    const otherCwd = mkdtempSync(join(tmpdir(), 'cc-hook-rel-cwd-'));
    try {
      const result = spawnSync(process.execPath, ['.claude/hooks/invoke-hook.cjs', '--check'], {
        cwd: otherCwd,
        encoding: 'utf8',
        env: process.env,
      });
      expect(result.status).not.toBe(0);
      expect(`${result.stderr}${result.stdout}`).toMatch(/MODULE_NOT_FOUND|Cannot find module|Module not found/i);
    } finally {
      rmSync(otherCwd, { recursive: true, force: true });
    }
  });

  test('global install writes absolute hook commands that run from another cwd; local anchors to CLAUDE_PROJECT_DIR', async () => {
    const home = mkdtempSync(join(tmpdir(), 'cc-hook-global-home-'));
    const project = mkdtempSync(join(tmpdir(), 'cc-hook-local-proj-'));
    const otherCwd = mkdtempSync(join(tmpdir(), 'cc-hook-other-cwd-'));
    try {
      const manifest = await loadManifest('claude');
      const settingsOnly = {
        ...manifest,
        entries: manifest.entries.filter(
          (entry) => entry.src === 'claude/settings.json' || entry.src === 'shared/invoke-hook.cjs'
        ),
      };

      await copyFromManifest(settingsOnly, join(ROOT, 'presets'), home, true, false, true);
      await copyFromManifest(settingsOnly, join(ROOT, 'presets'), project, false, false, true);

      const globalSettings = JSON.parse(readFileSync(join(home, '.claude/settings.json'), 'utf8'));
      const localSettings = JSON.parse(readFileSync(join(project, '.claude/settings.json'), 'utf8'));

      const globalCommands: string[] = [];
      const localCommands: string[] = [];
      const collect = (node: unknown, out: string[]) => {
        if (Array.isArray(node)) {
          for (const item of node) collect(item, out);
          return;
        }
        if (node && typeof node === 'object') {
          for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
            if (key === 'command' && typeof value === 'string') out.push(value);
            else collect(value, out);
          }
        }
      };
      collect(globalSettings.hooks, globalCommands);
      collect(localSettings.hooks, localCommands);

      expect(globalCommands.length).toBeGreaterThan(0);
      const expectedScript = resolve(home, '.claude/hooks/invoke-hook.cjs');
      for (const command of globalCommands) {
        expect(isRelativeClaudeHookCommand(command)).toBe(false);
        const parsed = parseClaudeHookCommand(command);
        expect(parsed).not.toBeNull();
        expect(resolve(parsed!.script)).toBe(expectedScript);
        // Forward slashes keep the command parseable on Windows without
        // doubling backslashes inside quoted paths.
        expect(parsed!.script.includes('\\')).toBe(false);
      }
      expect(localCommands.length).toBeGreaterThan(0);
      for (const command of localCommands) {
        expect(isRelativeClaudeHookCommand(command)).toBe(false);
        expect(command).toContain('"${CLAUDE_PROJECT_DIR}/.claude/hooks/invoke-hook.cjs"');
      }

      // A shell expands the placeholder, so the project hook loads from a foreign cwd.
      const localCheck = spawnSync('bash', ['-c', localCommands[0]!.replace(/\s+\S+$/, ' --check')], {
        cwd: otherCwd,
        encoding: 'utf8',
        env: { ...process.env, CLAUDE_PROJECT_DIR: project, PROJECT_ROOT: project },
      });
      expect(`${localCheck.stderr}${localCheck.stdout}`).not.toMatch(/MODULE_NOT_FOUND|Cannot find module|Module not found/i);
      expect(JSON.parse(localCheck.stdout).operational).toBeDefined();

      // Absolute script from the global install must load from a foreign cwd
      // (guard may report operational:false without a local package — that is OK).
      const sample = parseClaudeHookCommand(globalCommands[0]!)!;
      const check = spawnSync(process.execPath, [sample.script, '--check'], {
        cwd: otherCwd,
        encoding: 'utf8',
        env: { ...process.env, PROJECT_ROOT: home },
      });
      expect(`${check.stderr}${check.stdout}`).not.toMatch(/MODULE_NOT_FOUND|Cannot find module|Module not found/i);
      expect(JSON.parse(check.stdout).operational).toBeDefined();

      // Same relative command still fails from that foreign cwd (guard would not run).
      const relativeFail = spawnSync(process.execPath, ['.claude/hooks/invoke-hook.cjs', '--check'], {
        cwd: otherCwd,
        encoding: 'utf8',
      });
      expect(relativeFail.status).not.toBe(0);
      expect(`${relativeFail.stderr}${relativeFail.stdout}`).toMatch(/MODULE_NOT_FOUND|Cannot find module|Module not found/i);
    } finally {
      rmSync(home, { recursive: true, force: true });
      rmSync(project, { recursive: true, force: true });
      rmSync(otherCwd, { recursive: true, force: true });
    }
  });

  test('preset source anchors hook commands to CLAUDE_PROJECT_DIR for project installs', () => {
    const settings = JSON.parse(readFileSync(join(ROOT, 'presets/claude/settings.json'), 'utf8'));
    const commands: string[] = [];
    JSON.stringify(settings.hooks, (_key, value) => {
      if (_key === 'command' && typeof value === 'string') commands.push(value);
      return value;
    });
    expect(commands.length).toBeGreaterThan(0);
    expect(commands.every((c) => isProjectScopedClaudeHookCommand(c) && !isRelativeClaudeHookCommand(c))).toBe(true);
  });
});

describe('preset configuration validation', () => {
  test('Claude starts in default permission mode', () => {
    const settings = JSON.parse(readFileSync(join(ROOT, 'presets/claude/settings.json'), 'utf8'));
    expect(settings.permissions.defaultMode).toBe('default');
  });

  test('all OpenCode roles resolve to one of the four verified Go model IDs', async () => {
    const config = await loadModelConfig('opencode');
    const models = new Set(Object.values(config.agents).map(role => role.opencode));
    expect([...models].sort()).toEqual(['opencode-go/deepseek-v4.1-flash', 'opencode-go/glm-5.3-flash', 'opencode-go/mimo-v2.6-flash', 'opencode-go/muse-spark-1.3-contributor']);
  });

  test('model updates leave canonical tool mappings intact', () => {
    const roles = parse(readFileSync(join(ROOT, 'src/presets/models/roles.yml'), 'utf8'));
    expect(roles.tools.Read.opencode).toBe('file_read / view_file');
    expect(roles.tools.Bash.opencode).toBe('bash / run_command');
    for (const tool of Object.values(roles.tools) as Record<string, string>[]) {
      expect(tool.opencode).not.toContain('opencode-go/');
    }
  });

  test('Antigravity selects documented CLI slugs for every role', async () => {
    const config = await loadModelConfig('agy');
    expect(config.agents.architect.agy).toBe('gemini-4-neon-high');
    expect(config.agents.implementer.agy).toBe('claude-sonnet-5-5-medium');
    expect(config.agents.docs.agy).toBe('gemini-4-hydrogen-low');
    const settings = JSON.parse(readFileSync(join(ROOT, 'presets/agy/settings.json'), 'utf8'));
    expect(settings.model).toBe(config.agents.docs.agy);
  });

  test('rendered OpenCode agents use provider defaults and keep reviewer permissions', async () => {
    const config = await loadModelConfig('opencode');
    const source = readFileSync(join(ROOT, 'presets/opencode/agents/reviewer.md'), 'utf8');
    const content = await renderTemplate(source, config, 'reviewer.md');
    const frontmatter = parse(content.match(/^---\n([\s\S]*?)\n---/)![1]);
    for (const field of ['tools', 'temperature', 'effort']) expect(frontmatter[field]).toBeUndefined();
    expect(frontmatter.permission.edit).toBe('deny');
    expect(frontmatter.permission.bash['*']).toBe('deny');
    expect(frontmatter.permission.bash['git diff*']).toBe('allow');
  });
});
