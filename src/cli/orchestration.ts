import { getCapabilityProfile, selectExecution } from '../orchestration/capabilities.js';
import { loadOrchestrationConfig } from '../orchestration/config.js';
import { normalizeWorkspacePath } from '../orchestration/paths.js';
import { scheduleAssignments } from '../orchestration/scheduler.js';
import { assertFingerprintsCurrent, readState, writeStateAtomic } from '../orchestration/state.js';
import { AgentAssignment, OrchestrationState, SCHEMA_VERSION, TALOS_TARGETS, TalosTarget } from '../orchestration/types.js';
import { recordTelemetryEvent, setTelemetryGauge } from '../telemetry/index.js';
import { readAiConfiguration } from '../config/ai.js';

function option(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

export async function planCommand(args: string[]): Promise<void> {
  const projectRoot = process.cwd();
  const objective = option(args, '--objective');
  if (!objective?.trim()) throw new Error('Usage: talos plan --objective <text> [--task <id>] [--role <role>]');
  const taskId = option(args, '--task') ?? 'direct-task';
  const role = option(args, '--role') ?? 'backend-developer';
  const aiConfiguration = readAiConfiguration(projectRoot);
  const routedProvider = aiConfiguration.roleRouting[role];
  const targetValue = option(args, '--target') ?? (routedProvider && routedProvider !== 'inherit' ? routedProvider : aiConfiguration.defaultProvider);
  if (!TALOS_TARGETS.includes(targetValue as TalosTarget)) throw new Error(`Target ${targetValue} has no orchestration profile`);
  const target = targetValue as TalosTarget;
  const config = loadOrchestrationConfig(projectRoot);
  const profile = getCapabilityProfile(target);
  const execution = selectExecution(profile, config.mode);
  const readScopes = (option(args, '--read') ?? 'src').split(',').map(value => normalizeWorkspacePath(projectRoot, value.trim()));
  const writeScopes = (option(args, '--write') ?? 'src').split(',').map(value => normalizeWorkspacePath(projectRoot, value.trim()));
  const assignment: AgentAssignment = {
    schemaVersion: SCHEMA_VERSION,
    id: `${taskId.toLocaleLowerCase()}-${role}`.replace(/[^a-z0-9-]/g, '-'),
    taskId,
    stage: 'DIRECT',
    role,
    provider: target,
    model: aiConfiguration.providers[target as keyof typeof aiConfiguration.providers]?.model ?? 'inherit',
    objective,
    acceptanceCriteria: ['Complete the bounded objective', 'Run and report relevant tests', 'Return a compact secret-free handoff'],
    readScopes,
    writeScopes,
    dependencies: [],
    context: { files: readScopes, handoffs: [] },
    budget: { tokenLimit: config.budgets.assignmentTokens, warningPercent: config.budgets.warningPercent, stopPercent: config.budgets.stopPercent, handoffTokenLimit: config.budgets.handoffTokens, source: 'configured' },
    execution,
    status: 'pending',
  };
  const state: OrchestrationState = { schemaVersion: SCHEMA_VERSION, taskId, stage: 'DIRECT', target, updatedAt: new Date().toISOString(), assignments: [assignment], fingerprints: {} };
  writeStateAtomic(projectRoot, state);
  const waves = scheduleAssignments(state.assignments, execution === 'native' ? config.maxConcurrency : 1);
  setTelemetryGauge('agents.active', 0);
  setTelemetryGauge('agents.pending', state.assignments.length);
  await recordTelemetryEvent('talos.orchestration.planned', {
    'talos.task.id': taskId,
    'talos.agent.role': role,
    'talos.provider.name': target,
    'talos.execution.mode': execution,
    'talos.assignments.count': state.assignments.length,
  });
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
