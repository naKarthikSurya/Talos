import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA_VERSION, TALOS_TARGETS } from '../orchestration/types.js';
import { writeStateAtomic } from '../orchestration/state.js';
import { buildTeam } from '../team/builder.js';
import { loadTeamRegistry } from '../team/registry.js';
import { workflowWaves } from '../team/workflow.js';
import { recordTelemetryEvent, setTelemetryGauge } from '../telemetry/index.js';
import { readAiConfiguration } from '../config/ai.js';
function option(args, name) { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : undefined; }
function list(args, name) { return (option(args, name) ?? '').split(',').map(item => item.trim()).filter(Boolean); }
export async function teamCommand(args) {
    const root = process.cwd();
    const registry = loadTeamRegistry(root);
    const aiConfiguration = readAiConfiguration(root);
    const targetValue = option(args, '--target') ?? aiConfiguration.defaultProvider;
    if (!TALOS_TARGETS.includes(targetValue))
        throw new Error(`Unsupported team target: ${targetValue}`);
    const taskId = option(args, '--task') ?? 'direct-task';
    const mode = args.includes('--product') ? 'product' : 'feature';
    const components = list(args, '--components');
    const request = { taskId, mode, target: targetValue, stack: list(args, '--stack'), features: list(args, '--features'), components };
    const manifest = buildTeam(registry, request);
    for (const assignment of manifest.assignments) {
        const route = aiConfiguration.roleRouting[assignment.role];
        const provider = route && route !== 'inherit' ? route : aiConfiguration.defaultProvider;
        assignment.provider = provider;
        assignment.model = aiConfiguration.providers[provider].model;
    }
    const runtime = path.join(root, '.talos', 'runtime');
    fs.mkdirSync(runtime, { recursive: true });
    const output = path.join(runtime, 'team.json');
    const temp = `${output}.${process.pid}.tmp`;
    fs.writeFileSync(temp, `${JSON.stringify(manifest, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
    if (fs.existsSync(output))
        fs.rmSync(output);
    fs.renameSync(temp, output);
    const state = {
        schemaVersion: SCHEMA_VERSION,
        taskId: manifest.taskId,
        stage: manifest.workflow,
        target: manifest.terminalTarget,
        updatedAt: new Date().toISOString(),
        assignments: manifest.assignments,
        fingerprints: {},
    };
    writeStateAtomic(root, state);
    setTelemetryGauge('agents.active', 0);
    setTelemetryGauge('agents.pending', manifest.assignments.length);
    await recordTelemetryEvent('talos.team.selected', {
        'talos.task.id': taskId,
        'talos.provider.name': targetValue,
        'talos.execution.mode': manifest.execution,
        'talos.agents.count': manifest.members.length,
    });
    console.log(`Team: ${manifest.members.length} members · ${manifest.execution} · ${manifest.workflow}`);
    for (const member of manifest.members)
        console.log(`- ${member.role}: ${member.skills.join(', ') || 'governance/generalist'}`);
    if (args.includes('--explain'))
        console.log(`Approval gates: ${manifest.approvalGates.join(' → ')}`);
}
export async function workflowStatusCommand() {
    const registry = loadTeamRegistry(process.cwd());
    for (const workflow of registry.workflows)
        console.log(`${workflow.id}: ${workflowWaves(workflow).map(wave => `[${wave.join(', ')}]`).join(' → ')}`);
}
