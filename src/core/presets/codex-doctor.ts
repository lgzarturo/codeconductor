import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'smol-toml';
import { inspectLegacyCodexSkills } from './codex-migration';
import { loadModelConfig } from './manifest-loader';

/** Inspect installed discovery locations without inference or client credentials. */
export async function validateCodexDiscovery(baseDir: string): Promise<string[]> {
  try { await access(join(baseDir, '.codex')); } catch { return []; }
  const issues: string[] = [];
  const roles = Object.keys((await loadModelConfig('codex')).agents);
  for (const role of roles) {
    const path = join(baseDir, '.codex/agents', `cc-${role}.toml`);
    try {
      const agent = parse(await readFile(path, 'utf8'));
      if (agent.name !== `cc-${role}` || typeof agent.description !== 'string'
        || typeof agent.developer_instructions !== 'string' || typeof agent.model !== 'string') {
        issues.push(`${path}: incomplete native agent contract`);
      }
    } catch { issues.push(`${path}: missing or invalid native agent TOML`); }
  }
  for (const path of ['AGENTS.md', '.codex/AGENTS.md', '.agents/skills/cc-feature/SKILL.md']) {
    try { await access(join(baseDir, path)); }
    catch { issues.push(`${join(baseDir, path)}: missing Codex discovery entry`); }
  }
  const legacySkills = await inspectLegacyCodexSkills(baseDir);
  if (legacySkills.retired.length > 0 || legacySkills.conflicts.length > 0) {
    issues.push('Legacy .codex/skills files remain; reconcile verified ownership and hashes before migrating.');
  }
  return issues;
}
