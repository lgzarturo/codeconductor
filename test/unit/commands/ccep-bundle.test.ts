import { describe, expect, test } from 'bun:test';
import { ccepCommand } from '../../../src/commands/ccep.command';

describe('ccep bundle', () => {
  test('returns profile plus one compiled prompt per phase in a single call', async () => {
    const result = await ccepCommand({
      subcommand: 'bundle',
      projectRoot: process.cwd(),
      output: 'json',
      command: 'feature',
      userRequest: 'Add loyalty benefits',
    });
    expect(result.code).toBe(0);
    const data = result.data as {
      success: boolean;
      command: string;
      profile: { id: string; phases: Array<{ id: string }> };
      phases: Array<{ id: string; role: string; prompt: string }>;
    };
    expect(data.success).toBe(true);
    expect(data.command).toBe('ccep bundle');
    expect(data.profile.phases.length).toBeGreaterThan(0);
    expect(data.phases.map((p) => p.id)).toEqual(
      data.profile.phases.map((p) => p.id),
    );
    for (const phase of data.phases) {
      expect(phase.prompt.length).toBeGreaterThan(0);
      expect(phase.role.length).toBeGreaterThan(0);
    }
  });

  test('exit 1 on unknown workflow command', async () => {
    const result = await ccepCommand({
      subcommand: 'bundle',
      projectRoot: process.cwd(),
      output: 'json',
      command: 'nope',
    });
    expect(result.code).toBe(1);
    expect((result.data as { success: boolean }).success).toBe(false);
  });

  test('exit 1 when --command is missing', async () => {
    const result = await ccepCommand({
      subcommand: 'bundle',
      projectRoot: process.cwd(),
      output: 'json',
    });
    expect(result.code).toBe(1);
  });
});
