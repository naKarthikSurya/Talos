import { startDashboardServer } from '../dashboard/server.js';
import { startMcpHttpServer } from '../mcp/server.js';
function option(args, name) {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
}
export async function startCommand(args) {
    const root = process.cwd();
    const host = option(args, '--host') ?? '127.0.0.1';
    const dashboardPort = Number(option(args, '--dashboard-port') ?? '3417');
    const mcpPort = Number(option(args, '--mcp-port') ?? '3018');
    const dashboard = await startDashboardServer({ root, host, port: dashboardPort });
    try {
        const mcp = await startMcpHttpServer({ root, host, port: mcpPort });
        console.log('Talos is running.');
        console.log(`Control Center: ${dashboard.url}`);
        console.log(`MCP endpoint:   ${mcp.url}`);
        console.log('Press Ctrl+C to stop both services.');
        await new Promise((resolve, reject) => {
            let stopping = false;
            const stop = () => {
                if (stopping)
                    return;
                stopping = true;
                Promise.all([dashboard.close(), mcp.close()]).then(() => resolve(), reject);
            };
            process.once('SIGINT', stop);
            process.once('SIGTERM', stop);
        });
    }
    catch (error) {
        await dashboard.close();
        throw error;
    }
}
