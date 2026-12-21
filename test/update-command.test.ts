import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import packageJson from '../package.json';
import { initCommand } from '../src/commands/init.command';
import { installPresetCommand } from '../src/commands/install.command';
import { updateCommand } from '../src/commands/update.command';
import { writeConfig } from '../src/core/config/config-writer';
import { readInstallationState } from '../src/core/install/installation-state';
import { inspectClaudeHookCommandPaths } from '../src/core/presets/hook-command-paths';

describe('updateCommand improvements', () => {
  let projectRoot: string;
  let fakeHome: string;

  beforeEach(async () => {
    projectRoot = await mkdtemp(join(tmpdir(), 'cc-update-cmd-proj-'));
    fakeHome = await mkdtemp(join(tmpdir(), 'cc-update-cmd-home-'));
  });

  afterEach(async () => {
    await rm(projectRoot, { recursive: true, force: true });
    await rm(fakeHome, { recursive: true, force: true });
  });

  async function initAndInstallProject(target: string, force = true): Promise<void> {
    await writeFile(join(projectRoot, 'package.json'), JSON.stringify({ name: 'fixture-app' }));
    const init = await initCommand({
      projectRoot,
      dryRun: false,
      force: true,
      global: false,
      output: 'json',
      locale: 'en',
    });
    expect(init.code).toBe(0);
    const install = await installPresetCommand({
      projectRoot,
      target,
      dryRun: false,
      force,
      global: false,
      output: 'json',
      locale: 'en',
    });
    expect(install.code).toBe(0);
  }

  test('incremental project update refreshes overwrite files without --force and records target version', async () => {
    await initAndInstallProject('claude');

    const commandFile = join(projectRoot, '.claude', 'commands', 'cc', 'feature.md');
    const staleMarker = '# stale version content\n';
    await writeFile(commandFile, staleMarker, 'utf-8');

    const first = await updateCommand(
      {
        projectRoot,
        homeDir: fakeHome,
        dryRun: false,
        force: false,
        global: false,
        output: 'json',
        noCliUpdate: true,
      }
    );
    expect(first.code).toBe(0);
    const firstData = first.data as { mode: string; updated: string[]; targets: string[] };
    expect(firstData.mode).toBe('incremental');
    expect(firstData.updated).toContain(commandFile);
    expect(await readFile(commandFile, 'utf-8')).not.toBe(staleMarker);

    const state = await readInstallationState(projectRoot);
    expect(state?.targets.claude?.version).toBe(packageJson.version);

    const second = await updateCommand({
      projectRoot,
      homeDir: fakeHome,
      dryRun: false,
      force: false,
      global: false,
      output: 'json',
      noCliUpdate: true,
    });
    expect(second.code).toBe(0);
    const secondData = second.data as { message: string; updated: string[] };
    expect(secondData.message).toBe('Already up to date');
    expect(secondData.updated).toEqual([]);
  });

  test('preserves an unowned Codex dispatcher in previews and incremental updates unless forced', async () => {
    const dispatcher = join(projectRoot, '.agents', 'skills', 'cc-backlog', 'SKILL.md');
    const personalContent = '# Personal dispatch instructions\n';
    await mkdir(join(dispatcher, '..'), { recursive: true });
    await writeFile(dispatcher, personalContent);
    await initAndInstallProject('codex', false);

    const options = {
      projectRoot,
      target: 'codex',
      dryRun: false,
      global: false,
      output: 'json' as const,
      noCliUpdate: true,
    };
    const checked = await updateCommand({ ...options, force: false, check: true }, {
      getLatestVersion: async () => packageJson.version,
    });
    expect(checked.data).toMatchObject({ preserved: [dispatcher] });

    const preview = await updateCommand({ ...options, force: false, dryRun: true });
    expect(preview.data).toMatchObject({ mode: 'incremental', preserved: [dispatcher], updated: [] });

    const updated = await updateCommand({ ...options, force: false });
    expect(updated.code).toBe(0);
    expect(updated.data).toMatchObject({ mode: 'incremental', preserved: [dispatcher] });
    expect(await readFile(dispatcher, 'utf8')).toBe(personalContent);
    expect((await readInstallationState(projectRoot))?.managedFiles['.agents/skills/cc-backlog/SKILL.md']).toBeUndefined();

    const second = await updateCommand({ ...options, force: false, dryRun: true });
    expect(second.data).toMatchObject({ preserved: [dispatcher], wouldUpdate: [] });

    const forced = await updateCommand({ ...options, force: true });
    expect(forced.code).toBe(0);
    expect(await readFile(dispatcher, 'utf8')).not.toBe(personalContent);
  });

  test('protects the same local dispatcher across Codex and Antigravity during automatic reinstall', async () => {
    const dispatcher = join(projectRoot, '.agents', 'skills', 'cc-feature', 'SKILL.md');
    const personalContent = '# Local feature workflow\n';
    await mkdir(join(dispatcher, '..'), { recursive: true });
    await writeFile(dispatcher, personalContent);
    await initAndInstallProject('codex', false);
    await initAndInstallProject('agy', false);
    await writeFile(join(projectRoot, '.codeconductor', 'config.yml'), 'defaults: [broken');

    const repaired = await updateCommand({
      projectRoot,
      dryRun: false,
      force: false,
      global: false,
      output: 'json',
      noCliUpdate: true,
    });
    expect(repaired.code).toBe(0);
    expect(repaired.data).toMatchObject({ mode: 'reinstall', fallbackTriggered: true, preserved: [dispatcher] });
    expect(await readFile(dispatcher, 'utf8')).toBe(personalContent);
    expect((await readInstallationState(projectRoot))?.managedFiles['.agents/skills/cc-feature/SKILL.md']).toBeUndefined();
  });

  test('check and dry run use the configured Codex target when install state and sentinels are absent', async () => {
    const dispatcher = join(projectRoot, '.agents', 'skills', 'cc-backlog', 'SKILL.md');
    await mkdir(join(dispatcher, '..'), { recursive: true });
    await writeFile(dispatcher, '# Local workflow\n');
    await writeConfig(projectRoot, { defaults: { target: 'codex', overwrite: false, locale: 'en' } });
    const options = {
      projectRoot,
      force: false,
      global: false,
      output: 'json' as const,
      noCliUpdate: true,
    };

    const checked = await updateCommand({ ...options, dryRun: false, check: true }, {
      getLatestVersion: async () => packageJson.version,
    });
    const preview = await updateCommand({ ...options, dryRun: true });
    expect(checked.data).toMatchObject({ targets: ['codex'], preserved: [dispatcher] });
    expect(preview.data).toMatchObject({ targets: ['codex'], mode: 'reinstall', preserved: [dispatcher] });
  });

  test('reinstall reports a customized managed Codex file and rolls back', async () => {
    await initAndInstallProject('codex');
    const dispatcher = join(projectRoot, '.agents', 'skills', 'cc-backlog', 'SKILL.md');
    const configPath = join(projectRoot, '.codeconductor', 'config.yml');
    const originalConfig = await readFile(configPath, 'utf8');
    const localContent = (await readFile(dispatcher, 'utf8')) + '\nPersonal workflow instructions.\n';
    await writeFile(dispatcher, localContent);

    const result = await updateCommand({
      projectRoot,
      target: 'codex',
      reinstall: true,
      dryRun: false,
      force: true,
      global: false,
      output: 'json',
      noCliUpdate: true,
    });
    expect(result.code).toBe(1);
    expect(result.data).toMatchObject({
      rolledBack: true,
      errors: [expect.stringContaining(`${dispatcher}: Codex migration conflict`)],
    });
    expect(await readFile(configPath, 'utf8')).toBe(originalConfig);
    expect(await readFile(dispatcher, 'utf8')).toBe(localContent);
  });

  test('global update succeeds without ~/.codeconductor/config.yml, ignores unrelated dirs, and normalizes hook paths', async () => {
    // Unrelated user tool dir — must NOT be touched by update --global
    await mkdir(join(fakeHome, '.cursor'), { recursive: true });
    await writeFile(join(fakeHome, '.cursor', 'personal.txt'), 'keep me', 'utf-8');

    const install = await installPresetCommand({
      projectRoot,
      homeDir: fakeHome,
      target: 'claude',
      dryRun: false,
      force: true,
      global: true,
      output: 'json',
      locale: 'en',
    });
    expect(install.code).toBe(0);

    // Inject an older relative hook path into global Claude settings
    const settingsPath = join(fakeHome, '.claude', 'settings.json');
    const settings = JSON.parse(await readFile(settingsPath, 'utf-8')) as Record<string, unknown>;
    settings.hooks = {
      PreToolUse: [
        {
          hooks: [{ type: 'command', command: 'node .claude/hooks/invoke-hook.cjs pre-tool' }],
        },
      ],
    };
    await writeFile(settingsPath, JSON.stringify(settings, null, 2), 'utf-8');

    const res = await updateCommand({
      projectRoot,
      homeDir: fakeHome,
      dryRun: false,
      force: false,
      global: true,
      output: 'json',
      noCliUpdate: true,
    });
    expect(res.code).toBe(0);
    const data = res.data as { scope: string; targets: string[]; mode: string };
    expect(data.scope).toBe('global');
    expect(data.targets).toContain('claude');
    expect(data.targets).not.toContain('cursor');

    const updatedSettings = JSON.parse(await readFile(settingsPath, 'utf-8')) as Record<string, unknown>;
    expect(inspectClaudeHookCommandPaths(updatedSettings, { requireAbsolute: true })).toEqual([]);
    expect(existsSync(join(fakeHome, '.cursor', 'commands'))).toBe(false);
    expect(await readFile(join(fakeHome, '.cursor', 'personal.txt'), 'utf-8')).toBe('keep me');
  });

  test('global agy update respects resolveAgyGlobalEntry inside injected homeDir', async () => {
    const install = await installPresetCommand({
      projectRoot,
      homeDir: fakeHome,
      target: 'agy',
      dryRun: false,
      force: true,
      global: true,
      output: 'json',
      locale: 'en',
    });
    expect(install.code).toBe(0);

    const workflowFile = join(fakeHome, '.gemini', 'config', 'workflows', 'cc-feature.md');
    expect(existsSync(workflowFile)).toBe(true);
    await writeFile(workflowFile, '# stale workflow\n', 'utf-8');

    const res = await updateCommand({
      projectRoot,
      homeDir: fakeHome,
      dryRun: false,
      force: false,
      global: true,
      target: 'agy',
      output: 'json',
      noCliUpdate: true,
    });
    expect(res.code).toBe(0);
    expect(await readFile(workflowFile, 'utf-8')).not.toBe('# stale workflow\n');
    expect(existsSync(join(fakeHome, '.gemini', 'antigravity-cli', 'settings.json'))).toBe(true);
  });

  test('--target restricts update to only the requested target', async () => {
    await initAndInstallProject('claude');
    await installPresetCommand({
      projectRoot,
      target: 'cursor',
      dryRun: false,
      force: true,
      global: false,
      output: 'json',
      locale: 'en',
    });

    const claudeCmd = join(projectRoot, '.claude', 'commands', 'cc', 'feature.md');
    const cursorCmd = join(projectRoot, '.cursor', 'commands', 'cc', 'feature.md');
    await writeFile(claudeCmd, '# stale claude\n', 'utf-8');
    await writeFile(cursorCmd, '# stale cursor\n', 'utf-8');

    const res = await updateCommand({
      projectRoot,
      homeDir: fakeHome,
      dryRun: false,
      force: false,
      global: false,
      target: 'claude',
      output: 'json',
      noCliUpdate: true,
    });
    expect(res.code).toBe(0);
    expect(await readFile(claudeCmd, 'utf-8')).not.toBe('# stale claude\n');
    expect(await readFile(cursorCmd, 'utf-8')).toBe('# stale cursor\n');
  });

  test('falls back to full reinstall with backup on corrupt config.yml', async () => {
    await initAndInstallProject('claude');
    await writeFile(join(projectRoot, '.codeconductor', 'config.yml'), ':::not-valid-yaml:::\n[broken', 'utf-8');

    const res = await updateCommand({
      projectRoot,
      homeDir: fakeHome,
      dryRun: false,
      force: false,
      global: false,
      output: 'json',
      noCliUpdate: true,
    });
    expect(res.code).toBe(0);
    const data = res.data as { mode: string; fallbackTriggered: boolean; fallbackReason: string; backupDir: string };
    expect(data.mode).toBe('reinstall');
    expect(data.fallbackTriggered).toBe(true);
    expect(data.fallbackReason).toBe('corrupt-config');
    expect(existsSync(data.backupDir)).toBe(true);
  });

  test('falls back to full reinstall with backup on malformed managed markers', async () => {
    await initAndInstallProject('claude');
    const claudeMd = join(projectRoot, '.claude', 'CLAUDE.md');
    await writeFile(claudeMd, '<!-- CODECONDUCTOR:BEGIN managed -->\nbroken without end\n', 'utf-8');

    const res = await updateCommand({
      projectRoot,
      homeDir: fakeHome,
      dryRun: false,
      force: false,
      global: false,
      output: 'json',
      noCliUpdate: true,
    });
    expect(res.code).toBe(0);
    const data = res.data as { mode: string; fallbackTriggered: boolean; fallbackReason: string; backupDir: string };
    expect(data.mode).toBe('reinstall');
    expect(data.fallbackTriggered).toBe(true);
    expect(data.fallbackReason).toBe('invalid-managed-markers');
    expect(existsSync(data.backupDir)).toBe(true);
    const repaired = await readFile(claudeMd, 'utf-8');
    expect(repaired).toContain('<!-- CODECONDUCTOR:BEGIN managed -->');
    expect(repaired).toContain('<!-- CODECONDUCTOR:END managed -->');
  });

  test('falls back to full reinstall with backup on invalid target JSON', async () => {
    await initAndInstallProject('claude');
    const settingsPath = join(projectRoot, '.claude', 'settings.json');
    await writeFile(settingsPath, '{not valid json', 'utf-8');

    const res = await updateCommand({
      projectRoot,
      homeDir: fakeHome,
      dryRun: false,
      force: false,
      global: false,
      output: 'json',
      noCliUpdate: true,
    });
    expect(res.code).toBe(0);
    const data = res.data as { mode: string; fallbackTriggered: boolean; fallbackReason: string; backupDir: string };
    expect(data.mode).toBe('reinstall');
    expect(data.fallbackTriggered).toBe(true);
    expect(data.fallbackReason).toBe('invalid-target-json');
    expect(existsSync(data.backupDir)).toBe(true);
    expect(() => JSON.parse(readFileSync(settingsPath, 'utf-8'))).not.toThrow();
  });

  test('falls back to full reinstall with backup on corrupt install-state.json', async () => {
    await initAndInstallProject('claude');
    await writeFile(join(projectRoot, '.codeconductor', 'install-state.json'), '{broken', 'utf-8');

    const res = await updateCommand({
      projectRoot,
      homeDir: fakeHome,
      dryRun: false,
      force: false,
      global: false,
      output: 'json',
      noCliUpdate: true,
    });
    expect(res.code).toBe(0);
    const data = res.data as { mode: string; fallbackTriggered: boolean; fallbackReason: string; backupDir: string };
    expect(data.mode).toBe('reinstall');
    expect(data.fallbackTriggered).toBe(true);
    expect(data.fallbackReason).toBe('corrupt-install-state');
    expect(existsSync(data.backupDir)).toBe(true);
    const state = await readInstallationState(projectRoot);
    expect(state?.schemaVersion).toBe(1);
  });

  test('explicit --reinstall performs full reinstall with preserved backup for project and global', async () => {
    await initAndInstallProject('claude');
    const projRes = await updateCommand({
      projectRoot,
      homeDir: fakeHome,
      dryRun: false,
      force: false,
      global: false,
      reinstall: true,
      output: 'json',
      noCliUpdate: true,
    });
    expect(projRes.code).toBe(0);
    const projData = projRes.data as { mode: string; fallbackTriggered: boolean; backupDir: string };
    expect(projData.mode).toBe('reinstall');
    expect(projData.fallbackTriggered).toBe(false);
    expect(existsSync(projData.backupDir)).toBe(true);

    const globalRes = await updateCommand({
      projectRoot,
      homeDir: fakeHome,
      dryRun: false,
      force: false,
      global: true,
      target: 'claude',
      reinstall: true,
      output: 'json',
      noCliUpdate: true,
    });
    expect(globalRes.code).toBe(0);
    const globalData = globalRes.data as { scope: string; mode: string; backupDir: string };
    expect(globalData.scope).toBe('global');
    expect(globalData.mode).toBe('reinstall');
    expect(existsSync(globalData.backupDir)).toBe(true);
  });

  test('preserves local council.yml conflict without triggering reinstall unless --force', async () => {
    await initAndInstallProject('claude');
    const councilPath = join(projectRoot, '.codeconductor', 'presets', 'council.yml');
    await writeFile(councilPath, 'name: my-custom-council\n', 'utf-8');

    const res = await updateCommand({
      projectRoot,
      homeDir: fakeHome,
      dryRun: false,
      force: false,
      global: false,
      output: 'json',
      noCliUpdate: true,
    });
    expect(res.code).toBe(2);
    const data = res.data as { conflicts: string[] };
    expect(data.conflicts).toContain(councilPath);
    expect(await readFile(councilPath, 'utf-8')).toBe('name: my-custom-council\n');
  });

  test('merges cliUpgrade metadata on re-exec and continues with warning when CLI upgrade fails', async () => {
    await initAndInstallProject('claude');

    const reexecRes = await updateCommand(
      {
        projectRoot,
        homeDir: fakeHome,
        dryRun: false,
        force: false,
        global: false,
        output: 'json',
      },
      {
        cliUpdater: {
          env: {},
          executionContext: 'npx',
          getLatestVersion: async () => '9.9.9',
          execCommand: () => ({
            status: 0,
            stdout: JSON.stringify({ success: true, command: 'update', message: 'Reexecuted ok' }),
            stderr: '',
          }),
        },
      }
    );
    expect(reexecRes.code).toBe(0);
    const reexecData = reexecRes.data as { cliUpgrade: { from: string; to: string; reexecuted: boolean }; message: string };
    expect(reexecData.cliUpgrade.reexecuted).toBe(true);
    expect(reexecData.cliUpgrade.to).toBe('9.9.9');
    expect(reexecData.message).toBe('Reexecuted ok');

    const commandFile = join(projectRoot, '.claude', 'commands', 'cc', 'feature.md');
    await writeFile(commandFile, '# stale\n', 'utf-8');
    const failedUpgradeRes = await updateCommand(
      {
        projectRoot,
        homeDir: fakeHome,
        dryRun: false,
        force: false,
        global: false,
        output: 'json',
      },
      {
        cliUpdater: {
          env: {},
          executionContext: 'npx',
          getLatestVersion: async () => '9.9.9',
          execCommand: () => ({ status: 1, stdout: '', stderr: 'registry error' }),
        },
      }
    );
    expect(failedUpgradeRes.code).toBe(0);
    const failedData = failedUpgradeRes.data as { cliUpgrade: { status: string; warning: string }; updated: string[] };
    expect(failedData.cliUpgrade.status).toBe('failed');
    expect(failedData.cliUpgrade.warning).toContain('9.9.9');
    expect(failedData.updated).toContain(commandFile);
  });

  test('returns exit code 1 with No config found on completely uninitialized directory', async () => {
    const res = await updateCommand({
      projectRoot,
      homeDir: fakeHome,
      dryRun: false,
      force: false,
      global: false,
      output: 'json',
      noCliUpdate: true,
    });
    expect(res.code).toBe(1);
    const data = res.data as { errors: string[] };
    expect(data.errors.join(' ')).toContain('No config found');
  });

  test('falls back to full reinstall with backup when install-state.json is missing (unknown version)', async () => {
    await initAndInstallProject('claude');
    await rm(join(projectRoot, '.codeconductor', 'install-state.json'));
    const councilPath = join(projectRoot, '.codeconductor', 'presets', 'council.yml');
    await writeFile(councilPath, 'name: legacy-council\n', 'utf-8');

    const checkRes = await updateCommand(
      {
        projectRoot,
        homeDir: fakeHome,
        dryRun: false,
        force: false,
        global: false,
        check: true,
        output: 'json',
        noCliUpdate: true,
      },
      { getLatestVersion: async () => packageJson.version }
    );
    expect(checkRes.code).toBe(0);
    const checkData = checkRes.data as { reinstallRequired: boolean; reinstallReason: string };
    expect(checkData.reinstallRequired).toBe(true);
    expect(checkData.reinstallReason).toBe('unknown-installed-version');

    const res = await updateCommand({
      projectRoot,
      homeDir: fakeHome,
      dryRun: false,
      force: false,
      global: false,
      output: 'json',
      noCliUpdate: true,
    });
    expect(res.code).toBe(0);
    const data = res.data as { mode: string; fallbackTriggered: boolean; fallbackReason: string; backupDir: string };
    expect(data.mode).toBe('reinstall');
    expect(data.fallbackTriggered).toBe(true);
    expect(data.fallbackReason).toBe('unknown-installed-version');
    expect(existsSync(data.backupDir)).toBe(true);
    expect(await readFile(join(data.backupDir, '.codeconductor', 'presets', 'council.yml'), 'utf-8')).toBe('name: legacy-council\n');
    expect(await readFile(councilPath, 'utf-8')).not.toBe('name: legacy-council\n');

    const state = await readInstallationState(projectRoot);
    expect(state?.harnessVersion).toBe(packageJson.version);
    expect(state?.targets.claude?.version).toBe(packageJson.version);
  });

  test('falls back to full reinstall with backup when installed version is too old (project and global)', async () => {
    await initAndInstallProject('claude');
    const statePath = join(projectRoot, '.codeconductor', 'install-state.json');
    const oldState = JSON.parse(await readFile(statePath, 'utf-8')) as Record<string, unknown>;
    oldState.harnessVersion = '0.5.0';
    oldState.cliVersion = '0.5.0';
    oldState.targets = { claude: { version: '0.5.0' } };
    await writeFile(statePath, JSON.stringify(oldState, null, 2), 'utf-8');

    const checkRes = await updateCommand(
      {
        projectRoot,
        homeDir: fakeHome,
        dryRun: false,
        force: false,
        global: false,
        check: true,
        output: 'json',
        noCliUpdate: true,
      },
      { getLatestVersion: async () => packageJson.version }
    );
    expect(checkRes.code).toBe(0);
    const checkData = checkRes.data as { reinstallRequired: boolean; reinstallReason: string };
    expect(checkData.reinstallRequired).toBe(true);
    expect(checkData.reinstallReason).toBe('version-too-old');

    const projRes = await updateCommand({
      projectRoot,
      homeDir: fakeHome,
      dryRun: false,
      force: false,
      global: false,
      output: 'json',
      noCliUpdate: true,
    });
    expect(projRes.code).toBe(0);
    const projData = projRes.data as { scope: string; mode: string; fallbackTriggered: boolean; fallbackReason: string; backupDir: string };
    expect(projData.scope).toBe('project');
    expect(projData.mode).toBe('reinstall');
    expect(projData.fallbackTriggered).toBe(true);
    expect(projData.fallbackReason).toBe('version-too-old');
    expect(existsSync(projData.backupDir)).toBe(true);

    const updatedProjState = await readInstallationState(projectRoot);
    expect(updatedProjState?.harnessVersion).toBe(packageJson.version);
    expect(updatedProjState?.targets.claude?.version).toBe(packageJson.version);

    // Global install with old minor version (1.4.0 vs 1.11.x -> gap > 3)
    const installGlobal = await installPresetCommand({
      projectRoot,
      homeDir: fakeHome,
      target: 'claude',
      dryRun: false,
      force: true,
      global: true,
      output: 'json',
      locale: 'en',
    });
    expect(installGlobal.code).toBe(0);
    const globalStatePath = join(fakeHome, '.codeconductor', 'install-state.json');
    const oldGlobalState = JSON.parse(await readFile(globalStatePath, 'utf-8')) as Record<string, unknown>;
    oldGlobalState.harnessVersion = '1.4.0';
    oldGlobalState.cliVersion = '1.4.0';
    oldGlobalState.targets = { claude: { version: '1.4.0' } };
    await writeFile(globalStatePath, JSON.stringify(oldGlobalState, null, 2), 'utf-8');

    const globalRes = await updateCommand({
      projectRoot,
      homeDir: fakeHome,
      dryRun: false,
      force: false,
      global: true,
      output: 'json',
      noCliUpdate: true,
    });
    expect(globalRes.code).toBe(0);
    const globalData = globalRes.data as { scope: string; mode: string; fallbackTriggered: boolean; fallbackReason: string; backupDir: string };
    expect(globalData.scope).toBe('global');
    expect(globalData.mode).toBe('reinstall');
    expect(globalData.fallbackTriggered).toBe(true);
    expect(globalData.fallbackReason).toBe('version-too-old');
    expect(existsSync(globalData.backupDir)).toBe(true);

    const updatedGlobalState = await readInstallationState(fakeHome);
    expect(updatedGlobalState?.harnessVersion).toBe(packageJson.version);
    expect(updatedGlobalState?.targets.claude?.version).toBe(packageJson.version);
  });

  test('falls back to full reinstall when per-target version is too old even if harnessVersion is current', async () => {
    await initAndInstallProject('claude');
    const statePath = join(projectRoot, '.codeconductor', 'install-state.json');
    const state = JSON.parse(await readFile(statePath, 'utf-8')) as Record<string, unknown>;
    state.harnessVersion = packageJson.version;
    state.cliVersion = packageJson.version;
    state.targets = { claude: { version: '1.4.0' } };
    await writeFile(statePath, JSON.stringify(state, null, 2), 'utf-8');

    const res = await updateCommand({
      projectRoot,
      homeDir: fakeHome,
      dryRun: false,
      force: false,
      global: false,
      output: 'json',
      noCliUpdate: true,
    });
    expect(res.code).toBe(0);
    const data = res.data as { mode: string; fallbackTriggered: boolean; fallbackReason: string; backupDir: string };
    expect(data.mode).toBe('reinstall');
    expect(data.fallbackTriggered).toBe(true);
    expect(data.fallbackReason).toBe('version-too-old');
    expect(existsSync(data.backupDir)).toBe(true);

    const updatedState = await readInstallationState(projectRoot);
    expect(updatedState?.targets.claude?.version).toBe(packageJson.version);
  });
});
