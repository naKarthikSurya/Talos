import fs from 'node:fs';
import path from 'node:path';
import { getCapabilityProfile, selectExecution } from '../orchestration/capabilities.js';
import { loadOrchestrationConfig } from '../orchestration/config.js';
import { normalizeWorkspacePath } from '../orchestration/paths.js';
import { scheduleAssignments } from '../orchestration/scheduler.js';
import { assertFingerprintsCurrent, readState, writeStateAtomic } from '../orchestration/state.js';
import { AgentAssignment, OrchestrationState, SCHEMA_VERSION, TALOS_TARGETS, TalosTarget } from '../orchestration/types.js';

function option(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

function readWorkspaceState(projectRoot: string): { taskId: string; description: string; stage: string; activeRole: string } {
  const content = fs.readFileSync(path.join(projectRoot, '.talos', 'state.yaml'), 'utf8');
  const capture = (pattern: RegExp, fallback: string) => pattern.exec(content)?.[1]?.trim() ?? fallback;
  return {
    taskId: capture(/^\s*id:\s*(.+)$/m, 'TASK-UNKNOWN'),
    description: capture(/^\s*description:\s*(.+)$/m, 'Execute the approved Talos task'),
    stage: capture(/^\s*current:\s*(.+)$/m, 'UNKNOWN'),
    activeRole: capture(/^\s*active_role:\s*(.+)$/m, 'backend-developer'),
  };
}

export async function planCommand(args: string[]): Promise<void> {
  const projectRoot = process.cwd();
  const workspace = readWorkspaceState(projectRoot);
  if (workspace.stage !== 'EXECUTION_PENDING') throw new Error(`Cannot plan agents at unapproved stage ${workspace.stage}`);
  const targetValue = option(args, '--target') ?? 'codex';
  if (!TALOS_TARGETS.includes(targetValue as TalosTarget)) throw new Error(`Target ${targetValue} has no orchestration profile`);
  const target = targetValue as TalosTarget;
  const config = loadOrchestrationConfig(projectRoot);
  const profile = getCapabilityProfile(target);
  const execution = selectExecution(profile, config.mode);
  const role = option(args, '--role') ?? workspace.activeRole;
  const readScopes = (option(args, '--read') ?? 'src').split(',').map(value => normalizeWorkspacePath(projectRoot, value.trim()));
  const writeScopes = (option(args, '--write') ?? 'src').split(',').map(value => normalizeWorkspacePath(projectRoot, value.trim()));
  const assignment: AgentAssignment = {
    schemaVersion: SCHEMA_VERSION,
    id: `${workspace.taskId.toLocaleLowerCase()}-${role}`.replace(/[^a-z0-9-]/g, '-'),
    taskId: workspace.taskId,
    stage: workspace.stage,
    role,
    objective: option(args, '--objective') ?? workspace.description,
    acceptanceCriteria: ['Complete only the approved bounded objective', 'Run and report relevant tests', 'Return a compact secret-free handoff'],
    readScopes,
    writeScopes,
    dependencies: [],
    context: { artifacts: ['.talos/feature.md', '.talos/solution.md', '.talos/implementation_steps.md'], files: readScopes, handoffs: [] },
    budget: { tokenLimit: config.budgets.assignmentTokens, warningPercent: config.budgets.warningPercent, stopPercent: config.budgets.stopPercent, handoffTokenLimit: config.budgets.handoffTokens, source: 'configured' },
    execution,
    status: 'pending',
  };
  const state: OrchestrationState = { schemaVersion: SCHEMA_VERSION, taskId: workspace.taskId, stage: workspace.stage, target, updatedAt: new Date().toISOString(), assignments: [assignment], fingerprints: {} };
  writeStateAtomic(projectRoot, state);
  const waves = scheduleAssignments(state.assignments, execution === 'native' ? config.maxConcurrency : 1);
  console.log(`Planned ${state.assignments.length} assignment(s) for ${target} using ${execution} execution in ${waves.length} wave(s).`);
}

export async function statusCommand(): Promise<void> {
  const state = readState(process.cwd());
  if (!state) { console.log('No active Talos orchestration plan.'); return; }
  console.log(`Task ${state.taskId} · ${state.stage} · ${state.target}`);
  for (const assignment of state.assignments) console.log(`- ${assignment.id}: ${assignment.status} (${assignment.execution}, ${assignment.budget.tokenLimit} token budget)`);
}

export async function resumeCommand(): Promise<void> {
  const projectRoot = process.cwd();
  const state = readState(projectRoot);
  if (!state) throw new Error('No orchestration state to resume');
  assertFingerprintsCurrent(projectRoot, state.fingerprints);
  const paused = state.assignments.filter(item => item.status === 'paused' || item.status === 'pending');
  console.log(paused.length ? `Ready to resume ${paused.length} assignment(s).` : 'No paused assignments to resume.');
}
