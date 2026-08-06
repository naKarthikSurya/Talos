import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { OrchestrationError } from './errors.js';
import { assertSecretFree } from './redaction.js';
import { OrchestrationState } from './types.js';
import type { AssignmentStatus } from './types.js';

export function fingerprintFile(filePath: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

export function writeStateAtomic(projectRoot: string, state: OrchestrationState): string {
  if (state.schemaVersion !== 1) throw new OrchestrationError('INVALID_SCHEMA', 'Unsupported state schema');
  const runtimeDir = path.join(projectRoot, '.talos', 'runtime');
  fs.mkdirSync(runtimeDir, { recursive: true });
  const target = path.join(runtimeDir, 'orchestration.json');
  const backup = path.join(runtimeDir, 'orchestration.json.bak');
  const temp = path.join(runtimeDir, `.orchestration.${process.pid}.tmp`);
  const serialized = `${JSON.stringify(state, null, 2)}\n`;
  assertSecretFree(serialized);
  fs.writeFileSync(temp, serialized, { encoding: 'utf8', mode: 0o600 });
  if (fs.existsSync(backup)) fs.rmSync(backup);
  if (fs.existsSync(target)) fs.renameSync(target, backup);
  try {
    fs.renameSync(temp, target);
    if (fs.existsSync(backup)) fs.rmSync(backup);
  } catch (error) {
    if (fs.existsSync(backup) && !fs.existsSync(target)) fs.renameSync(backup, target);
    throw error;
  }
  return target;
}

export function readState(projectRoot: string): OrchestrationState | null {
  const target = path.join(projectRoot, '.talos', 'runtime', 'orchestration.json');
  if (!fs.existsSync(target)) return null;
  let value: unknown;
  try { value = JSON.parse(fs.readFileSync(target, 'utf8')); } catch { throw new OrchestrationError('INVALID_SCHEMA', 'Runtime state is not valid JSON'); }
  const state = value as Partial<OrchestrationState>;
  if (state.schemaVersion !== 1 || !state.taskId || !state.stage || !Array.isArray(state.assignments)) throw new OrchestrationError('INVALID_SCHEMA', 'Runtime state shape is invalid');
  return state as OrchestrationState;
}

export function assertFingerprintsCurrent(projectRoot: string, fingerprints: Record<string, string>): void {
  for (const [relative, expected] of Object.entries(fingerprints)) {
    const absolute = path.join(projectRoot, relative);
    if (!fs.existsSync(absolute) || fingerprintFile(absolute) !== expected) throw new OrchestrationError('STALE_STATE', `Scoped input changed: ${relative}`);
  }
}

const STATUS_TRANSITIONS: Record<AssignmentStatus, AssignmentStatus[]> = {
  pending: ['running', 'blocked', 'failed'],
  running: ['paused', 'completed', 'failed', 'blocked'],
  paused: ['running', 'failed', 'blocked'],
  blocked: ['running', 'failed'],
  completed: [],
  failed: [],
};

export function updateAssignmentStatus(projectRoot: string, assignmentId: string, status: AssignmentStatus): OrchestrationState {
  const state = readState(projectRoot);
  if (!state) throw new OrchestrationError('INVALID_SCHEMA', 'No active orchestration state');
  const assignment = state.assignments.find(item => item.id === assignmentId);
  if (!assignment) throw new OrchestrationError('INVALID_SCHEMA', `Unknown assignment: ${assignmentId}`);
  if (assignment.status !== status && !STATUS_TRANSITIONS[assignment.status].includes(status)) {
    throw new OrchestrationError('INVALID_SCHEMA', `Invalid assignment transition: ${assignment.status} -> ${status}`);
  }
  assignment.status = status;
  state.updatedAt = new Date().toISOString();
  writeStateAtomic(projectRoot, state);
  return state;
}
