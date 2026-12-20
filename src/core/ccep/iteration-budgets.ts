/**
 * Iteration budgets per risk level — the machine-readable counterpart of
 * §Budgets in `using-cc-skills`. Workflows declare their budget up front;
 * at 100% the agent writes a handoff and escalates instead of re-looping.
 */
export interface IterationBudget {
  readonly maxIterations: number;
  readonly maxTokens: number;
}

export const ITERATION_BUDGETS: Record<'low' | 'medium' | 'high', IterationBudget> = {
  low: { maxIterations: 5, maxTokens: 50_000 },
  medium: { maxIterations: 12, maxTokens: 150_000 },
  high: { maxIterations: 25, maxTokens: 400_000 },
};

export function budgetForRisk(risk: string): IterationBudget {
  if (risk === 'low' || risk === 'medium' || risk === 'high') {
    return ITERATION_BUDGETS[risk];
  }
  return ITERATION_BUDGETS.medium;
}
