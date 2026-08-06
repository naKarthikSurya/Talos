import { initCommand } from './init.js';
import { doctorCommand } from './doctor.js';
import { detectCommand } from './detect.js';
import { syncCommand } from './sync.js';
import { planCommand, resumeCommand, statusCommand } from './orchestration.js';
import { teamCommand, workflowStatusCommand } from './team.js';
import { dashboardCommand } from './dashboard.js';
import { initializeTelemetry, shutdownTelemetry, withTelemetrySpan } from '../telemetry/index.js';
import { startCommand } from './start.js';
export async function run() {
    const args = process.argv.slice(2);
    const command = args[0];
    initializeTelemetry(process.cwd());
    try {
        await withTelemetrySpan('talos.cli.command', { 'talos.command': command ?? 'help' }, async () => {
            switch (command) {
                case 'init':
                    await initCommand(args);
                    break;
                case 'doctor':
                    await doctorCommand();
                    break;
                case 'detect':
                    await detectCommand();
                    break;
                case 'sync':
                case 'render': // We can map render to sync for now or implement separately later
                    await syncCommand(args);
                    break;
                case 'plan':
                    await planCommand(args);
                    break;
                case 'status':
                    await statusCommand();
                    break;
                case 'resume':
                    await resumeCommand();
                    break;
                case 'team':
                    await teamCommand(args);
                    break;
                case 'workflow':
                    if (args[1] !== 'status')
                        throw new Error('Usage: talos workflow status');
                    await workflowStatusCommand();
                    break;
                case 'dashboard':
                    await dashboardCommand(args);
                    break;
                case 'start':
                    await startCommand(args);
                    break;
                default:
                    console.log('Usage:');
                    console.log('  talos init [--target <target>] [--with-agents] [--no-agents]');
                    console.log('  talos doctor');
                    console.log('  talos detect');
                    console.log('  talos sync [--target all]');
                    console.log('  talos plan --objective <text> [--task <id>] [--target <target>] [--role <role>] [--read <paths>] [--write <paths>]');
                    console.log('  talos status');
                    console.log('  talos resume');
                    console.log('  talos team --task <id> --stack <profiles> --components <components> [--features <signals>] [--target <target>] [--product] [--explain]');
                    console.log('  talos workflow status');
                    console.log('  talos dashboard [--host 127.0.0.1] [--port 3417]');
                    console.log('  talos start [--host 127.0.0.1] [--dashboard-port 3417] [--mcp-port 3018]');
                    break;
            }
        });
    }
    finally {
        await shutdownTelemetry();
    }
}
