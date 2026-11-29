import { describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '../../../..');
const SUITES = ['test/unit/core/hooks/hook-dispatch.test.ts', 'test/unit/core/hooks/hook-scope.test.ts'];

describe('hook router tests isolate inherited stdin', () => {
  for (const stdin of ['pipe', 'ignore'] as const) {
    test(`dispatch and scope finish with inherited ${stdin} stdin`, async () => {
      const child = Bun.spawn([process.execPath, 'test', ...SUITES], {
        cwd: ROOT,
        stdin,
        stdout: 'pipe',
        stderr: 'pipe',
      });
      // Drain concurrently: a full output pipe must not mask the stdin regression.
      const stdout = new Response(child.stdout).text();
      const stderr = new Response(child.stderr).text();
      let timedOut = false;
      const timeout = setTimeout(() => { timedOut = true; child.kill(); }, 4500);
      try {
        const code = await child.exited;
        const output = `${await stdout}\n${await stderr}`;
        expect(timedOut, output).toBe(false);
        expect(code, output).toBe(0);
      } finally {
        clearTimeout(timeout);
        if (stdin === 'pipe') child.stdin?.end();
      }
    });
  }
});

for (const [payload, expected] of [
  [JSON.stringify({ tool_name: 'Edit', tool_input: { file_path: 'test/a.test.ts' } }), 0],
  ['{ invalid json', 2],
] as const) {
  test(`hook CLI preserves stdin payload handling (${expected})`, async () => {
    const child = Bun.spawn([process.execPath, 'run', 'src/cli/main.ts', 'hook', 'pre-tool', '--output', 'json'], {
      cwd: ROOT, stdin: 'pipe', stdout: 'pipe', stderr: 'pipe',
    });
    child.stdin.write(payload);
    child.stdin.end();
    const [code, stdout] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()]);
    expect(code).toBe(expected);
    expect(JSON.parse(stdout).success).toBe(expected === 0);
  });
}
