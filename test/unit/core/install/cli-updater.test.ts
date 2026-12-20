import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  assessInstalledVersion,
  buildForwardedUpdateArgs,
  compareSemver,
  detectExecutionContext,
  detectProjectPackageManager,
  findProjectDependencySection,
  isValidSemver,
  upgradeAndReexecCli,
  type CommandExecutionResult,
} from '../../../../src/core/install/cli-updater';

describe('cli-updater', () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'cc-cli-updater-'));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  test('isValidSemver accepts strict semver and rejects unsafe strings', () => {
    expect(isValidSemver('1.11.3')).toBe(true);
    expect(isValidSemver('2.0.0-alpha.1')).toBe(true);
    expect(isValidSemver('1.2.3-rc.1')).toBe(true);

    expect(isValidSemver('1.0.0; rm -rf /')).toBe(false);
    expect(isValidSemver('v1.2.3')).toBe(false);
    expect(isValidSemver('1.2')).toBe(false);
    expect(isValidSemver('latest')).toBe(false);
    expect(isValidSemver('')).toBe(false);
  });

  test('compareSemver orders release, minor, patch, and prerelease properly', () => {
    expect(compareSemver('1.11.3', '1.11.3')).toBe(0);
    expect(compareSemver('1.11.3', '1.12.0')).toBe(-1);
    expect(compareSemver('2.0.0', '1.99.99')).toBe(1);
    expect(compareSemver('1.0.0', '1.0.0-alpha.1')).toBe(1);
    expect(compareSemver('1.0.0-alpha.1', '1.0.0-alpha.2')).toBe(-1);
    expect(compareSemver('1.0.0-alpha.2', '1.0.0-alpha.10')).toBe(-1);
    expect(compareSemver('1.0.0-alpha.1', '1.0.0-beta.1')).toBe(-1);
    expect(() => compareSemver('invalid', '1.0.0')).toThrow();
  });

  test('assessInstalledVersion flags unknown and too-old versions for reinstall', () => {
    expect(assessInstalledVersion(null, '1.11.3')).toEqual({
      requiresReinstall: true,
      reason: 'unknown-installed-version',
      installedVersion: null,
      targetVersion: '1.11.3',
    });
    expect(assessInstalledVersion(undefined, '1.11.3')).toEqual({
      requiresReinstall: true,
      reason: 'unknown-installed-version',
      installedVersion: null,
      targetVersion: '1.11.3',
    });
    expect(assessInstalledVersion('legacy', '1.11.3')).toEqual({
      requiresReinstall: true,
      reason: 'unknown-installed-version',
      installedVersion: 'legacy',
      targetVersion: '1.11.3',
    });
    expect(assessInstalledVersion('0.5.0', '1.11.3')).toEqual({
      requiresReinstall: true,
      reason: 'version-too-old',
      installedVersion: '0.5.0',
      targetVersion: '1.11.3',
    });
    expect(assessInstalledVersion('1.2.0', '1.4.0')).toEqual({
      requiresReinstall: true,
      reason: 'version-too-old',
      installedVersion: '1.2.0',
      targetVersion: '1.4.0',
    });
    expect(assessInstalledVersion('1.7.0', '1.11.3')).toEqual({
      requiresReinstall: true,
      reason: 'version-too-old',
      installedVersion: '1.7.0',
      targetVersion: '1.11.3',
    });
    expect(assessInstalledVersion('1.11.3', '2.0.0')).toEqual({
      requiresReinstall: true,
      reason: 'version-too-old',
      installedVersion: '1.11.3',
      targetVersion: '2.0.0',
    });
    expect(assessInstalledVersion('1.8.0', '1.11.3')).toEqual({
      requiresReinstall: false,
      installedVersion: '1.8.0',
      targetVersion: '1.11.3',
    });
    expect(assessInstalledVersion('1.11.3', '1.11.3')).toEqual({
      requiresReinstall: false,
      installedVersion: '1.11.3',
      targetVersion: '1.11.3',
    });
  });

  test('detectExecutionContext detects dev .ts entrypoints', () => {
    expect(detectExecutionContext('/repo/src/cli/main.ts')).toBe('dev');
  });

  test('detectProjectPackageManager detects lockfiles', async () => {
    expect(await detectProjectPackageManager(root)).toBe('npm');

    await writeFile(join(root, 'yarn.lock'), '');
    expect(await detectProjectPackageManager(root)).toBe('yarn');

    await writeFile(join(root, 'pnpm-lock.yaml'), '');
    expect(await detectProjectPackageManager(root)).toBe('pnpm');

    await writeFile(join(root, 'bun.lock'), '');
    expect(await detectProjectPackageManager(root)).toBe('bun');
  });

  test('findProjectDependencySection detects dependencies vs devDependencies', async () => {
    expect(await findProjectDependencySection(root, 'cc-codeconductor')).toBeNull();

    await writeFile(
      join(root, 'package.json'),
      JSON.stringify({ name: 'app', devDependencies: { 'cc-codeconductor': '^1.0.0' } })
    );
    expect(await findProjectDependencySection(root, 'cc-codeconductor')).toBe('devDependencies');

    await writeFile(
      join(root, 'package.json'),
      JSON.stringify({ name: 'app', dependencies: { 'cc-codeconductor': '^1.0.0' } })
    );
    expect(await findProjectDependencySection(root, 'cc-codeconductor')).toBe('dependencies');
  });

  test('buildForwardedUpdateArgs preserves flags and prevents recursion', () => {
    expect(
      buildForwardedUpdateArgs({ global: true, force: true, reinstall: true, target: 'claude' })
    ).toEqual([
      'update',
      '--no-cli-update',
      '--output',
      'json',
      '--global',
      '--force',
      '--reinstall',
      '--target',
      'claude',
    ]);
  });

  test('skips when disabled, reexec guard is active, local dev, offline, or invalid version', async () => {
    const base = {
      packageName: 'cc-codeconductor',
      currentVersion: '1.11.3',
      global: false,
      projectRoot: root,
      dryRun: false,
      force: false,
      reinstall: false,
      noCliUpdate: false,
    };

    expect(await upgradeAndReexecCli({ ...base, noCliUpdate: true })).toEqual({
      status: 'skipped',
      reason: 'disabled',
    });

    expect(
      await upgradeAndReexecCli(base, {
        env: { CC_UPDATE_REEXEC: '1' },
        executionContext: 'global',
        getLatestVersion: async () => '1.12.0',
      })
    ).toEqual({ status: 'skipped', reason: 'reexec-guard' });

    expect(
      await upgradeAndReexecCli(base, {
        env: {},
        executionContext: 'dev',
        getLatestVersion: async () => '1.12.0',
      })
    ).toEqual({ status: 'skipped', reason: 'local-dev' });

    expect(
      await upgradeAndReexecCli(base, {
        env: {},
        executionContext: 'global',
        getLatestVersion: async () => null,
      })
    ).toEqual({ status: 'skipped', reason: 'registry-unavailable' });

    expect(
      await upgradeAndReexecCli(base, {
        env: {},
        executionContext: 'global',
        getLatestVersion: async () => '1.12.0; evil',
      })
    ).toEqual({ status: 'skipped', reason: 'invalid-version' });

    expect(
      await upgradeAndReexecCli(base, {
        env: {},
        executionContext: 'global',
        getLatestVersion: async () => '1.11.3',
      })
    ).toEqual({ status: 'up-to-date', currentVersion: '1.11.3', latestVersion: '1.11.3' });
  });

  test('global upgrade runs npm install -g then re-execs with CC_UPDATE_REEXEC=1', async () => {
    const calls: Array<{ cmd: string; args: readonly string[]; reexec: string | undefined }> = [];
    const result = await upgradeAndReexecCli(
      {
        packageName: 'cc-codeconductor',
        currentVersion: '1.11.3',
        global: true,
        projectRoot: root,
        dryRun: false,
        force: false,
        reinstall: false,
        target: 'claude',
        noCliUpdate: false,
      },
      {
        env: {},
        executionContext: 'global',
        getLatestVersion: async () => '1.12.0',
        execCommand: (cmd, args, opts): CommandExecutionResult => {
          calls.push({ cmd, args, reexec: opts.env.CC_UPDATE_REEXEC });
          if (cmd === 'cc-codeconductor') {
            return {
              status: 0,
              stdout: JSON.stringify({ success: true, command: 'update', message: 'Updated successfully' }),
              stderr: '',
            };
          }
          return { status: 0, stdout: '', stderr: '' };
        },
      }
    );

    expect(result.status).toBe('reexecuted');
    if (result.status === 'reexecuted') {
      expect(result.method).toBe('npm-global');
      expect(result.from).toBe('1.11.3');
      expect(result.to).toBe('1.12.0');
      expect(result.childCode).toBe(0);
    }
    expect(calls).toEqual([
      { cmd: 'npm', args: ['install', '-g', 'cc-codeconductor@1.12.0'], reexec: '1' },
      {
        cmd: 'cc-codeconductor',
        args: ['update', '--no-cli-update', '--output', 'json', '--global', '--target', 'claude'],
        reexec: '1',
      },
    ]);
  });

  test('global bun upgrade falls back to bunx when bun add -g fails', async () => {
    const calls: string[] = [];
    const result = await upgradeAndReexecCli(
      {
        packageName: 'cc-codeconductor',
        currentVersion: '1.11.3',
        global: true,
        projectRoot: root,
        dryRun: false,
        force: false,
        reinstall: false,
        noCliUpdate: false,
      },
      {
        env: {},
        executionContext: 'bun',
        getLatestVersion: async () => '1.12.0',
        execCommand: (cmd, args): CommandExecutionResult => {
          calls.push(`${cmd} ${args.join(' ')}`);
          if (cmd === 'bun') {
            return { status: 1, stdout: '', stderr: 'EACCES permission denied' };
          }
          return {
            status: 0,
            stdout: JSON.stringify({ success: true, command: 'update' }),
            stderr: '',
          };
        },
      }
    );

    expect(result.status).toBe('reexecuted');
    if (result.status === 'reexecuted') {
      expect(result.method).toBe('bunx');
    }
    expect(calls).toEqual([
      'bun add -g cc-codeconductor@1.12.0',
      'bunx cc-codeconductor@1.12.0 update --no-cli-update --output json --global',
    ]);
  });

  test('project upgrade uses detected PM when package is in package.json', async () => {
    await writeFile(
      join(root, 'package.json'),
      JSON.stringify({ name: 'app', devDependencies: { 'cc-codeconductor': '^1.11.0' } })
    );
    await writeFile(join(root, 'pnpm-lock.yaml'), 'lockfileVersion: 9.0\n');
    const binDir = join(root, 'node_modules', '.bin');
    await mkdir(binDir, { recursive: true });
    await writeFile(join(binDir, 'cc-codeconductor'), '');

    const calls: Array<{ cmd: string; args: readonly string[] }> = [];
    const result = await upgradeAndReexecCli(
      {
        packageName: 'cc-codeconductor',
        currentVersion: '1.11.3',
        global: false,
        projectRoot: root,
        dryRun: false,
        force: false,
        reinstall: false,
        noCliUpdate: false,
      },
      {
        env: {},
        executionContext: 'local',
        getLatestVersion: async () => '1.12.0',
        execCommand: (cmd, args): CommandExecutionResult => {
          calls.push({ cmd, args });
          if (cmd.endsWith('cc-codeconductor')) {
            return { status: 0, stdout: JSON.stringify({ success: true }), stderr: '' };
          }
          return { status: 0, stdout: '', stderr: '' };
        },
      }
    );

    expect(result.status).toBe('reexecuted');
    if (result.status === 'reexecuted') {
      expect(result.method).toBe('pnpm-project');
    }
    expect(calls[0]).toEqual({ cmd: 'pnpm', args: ['add', '-D', 'cc-codeconductor@1.12.0'] });
    expect(calls[1].cmd).toBe(join(binDir, 'cc-codeconductor'));
  });

  test('project upgrade uses npx --yes directly when package is not in package.json', async () => {
    await writeFile(join(root, 'package.json'), JSON.stringify({ name: 'app' }));
    const calls: Array<{ cmd: string; args: readonly string[] }> = [];

    const result = await upgradeAndReexecCli(
      {
        packageName: 'cc-codeconductor',
        currentVersion: '1.11.3',
        global: false,
        projectRoot: root,
        dryRun: false,
        force: false,
        reinstall: false,
        noCliUpdate: false,
      },
      {
        env: {},
        executionContext: 'npx',
        getLatestVersion: async () => '1.12.0',
        execCommand: (cmd, args): CommandExecutionResult => {
          calls.push({ cmd, args });
          return { status: 0, stdout: JSON.stringify({ success: true }), stderr: '' };
        },
      }
    );

    expect(result.status).toBe('reexecuted');
    expect(calls).toEqual([
      {
        cmd: 'npx',
        args: ['--yes', 'cc-codeconductor@1.12.0', 'update', '--no-cli-update', '--output', 'json'],
      },
    ]);
  });

  test('dry-run returns planned commands without executing anything', async () => {
    let executed = false;
    const result = await upgradeAndReexecCli(
      {
        packageName: 'cc-codeconductor',
        currentVersion: '1.11.3',
        global: true,
        projectRoot: root,
        dryRun: true,
        force: false,
        reinstall: false,
        noCliUpdate: false,
      },
      {
        env: {},
        executionContext: 'global',
        getLatestVersion: async () => '1.12.0',
        execCommand: () => {
          executed = true;
          return { status: 0, stdout: '', stderr: '' };
        },
      }
    );

    expect(executed).toBe(false);
    expect(result.status).toBe('dry-run');
    if (result.status === 'dry-run') {
      expect(result.method).toBe('npm-global');
      expect(result.plannedCommands.length).toBe(2);
    }
  });
});
