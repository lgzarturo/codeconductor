import { describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {
  bodyFrom,
  descriptionFrom,
  renderCodexSkill,
  renderGeminiToml,
  rewriteCodexCrossReferences,
  rewriteSkillsPath,
  rewriteTaskToolInvocation,
  SHARED_WORKFLOW_COMMANDS,
} from '../../../scripts/render-agent-commands';
import { WORKFLOW_COMMANDS } from '../../../src/core/presets/workflow-commands';

const ROOT = resolve(import.meta.dir, '../../..');

/** Reproduces readNormalizedSource's CRLF→LF normalization on an inline fixture. */
function normalize(md: string): string {
  return md.replace(/\r\n/g, '\n');
}

describe('scripts/render-agent-commands.ts', () => {
  describe('descriptionFrom', () => {
    test('folds a multi-line "[cc: alias] ..." YAML block into one sentence', () => {
      const md = normalize(
        '---\r\ndescription: >-\r\n  [cc: alias] Run the thing — does X,\r\n  Y, and Z.\r\n---\r\n\r\n# Heading\r\n'
      );
      expect(descriptionFrom(md, 'thing')).toBe('Run the thing — does X, Y, and Z.');
    });

    test('folds a single-line description with no [cc: alias] marker', () => {
      const md = normalize('---\r\ndescription: Council-driven workflow with CCEP-1 bootstrap\r\n---\r\n\r\nBody\r\n');
      expect(descriptionFrom(md, 'council')).toBe('Council-driven workflow with CCEP-1 bootstrap');
    });

    test('falls back to a generic description when there is no frontmatter fence', () => {
      const md = '# No frontmatter here\n\nJust body text.\n';
      expect(descriptionFrom(md, 'pagespeed')).toBe('CodeConductor pagespeed workflow');
    });

    test('falls back to a generic description when the folded value is empty', () => {
      const md = '---\ndescription:\n---\n\nBody\n';
      expect(descriptionFrom(md, 'empty')).toBe('CodeConductor empty workflow');
    });
  });

  describe('bodyFrom', () => {
    test('strips the frontmatter block and leaves the body untouched', () => {
      const md = normalize('---\r\ndescription: >-\r\n  [cc: alias] X\r\n---\r\n\r\n# Heading\r\n\r\nBody text.\r\n');
      expect(bodyFrom(md)).toBe('# Heading\n\nBody text.');
    });

    test('returns the input unchanged when there is no frontmatter fence to strip', () => {
      const md = '# No frontmatter\n\nBody.\n';
      expect(bodyFrom(md)).toBe('# No frontmatter\n\nBody.');
    });
  });

  describe('rewriteCodexCrossReferences', () => {
    test('rewrites a named cross-reference to the $cc- spelling', () => {
      expect(rewriteCodexCrossReferences('Delegates to the `/cc:tdd-cycle` state machine.')).toBe(
        'Delegates to the `$cc-tdd-cycle` state machine.'
      );
    });

    test('rewrites the bare `/cc:` self-reference form', () => {
      expect(rewriteCodexCrossReferences('Report the next `/cc:` command.')).toBe(
        'Report the next `$cc-` command.'
      );
    });

    test('rewrites every occurrence, including several in one line', () => {
      expect(
        rewriteCodexCrossReferences('Recommend `/cc:feature` or `/cc:fix` if the spike should become real work.')
      ).toBe('Recommend `$cc-feature` or `$cc-fix` if the spike should become real work.');
    });

    test('leaves non-backtick-wrapped colon syntax untouched', () => {
      // Only the exact `/cc:name` pattern (as authored throughout the
      // cursor source) is rewritten — this is not a general colon-to-hyphen
      // text transform.
      expect(rewriteCodexCrossReferences('See /cc:feature in the docs.')).toBe('See /cc:feature in the docs.');
    });
  });

  describe('rewriteTaskToolInvocation', () => {
    test('rewrites the single-role form for gemini, pointing at its own agent file', () => {
      expect(
        rewriteTaskToolInvocation('Invoke the `architect` subagent via the Task tool.', 'gemini')
      ).toBe('Adopt the `architect` role as defined in `.gemini/agents/architect.md`.');
    });

    test('rewrites the single-role form for codex to its native agent', () => {
      expect(
        rewriteTaskToolInvocation('Invoke the `architect` subagent via the Task tool.', 'codex')
      ).toBe('Spawn the native `cc-architect` agent with the compiled prompt for this phase.');
    });

    test('preserves a lowercase mid-sentence "invoke"', () => {
      expect(
        rewriteTaskToolInvocation(
          'Then invoke the `repo-explorer` subagent via the Task tool to map modules.',
          'codex'
        )
      ).toBe('Then spawn the native `cc-repo-explorer` agent with the compiled prompt for this phase to map modules.');
    });

    test('rewrites the two-role "X then Y" form', () => {
      expect(
        rewriteTaskToolInvocation('Invoke `contract-builder` then `architect` via the Task tool.', 'gemini')
      ).toBe(
        'Adopt the `contract-builder` role as defined in `.gemini/agents/contract-builder.md`, ' +
          'then the `architect` role as defined in `.gemini/agents/architect.md`.'
      );
    });

    test('leaves text with no Task tool mention untouched', () => {
      expect(rewriteTaskToolInvocation('Run the tests and report the result.', 'gemini')).toBe(
        'Run the tests and report the result.'
      );
    });

    test('Codex preserves dependent role ordering and rewrites short role invocations', () => {
      const result = rewriteTaskToolInvocation('Invoke `contract-builder` then `architect` via the Task tool. Invoke `tester` with the plan.', 'codex');
      expect(result).toContain('`cc-contract-builder`');
      expect(result).toContain('after it completes');
      expect(result).toContain('`cc-architect`');
      expect(result).toContain('`cc-tester`');
      expect(result).not.toContain('Task tool');
    });
  });

  describe('rewriteSkillsPath', () => {
    test('rewrites .cursor/skills/ to .gemini/skills/ for gemini', () => {
      expect(rewriteSkillsPath('see `.cursor/skills/security-*/SKILL.md`', 'gemini')).toBe(
        'see `.gemini/skills/security-*/SKILL.md`'
      );
    });

    test('rewrites .cursor/skills/ to .agents/skills/ for codex', () => {
      expect(rewriteSkillsPath('Apply `.cursor/skills/openspec/SKILL.md`', 'codex')).toBe(
        'Apply `.agents/skills/openspec/SKILL.md`'
      );
    });

    test('rewrites every occurrence in the body', () => {
      expect(
        rewriteSkillsPath('`.cursor/skills/a/SKILL.md` and `.cursor/skills/b/SKILL.md`', 'gemini')
      ).toBe('`.gemini/skills/a/SKILL.md` and `.gemini/skills/b/SKILL.md`');
    });

    test('leaves text with no cursor skills path untouched', () => {
      expect(rewriteSkillsPath('Run the tests and report the result.', 'codex')).toBe(
        'Run the tests and report the result.'
      );
    });
  });

  describe('renderGeminiToml', () => {
    test('produces the expected TOML with $ARGUMENTS rewritten to {{args}}', () => {
      const md = normalize(
        '---\r\ndescription: >-\r\n  [cc: alias] Do the thing.\r\n---\r\n\r\n# Thing\r\n\r\nRequest: $ARGUMENTS\r\n'
      );
      expect(renderGeminiToml('thing', md)).toBe(
        'description = "Do the thing."\n\nprompt = """\n# Thing\n\nRequest: {{args}}\n"""\n'
      );
    });

    test('escapes backslashes and closing triple-quotes in the body', () => {
      const md = '---\ndescription: Has odd chars\n---\n\nA \\ backslash and a """ sequence.\n';
      const toml = renderGeminiToml('odd', md);
      expect(toml).toContain('A \\\\ backslash');
      expect(toml).toContain("a ''' sequence");
    });
  });

  describe('renderCodexSkill', () => {
    test('produces the expected SKILL.md and rewrites the self-reference spelling', () => {
      const md = normalize(
        '---\r\ndescription: >-\r\n  [cc: alias] Do the thing.\r\n---\r\n\r\n# Thing\r\n\r\n4. Next command spelling on this runner: `/cc:thing`\r\n'
      );
      const result = renderCodexSkill('thing', md);
      expect(result).toContain('name: cc-thing\ndescription: Do the thing.');
      expect(result).toContain('Invoke as `$cc-thing`.');
      expect(result).toContain('# Thing\n\n4. Next command spelling on this runner: `$cc-thing`');
      expect(result).toContain('compiled `prompt`');
      expect(result).toContain('dependencies');
      expect(result).not.toMatch(/GPT-|gpt-[0-9]/);
    });
  });

  describe('generated Gemini/Codex commands never mention the Task tool', () => {
    // Neither runner has one (src/presets/targets/{gemini,codex}.yml). Left
    // unrewritten, the model is told to use a tool that does not exist for it.
    for (const cmd of WORKFLOW_COMMANDS) {
      test(`${cmd}: no "Task tool" mention in either rendered artifact`, async () => {
        const toml = await readFile(join(ROOT, 'presets/gemini/commands/cc', `${cmd}.toml`), 'utf-8');
        const skill = await readFile(join(ROOT, 'presets/codex/skills', `cc-${cmd}`, 'SKILL.md'), 'utf-8');
        expect(toml).not.toContain('Task tool');
        expect(skill).not.toContain('Task tool');
      });
    }
  });

  describe('shared Codex/Antigravity discovery entries', () => {
    for (const cmd of SHARED_WORKFLOW_COMMANDS) {
      test(`${cmd}: identical dispatcher chooses active runner and leaves bodies outside discovery`, async () => {
        const codex = await readFile(join(ROOT, 'presets/codex/skills', `cc-${cmd}`, 'SKILL.md'), 'utf-8');
        const agy = await readFile(join(ROOT, 'presets/agy/skills', `cc-${cmd}`, 'SKILL.md'), 'utf-8');
        expect(codex).toBe(agy);
        expect(codex).toContain('active runner identity');
        expect(codex).toContain('Do not infer the runner from file existence');
        expect(codex).toContain(`.codex/workflows/cc-${cmd}.md`);
        expect(codex).toContain(`.agents/workflows/cc-${cmd}.md`);
        expect(codex).not.toContain('## Step 1');
        const workflow = await readFile(join(ROOT, 'presets/codex/workflows', `cc-${cmd}.md`), 'utf-8');
        expect(workflow).toContain('CCEP Bootstrap');
        expect(workflow).toContain('compiled `prompt`');
        expect(workflow).not.toContain('Task tool');
        expect(workflow).not.toContain('.codex/skills/');
        await readFile(join(ROOT, 'presets/agy/workflows', `cc-${cmd}.md`), 'utf-8');
      });
    }
  });
});
