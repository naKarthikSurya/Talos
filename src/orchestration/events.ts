import { redactSecrets } from './redaction.js';

export interface AuditEvent {
  timestamp: string;
  event: 'task_started' | 'gate_checked' | 'assignment_planned' | 'assignment_started' | 'budget_warning' | 'assignment_paused' | 'handoff_validated' | 'assignment_failed' | 'gate_completed';
  taskId: string;
  stage: string;
  assignmentId?: string;
  role?: string;
  outcome?: string;
  usage?: { value: number; unit: 'tokens' | 'estimatedTokens'; source: string };
}

export function serializeAuditEvent(event: AuditEvent): string {
  return JSON.stringify({ schemaVersion: 1, ...event, outcome: event.outcome ? redactSecrets(event.outcome).slice(0, 500) : undefined });
}
