import { describe, expect, test } from 'bun:test';
import { ITERATION_BUDGETS, budgetForRisk } from '../../../../src/core/ccep/iteration-budgets';

describe('iteration budgets', () => {
  test('defines a budget row per risk level', () => {
    for (const risk of ['low', 'medium', 'high'] as const) {
      const budget = budgetForRisk(risk);
      expect(budget.maxIterations).toBeGreaterThan(0);
      expect(budget.maxTokens).toBeGreaterThan(0);
      expect(ITERATION_BUDGETS[risk]).toEqual(budget);
    }
  });

  test('budgets grow with risk', () => {
    expect(budgetForRisk('low').maxIterations).toBeLessThan(budgetForRisk('medium').maxIterations);
    expect(budgetForRisk('medium').maxIterations).toBeLessThan(budgetForRisk('high').maxIterations);
    expect(budgetForRisk('low').maxTokens).toBeLessThan(budgetForRisk('medium').maxTokens);
    expect(budgetForRisk('medium').maxTokens).toBeLessThan(budgetForRisk('high').maxTokens);
  });

  test('unknown risk falls back to medium', () => {
    expect(budgetForRisk('whatever')).toEqual(budgetForRisk('medium'));
  });
});
