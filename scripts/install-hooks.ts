#!/usr/bin/env bun
/**
 * Stdlib-first Git hooks installer.
 * Points local `core.hooksPath` to the tracked `.githooks` directory.
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = join(import.meta.dir, '..');

export function installGitHooks(root = ROOT): boolean {
  if (!existsSync(join(root, '.githooks'))) {
    return false;
  }

  const gitCheck = spawnSync('git', ['rev-parse', '--git-dir'], {
    cwd: root,
    stdio: 'ignore',
  });
  if (gitCheck.status !== 0) {
    return false;
  }

  const result = spawnSync('git', ['config', 'core.hooksPath', '.githooks'], {
    cwd: root,
    stdio: 'inherit',
  });
  return result.status === 0;
}

if (import.meta.main) {
  installGitHooks();
}
