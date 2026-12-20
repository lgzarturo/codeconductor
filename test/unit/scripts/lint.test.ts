import { describe, expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { installGitHooks } from '../../../scripts/install-hooks';
import { lintSourceTree, lintTsconfigFiles } from '../../../scripts/lint';

const REPO_ROOT = resolve(import.meta.dir, '../../..');

describe('scripts/lint.ts', () => {
  test('passes a clean TypeScript file', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cc-lint-ok-'));
    try {
      await writeFile(join(dir, 'ok.ts'), 'export const n: number = 1;\n');
      const issues = await lintSourceTree(dir);
      expect(issues).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('flags any, double casts, and nested imports', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cc-lint-bad-'));
    try {
      await writeFile(
        join(dir, 'bad.ts'),
        [
          'export function f(x: any): void {',
          '  const y = x as unknown as string;',
          '  if (false) {',
          "    import { join } from 'node:path';",
          '    void join;',
          '  }',
          '}',
          '',
        ].join('\n'),
      );
      const issues = await lintSourceTree(dir);
      expect(issues.map((issue) => issue.rule).sort()).toEqual([
        'no-any',
        'no-as-unknown-as',
        'no-nested-import',
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('passes clean tsconfig.json and tsconfig.lib.json with relative paths', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cc-tsconfig-ok-'));
    try {
      await writeFile(
        join(dir, 'tsconfig.json'),
        JSON.stringify(
          {
            compilerOptions: {
              strict: true,
              paths: { '@/*': ['./src/*'] },
            },
          },
          null,
          2,
        ),
      );
      await writeFile(
        join(dir, 'tsconfig.lib.json'),
        JSON.stringify(
          {
            extends: './tsconfig.json',
            compilerOptions: { emitDeclarationOnly: true },
          },
          null,
          2,
        ),
      );
      expect(await lintTsconfigFiles(dir)).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('flags baseUrl in tsconfig.json and tsconfig.lib.json with exact line numbers', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cc-tsconfig-bad-'));
    try {
      await writeFile(
        join(dir, 'tsconfig.json'),
        ['{', '  "compilerOptions": {', '    "baseUrl": "."', '  }', '}', ''].join('\n'),
      );
      await writeFile(
        join(dir, 'tsconfig.lib.json'),
        [
          '{',
          '  "extends": "./tsconfig.json",',
          '  "compilerOptions": {',
          '    "strict": true,',
          '    "baseUrl": "./src"',
          '  }',
          '}',
          '',
        ].join('\n'),
      );
      const issues = await lintTsconfigFiles(dir);
      expect(issues).toEqual([
        {
          file: 'tsconfig.json',
          line: 3,
          rule: 'no-tsconfig-baseurl',
          excerpt: '"baseUrl": "."',
        },
        {
          file: 'tsconfig.lib.json',
          line: 5,
          rule: 'no-tsconfig-baseurl',
          excerpt: '"baseUrl": "./src"',
        },
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('flags baseUrl in single-line minified JSON', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cc-tsconfig-min-'));
    try {
      await writeFile(
        join(dir, 'tsconfig.json'),
        '{"compilerOptions":{"baseUrl":"."}}',
      );
      const issues = await lintTsconfigFiles(dir);
      expect(issues).toHaveLength(1);
      expect(issues[0]?.rule).toBe('no-tsconfig-baseurl');
      expect(issues[0]?.line).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('ignores commented-out baseUrl and string values containing baseUrl', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cc-tsconfig-comments-'));
    try {
      await writeFile(
        join(dir, 'tsconfig.json'),
        [
          '{',
          '  "compilerOptions": {',
          '    // "baseUrl": ".",',
          '    /* "baseUrl": ".", */',
          '    /*',
          '    "baseUrl": ".",',
          '    */',
          '    "note": "baseUrl"',
          '  }',
          '}',
          '',
        ].join('\n'),
      );
      expect(await lintTsconfigFiles(dir)).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('pre-commit hook and scripts/install-hooks.ts', () => {
  test('tracked .githooks/pre-commit is executable and runs lint and typecheck', async () => {
    const hookPath = join(REPO_ROOT, '.githooks', 'pre-commit');
    expect(() => accessSync(hookPath, constants.X_OK)).not.toThrow();
    const content = await readFile(hookPath, 'utf-8');
    expect(content).toContain('bun run lint');
    expect(content).toContain('bun run typecheck');
  });

  test('installGitHooks configures core.hooksPath when .githooks exists and skips otherwise', async () => {
    const repo = await mkdtemp(join(tmpdir(), 'cc-hooks-install-'));
    try {
      execFileSync('git', ['init'], { cwd: repo, stdio: 'ignore' });
      expect(installGitHooks(repo)).toBe(false);

      await mkdir(join(repo, '.githooks'), { recursive: true });
      expect(installGitHooks(repo)).toBe(true);
      const hooksPath = execFileSync(
        'git',
        ['config', '--local', '--get', 'core.hooksPath'],
        { cwd: repo, encoding: 'utf-8' },
      ).trim();
      expect(hooksPath).toBe('.githooks');
    } finally {
      await rm(repo, { recursive: true, force: true });
    }
  });

  test('pre-commit hook blocks commit when tsconfig.json contains baseUrl', async () => {
    const repo = await mkdtemp(join(tmpdir(), 'cc-hooks-block-'));
    try {
      execFileSync('git', ['init'], { cwd: repo, stdio: 'ignore' });
      execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: repo });
      execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: repo });

      const hooksDir = join(repo, '.githooks');
      await mkdir(hooksDir, { recursive: true });
      const hookFile = join(hooksDir, 'pre-commit');
      const scriptPath = join(REPO_ROOT, 'scripts', 'lint.ts');
      await writeFile(
        hookFile,
        [
          '#!/usr/bin/env sh',
          'set -eu',
          `bun -e "import { lintTsconfigFiles } from '${scriptPath}'; const issues = await lintTsconfigFiles(process.cwd()); if (issues.length > 0) { console.error(issues); process.exit(1); }"`,
          '',
        ].join('\n'),
        { mode: 0o755 },
      );

      expect(installGitHooks(repo)).toBe(true);

      await writeFile(
        join(repo, 'tsconfig.json'),
        '{\n  "compilerOptions": {\n    "baseUrl": "."\n  }\n}\n',
      );
      execFileSync('git', ['add', 'tsconfig.json'], { cwd: repo });

      let blocked = false;
      try {
        execFileSync('git', ['commit', '-m', 'test: should fail'], {
          cwd: repo,
          stdio: 'pipe',
        });
      } catch {
        blocked = true;
      }
      expect(blocked).toBe(true);
    } finally {
      await rm(repo, { recursive: true, force: true });
    }
  });
});
