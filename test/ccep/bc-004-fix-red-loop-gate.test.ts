import { describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '../..');
const FIX_COMMAND_PATH = 'presets/claude/commands/cc/fix.md';

describe('BC-004: red loop gate in /cc:fix', () => {
  test('gate blocks routing (Step 3) until a reproducible command has run', async () => {
    const content = await readFile(resolve(ROOT, FIX_COMMAND_PATH), 'utf-8');

    const gateHeading = content.search(/## Step 2\.5 — .*[Rr]ed loop/);
    const routeHeading = content.search(/## Step 3 — Route by risk/);

    expect(gateHeading, 'gate step must exist').toBeGreaterThan(-1);
    expect(routeHeading, 'route by risk step must exist').toBeGreaterThan(-1);
    expect(gateHeading).toBeLessThan(routeHeading);
    expect(content).toMatch(/do not proceed to Step 3/i);
  });

  test('gate requires the loop to be deterministic and assert the exact user symptom', async () => {
    const content = await readFile(resolve(ROOT, FIX_COMMAND_PATH), 'utf-8');
    const gateSection = content.slice(
      content.search(/## Step 2\.5 — .*[Rr]ed loop/),
      content.search(/## Step 3 — Route by risk/),
    );

    expect(gateSection).toMatch(/deterministic/i);
    expect(gateSection).toMatch(/exact.*symptom|symptom.*exact/i);
  });

  test('captures RED and GREEN with a single Task Card ID via the runner', async () => {
    const content = await readFile(resolve(ROOT, FIX_COMMAND_PATH), 'utf-8');
    expect(content).toContain('unique Task Card ID');
    expect(content).toContain('tdd capture --task <id> --phase red --command "<reproduction command>"');
    expect(content).toContain('tdd capture --task <id> --phase green --command "<reproduction command>"');
    expect(content).toContain('rdd capture --task <id>');
    expect(content).toContain('rdd verify --receipt <receiptId>');
    expect(content).not.toContain('EvidenceSchema');
    expect(content).not.toContain('cc verify --task');
  });
});
