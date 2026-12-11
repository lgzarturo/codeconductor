/**
 * Deterministic NL → slash-command router for `/cc:ask`.
 * Does not start the recommended workflow.
 */

export interface AskFlow {
  readonly command: string;
  readonly slash: string;
  readonly blurb: string;
}

export const ASK_FLOW_CATALOG: readonly AskFlow[] = [
  {
    command: 'feature',
    slash: '/cc:feature',
    blurb: 'new behavior or capability that does not exist yet',
  },
  {
    command: 'fix',
    slash: '/cc:fix',
    blurb: 'something that used to work (or should work) is broken',
  },
  {
    command: 'refactor',
    slash: '/cc:refactor',
    blurb: 'restructure existing code without changing observable behavior',
  },
  {
    command: 'review',
    slash: '/cc:review',
    blurb: 'inspect a diff or PR; do not implement',
  },
  {
    command: 'tdd-cycle',
    slash: '/cc:tdd-cycle',
    blurb: 'one red-green-refactor cycle starting from a failing test',
  },
  {
    command: 'spec-mutation',
    slash: '/cc:spec-mutation',
    blurb: 'spec-locked TDD with a mutation-testing gate before merge',
  },
  {
    command: 'backlog',
    slash: '/cc:backlog',
    blurb: 'create or append BACKLOG.md items and OpenSpec change folders',
  },
  {
    command: 'openspec',
    slash: '/cc:openspec',
    blurb: 'deliver a BACKLOG.md / OpenSpec tracer bullet',
  },
  {
    command: 'security',
    slash: '/cc:security',
    blurb: 'authorized defensive security work with an authorization gate',
  },
  {
    command: 'code-secure',
    slash: '/cc:code-secure',
    blurb: 'scan a diff for dangerous patterns and prepare context for review',
  },
  {
    command: 'plan',
    slash: '/cc:plan',
    blurb: 'investigate a change and write a consultable plan; do not implement',
  },
  {
    command: 'build',
    slash: '/cc:build',
    blurb: 'build a markdown plan file into verified tasks end to end',
  },
];

export interface AskRecommendation {
  readonly command: string;
  readonly slash: string;
  readonly reason: string;
}

function includesAny(haystack: string, needles: readonly string[]): boolean {
  return needles.some((n) => haystack.includes(n));
}

/**
 * Map a free-text problem to exactly one catalog slash command.
 */
