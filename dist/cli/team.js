import fs from 'node:fs';
import path from 'node:path';
import { TALOS_TARGETS } from '../orchestration/types.js';
import { buildTeam } from '../team/builder.js';
import { loadTeamRegistry } from '../team/registry.js';
import { workflowWaves } from '../team/workflow.js';
function option(args, name) { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : undefined; }
function list(args, name) { return (option(args, name) ?? '').split(',').map(item => item.trim()).filter(Boolean); }
export async function teamCommand(args) {
    const root = process.cwd();
    const registry = loadTeamRegistry(root);
    const targetValue = option(args, '--target') ?? 'codex';
    if (!TALOS_TARGETS.includes(targetValue))
        throw new Error(`Unsupported team target: ${targetValue}`);
    const stateText = fs.readFileSync(path.join(root, '.talos', 'state.yaml'), 'utf8');
    const taskId = /^\s*id:\s*(.+)$/m.exec(stateText)?.[1]?.trim() ?? 'TASK-UNKNOWN';
    const mode = args.includes('--product') ? 'product' : 'feature';
    const components = list(args, '--components');
    const request = { taskId, mode, target: targetValue, stack: list(args, '--stack'), features: list(args, '--features'), components };
    const manifest = buildTeam(registry, request);
    const runtime = path.join(root, '.talos', 'runtime');
    fs.mkdirSync(runtime, { recursive: true });
    const output = path.join(runtime, 'team.json');
    const temp = `${output}.${process.pid}.tmp`;
    fs.writeFileSync(temp, `${JSON.stringify(manifest, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
    if (fs.existsSync(output))
        fs.rmSync(output);
    fs.renameSync(temp, output);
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
