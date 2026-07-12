export type OrchestrationErrorCode =
  | 'INVALID_CONFIG'
  | 'INVALID_SCHEMA'
  | 'PATH_OUTSIDE_WORKSPACE'
  | 'FORBIDDEN_PATH'
  | 'SCOPE_CONFLICT'
  | 'GATE_NOT_APPROVED'
  | 'BUDGET_EXHAUSTED'
  | 'STALE_STATE'
  | 'MERGE_CONFLICT';

export class OrchestrationError extends Error {
  constructor(public readonly code: OrchestrationErrorCode, message: string) {
    super(message);
    this.name = 'OrchestrationError';
  }
}