export function recommendAskFlow(problem: string): AskRecommendation {
  const text = problem.trim().toLowerCase();
  const catalog = new Map(ASK_FLOW_CATALOG.map((f) => [f.command, f]));

  const pick = (command: string, reason: string): AskRecommendation => {
    const flow = catalog.get(command)!;
    return { command: flow.command, slash: flow.slash, reason };
  };

  if (
    includesAny(text, ['bc-', 'tracer bullet', 'openspec plan', 'openspec next']) ||
    (text.includes('deliver') && includesAny(text, ['backlog', 'openspec', 'bc-']))
  ) {
    return pick(
      'openspec',
      'The request names OpenSpec delivery, a tracer bullet, or a BC-xxx item, so /cc:openspec is the delivery loop.',
    );
  }

  if (
    includesAny(text, [
      'create backlog',
      'write backlog',
      'add to backlog',
      'append to backlog',
      'new backlog',
      'author backlog',
      'add a backlog',
      'add backlog',
    ]) ||
    (text.includes('backlog') &&
      includesAny(text, ['create', 'write', 'append', 'objetivo', 'objective', 'objectives']))
  ) {
    return pick(
      'backlog',
      'The request is to create or append BACKLOG.md, so /cc:backlog is the authoring loop.',
    );
  }

  if (includesAny(text, ['openspec', 'backlog'])) {
    return pick(
      'openspec',
      'The request names OpenSpec or BACKLOG without authoring verbs, so /cc:openspec is the delivery loop.',
    );
  }

  if (
    includesAny(text, [
      '/cc-security',
      '/cc:security',
      'authorized security',
      'vulnerability assessment',
      'vuln assessment',
      'threat hunting',
      'incident response',
      'penetration test',
      'pentest',
      'purple team',
      'security hardening',
    ])
  ) {
    return pick(
      'security',
      'The request is authorized defensive security work, so /cc:security is the fit.',
    );
  }

  if (
    includesAny(text, [
      '/cc-code-secure',
      '/cc:code-secure',
      'code-secure',
      'sql injection',
      'inyección sql',
      'inyeccion sql',
      'cross-site scripting',
      'xss',
      'dangerous pattern',
      'patrones peligrosos',
      'secret scan',
      'gitleaks',
      'betterleaks',
      'semgrep',
      'command injection',
      'inyección de comandos',
      'inyeccion de comandos',
      'csrf',
    ])
  ) {
    return pick(
      'code-secure',
      'The request is to scan a diff for injection, XSS, or secrets before review, so /cc:code-secure is the preflight.',
    );
  }

  if (
    includesAny(text, [
      'mutation testing',
      'mutation test',
      'mutant',
      'stryker',
      'pitest',
      'mutmut',
      'spec-mutation',
      'gherkin',
    ])
  ) {
    return pick(
      'spec-mutation',
      'The request involves mutation testing or a Gherkin-locked spec gate, which is the /cc:spec-mutation contract.',
    );
  }

  if (
    includesAny(text, [
      'tdd',
      'red-green',
      'red before green',
      'failing test first',
      'write a failing test',
    ])
  ) {
    return pick(
      'tdd-cycle',
      'The request asks for a failing test before implementation, which is the /cc:tdd-cycle contract.',
    );
  }

  if (
    includesAny(text, [
      'pull request',
      'code review',
      'review this',
      'review the pr',
      'review this pr',
    ])
  ) {
    return pick(
      'review',
      'The request is to inspect a change, not to implement, so /cc:review is the fit.',
    );
  }

  if (
    includesAny(text, [
      'refactor',
      'extract ',
      'duplicated',
      'no behavior change',
      'cleanup',
    ])
  ) {
    return pick(
      'refactor',
      'The request is to restructure existing code without new behavior, so /cc:refactor applies.',
    );
  }

  if (
    includesAny(text, [
      'bug',
      'broken',
      'crash',
      'fails',
      'failing',
      'error',
      'regression',
      '500',
    ])
  ) {
    return pick(
      'fix',
      'The request describes a failure or regression, so /cc:fix is the repair workflow.',
    );
  }

  if (
    !includesAny(text, ['write a plan', 'create a plan', 'draft a plan', 'escribe un plan']) &&
    includesAny(text, [
      'plan.md',
      'plan file',
      'build from',
      'implement this plan',
      'execute the plan',
      'ejecutar el plan',
      'implementa este plan',
    ])
  ) {
    return pick(
      'build',
      'The request is to build a markdown plan file end to end, so /cc:build is the fit.',
    );
  }

  if (
    !includesAny(text, ['test plan', 'test-plan']) &&
    includesAny(text, [
      '/cc:plan',
      '/cc-plan',
      'plan this',
      'plan how',
      'plan the change',
      'implementation plan',
      'a plan',
      'un plan',
      'investigate',
      'investiga',
      'investigación',
      'investigacion',
      'planifica',
      'sin implementar',
      'no implementes',
      "don't implement",
      'do not implement',
      'without implementing',
      'how would we change',
      'qué habría que cambiar',
      'que habria que cambiar',
    ])
  ) {
    return pick(
      'plan',
      'The request asks to investigate or plan a change without implementing it, so /cc:plan records that context and stops.',
    );
  }

  return pick(
    'feature',
    'No bug, refactor, review, TDD, or backlog signal — treating this as new work for /cc:feature.',
  );
}
