import { expect, test } from 'bun:test';
import { checkGrowth } from '../scripts/check-codex-budget';

test('accepts 10% inclusive and normalizes line endings before counting UTF-8 bytes', () => {
  const base = 'é'.repeat(4) + 'a\n';
  expect(() => checkGrowth(base, base.replace('\n', 'b\r\n'), '', '')).not.toThrow();
  expect(() => checkGrowth(base, base + 'é', '', '')).toThrow('10%');
});

test('only a new changelog rationale can justify larger increases', () => {
  const reason = '- Context-budget: Keep mandatory security checks visible at startup.';
  for (const line of ['', '- Context-budget: TBD', 'Context-budget:     ', 'General change']) {
    expect(() => checkGrowth('abc', 'abcd', '', line)).toThrow('10%');
  }
  expect(() => checkGrowth('abc', 'abcd', reason, 'New section\n' + reason)).toThrow('10%');
  expect(() => checkGrowth('abc', 'abcd', '', reason)).not.toThrow();
});
