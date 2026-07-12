import { estimateTokens } from './budget.js';
import { OrchestrationError } from './errors.js';
import { normalizeWorkspacePath } from './paths.js';
import { assertSecretFree } from './redaction.js';
import { AgentAssignment, AgentHandoff } from './types.js';

export function validateHandoff(projectRoot: string, assignment: AgentAssignment, handoff: AgentHandoff): void {
  if (handoff.schemaVersion !== 1 || handoff.assignmentId !== assignment.id) throw new OrchestrationError('INVALID_SCHEMA', 'Handoff identity mismatch');
  if (!handoff.outcome.trim() || (handoff.status === 'completed' && handoff.evidence.length === 0)) throw new OrchestrationError('INVALID_SCHEMA', 'Completed handoff requires outcome and evidence');
  for (const changed of handoff.changedFiles) {
    const normalized = normalizeWorkspacePath(projectRoot, changed);
    if (!assignment.writeScopes.some(scope => normalized === scope || normalized.startsWith(`${scope.replace(/\/$/, '')}/`))) {
      throw new OrchestrationError('PATH_OUTSIDE_WORKSPACE', 'Handoff reports a changed file outside assignment scope');
    }
  }
  if (estimateTokens(JSON.stringify(handoff)) > assignment.budget.handoffTokenLimit) throw new OrchestrationError('BUDGET_EXHAUSTED', 'Handoff exceeds its token budget');
  assertSecretFree(JSON.stringify(handoff));
}
