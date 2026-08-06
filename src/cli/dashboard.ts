import { startDashboardServer } from '../dashboard/server.js';

function option(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

export async function dashboardCommand(args: string[]): Promise<void> {
  const host = option(args, '--host') ?? '127.0.0.1';
  const port = Number(option(args, '--port') ?? '3417');
  const dashboard = await startDashboardServer({ root: process.cwd(), host, port });
  console.log(`Talos Control Center: ${dashboard.url}`);
  console.log('Press Ctrl+C to stop.');
  await new Promise<void>((resolve, reject) => {
    const stop = () => { dashboard.close().then(resolve, reject); };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  });
}
