import { OrchestrationError } from './errors.js';
import { assertDisjointScopes } from './paths.js';
import { AgentAssignment } from './types.js';

export const APPROVED_EXECUTION_STAGES = new Set(['EXECUTION_PENDING']);

export function validateAssignment(assignment: AgentAssignment, taskId: string, stage: string, knownRoles: Set<string>): void {
  if (assignment.schemaVersion !== 1) throw new OrchestrationError('INVALID_SCHEMA', 'Unsupported assignment schema');
  if (assignment.taskId !== taskId || assignment.stage !== stage || !APPROVED_EXECUTION_STAGES.has(stage)) {
    throw new OrchestrationError('GATE_NOT_APPROVED', 'Assignment does not match an approved execution gate');
  }
  if (!knownRoles.has(assignment.role)) throw new OrchestrationError('INVALID_SCHEMA', 'Unknown assignment role');
  if (!assignment.objective.trim() || assignment.acceptanceCriteria.length === 0) throw new OrchestrationError('INVALID_SCHEMA', 'Assignment requires objective and acceptance criteria');
  if (assignment.budget.tokenLimit <= 0 || assignment.budget.warningPercent >= assignment.budget.stopPercent) throw new OrchestrationError('INVALID_SCHEMA', 'Invalid assignment budget');
}

export function validatePlan(assignments: AgentAssignment[], taskId: string, stage: string, knownRoles: Set<string>): void {
  const ids = new Set<string>();
  for (const assignment of assignments) {
    validateAssignment(assignment, taskId, stage, knownRoles);
    if (ids.has(assignment.id)) throw new OrchestrationError('INVALID_SCHEMA', 'Duplicate assignment ID');
    ids.add(assignment.id);
  }
  for (const assignment of assignments) {
    if (assignment.dependencies.some(id => !ids.has(id) || id === assignment.id)) throw new OrchestrationError('INVALID_SCHEMA', 'Invalid assignment dependency');
  }
  assertDisjointScopes(assignments.filter(item => item.status === 'running').map(item => ({ id: item.id, paths: item.writeScopes })));
}
