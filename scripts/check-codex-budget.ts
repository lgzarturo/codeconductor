import { execFileSync } from 'node:child_process';

const bytes = (text: string) => Buffer.byteLength(text.replace(/\r\n/g, '\n'));

export function checkGrowth(base: string, candidate: string, previousLog: string, currentLog: string) {
  const before = bytes(base);
  const after = bytes(candidate);
  if (after * 10 <= before * 11) return;

  const oldLines = new Set(previousLog.split(/\r?\n/).map(line => line.trim()));
  const justified = currentLog.split(/\r?\n/).some(line => {
    const entry = line.trim();
    const reason = entry.match(/^- Context-budget:\s*(.+)$/)?.[1];
    return !oldLines.has(entry) && reason && reason.replace(/\s/g, '').length >= 20;
  });
  if (!justified) {
    throw new Error(`Codex bootstrap grew over 10% (${before} → ${after} bytes). Explain why in a new "- Context-budget: …" entry in CHANGELOG.md.`);
  }
}

if (import.meta.main) {
  const base = process.env.PR_BASE_SHA ?? '';
  if (!/^[a-f0-9]{40}$/.test(base)) throw new Error('Expected PR_BASE_SHA to be a full commit SHA');
  const read = (ref: string, path: string) =>
    execFileSync('git', ['show', `${ref}:${path}`], { encoding: 'utf8' });
  const file = 'presets/codex/AGENTS.md';
  checkGrowth(read(base, file), read('HEAD', file), read(base, 'CHANGELOG.md'), read('HEAD', 'CHANGELOG.md'));
}
