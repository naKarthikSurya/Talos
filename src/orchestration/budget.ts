import { OrchestrationError } from './errors.js';

export function estimateTokens(value: string): number {
  return Math.ceil(Buffer.byteLength(value, 'utf8') / 4);
}

export type BudgetState = 'ok' | 'warning' | 'stop';

export function evaluateBudget(used: number, limit: number, warningPercent: number, stopPercent: number): BudgetState {
  if (limit <= 0 || used < 0) throw new OrchestrationError('INVALID_CONFIG', 'Budget values must be positive');
  const percent = (used / limit) * 100;
  if (percent >= stopPercent) return 'stop';
  if (percent >= warningPercent) return 'warning';
  return 'ok';
}
