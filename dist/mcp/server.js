import http from 'node:http';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import * as z from 'zod/v4';
import { DELIVERY_ARTIFACT_PATHS } from '../orchestration/artifacts.js';
import { readState, updateAssignmentStatus } from '../orchestration/state.js';
import { initializeTelemetry, readMetricSnapshot, readStoredSpans, recordTelemetryEvent, setTelemetryGauge, withTelemetrySpan } from '../telemetry/index.js';
import { addMcpServer, readMcpRegistry, removeMcpServer, setMcpServerEnabled } from './registry.js';
import { readAiConfiguration } from '../config/ai.js';
const execFileAsync = promisify(execFile);
const VERSION = '1.2.0';
const projectRoot = process.env.TALOS_WORKSPACE_ROOT || process.cwd();
function option(name, fallback) {
    const index = process.argv.indexOf(name);
    return index >= 0 ? process.argv[index + 1] : fallback;
}
function structured(data, isError = false) {
    return { isError, content: [{ type: 'text', text: JSON.stringify(data, null, 2) }], structuredContent: data };
}
function requireConfirmation(confirm) {
    if (!confirm)
        throw new Error('This MCP registry mutation requires explicit confirmation');
}
export function createTalosMcpServer(workspaceRoot = projectRoot) {
    const server = new McpServer({ name: 'talos-engineering-engine', version: VERSION }, { capabilities: { tools: { listChanged: true } } });
    server.registerTool('talos_status', {
        description: 'Read the current Talos workflow and assignment status',
        inputSchema: {},
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    }, async () => withTelemetrySpan('talos.mcp.tool.call', { 'talos.tool.name': 'talos_status' }, () => {
        const state = readState(workspaceRoot);
        return structured({ state: state ?? null });
    }));
    server.registerTool('talos_list_agents', {
        description: 'List selected Talos agents and their current execution status',
        inputSchema: {},
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    }, async () => withTelemetrySpan('talos.mcp.tool.call', { 'talos.tool.name': 'talos_list_agents' }, () => {
        const state = readState(workspaceRoot);
        const agents = state?.assignments.map(item => ({ id: item.id, role: item.role, provider: item.provider ?? state.target, model: item.model ?? 'inherit', status: item.status, execution: item.execution, budget: item.budget.tokenLimit })) ?? [];
        return structured({ agents });
    }));
    server.registerTool('talos_report_agent_status', {
        description: 'Report a bounded lifecycle transition for a planned Talos agent assignment',
        inputSchema: { assignmentId: z.string(), status: z.enum(['pending', 'running', 'paused', 'completed', 'failed', 'blocked']) },
        annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    }, async ({ assignmentId, status }) => withTelemetrySpan('talos.agent.status.changed', {
        'talos.agent.id': assignmentId,
        'talos.agent.status': status,
    }, () => {
        const state = updateAssignmentStatus(workspaceRoot, assignmentId, status);
        setTelemetryGauge('agents.active', state.assignments.filter(item => item.status === 'running').length);
        setTelemetryGauge('agents.pending', state.assignments.filter(item => item.status === 'pending').length);
        return structured({ assignment: state.assignments.find(item => item.id === assignmentId) });
    }));
    server.registerTool('talos_get_metrics', {
        description: 'Read privacy-safe Talos workflow, agent, MCP, and tool metrics',
        inputSchema: {},
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    }, async () => withTelemetrySpan('talos.mcp.tool.call', { 'talos.tool.name': 'talos_get_metrics' }, () => structured({ metrics: readMetricSnapshot(workspaceRoot) })));
    server.registerTool('talos_get_recent_traces', {
        description: 'Read recent privacy-safe Talos OTEL span summaries',
        inputSchema: { limit: z.number().int().min(1).max(500).default(100) },
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    }, async ({ limit }) => withTelemetrySpan('talos.mcp.tool.call', { 'talos.tool.name': 'talos_get_recent_traces' }, () => structured({ spans: readStoredSpans(workspaceRoot, limit) })));
    server.registerTool('talos_get_ai_configuration', {
        description: 'Read Talos host-OAuth provider, model, and role-routing configuration without credentials',
        inputSchema: {},
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    }, async () => withTelemetrySpan('talos.mcp.tool.call', { 'talos.tool.name': 'talos_get_ai_configuration' }, () => structured({ configuration: readAiConfiguration(workspaceRoot) })));
    server.registerTool('talos_list_mcp_servers', {
        description: 'List governed MCP server registrations and authorization modes',
        inputSchema: {},
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    }, async () => withTelemetrySpan('talos.mcp.tool.call', { 'talos.tool.name': 'talos_list_mcp_servers' }, () => structured({ servers: readMcpRegistry(workspaceRoot) })));
    server.registerTool('talos_list_artifacts', {
        description: 'List the three allowed Talos delivery artifacts and whether they exist',
        inputSchema: {},
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    }, async () => structured({ artifacts: DELIVERY_ARTIFACT_PATHS.map(relative => ({ path: relative, exists: fs.existsSync(path.join(workspaceRoot, relative)) })) }));
    server.registerTool('git_status', {
        description: 'Read bounded git status output for the current workspace',
        inputSchema: {},
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    }, async () => withTelemetrySpan('talos.mcp.tool.call', { 'talos.tool.name': 'git_status' }, async () => {
        const { stdout } = await execFileAsync('git', ['status', '--short'], { cwd: workspaceRoot, timeout: 10_000, maxBuffer: 256 * 1024 });
        return structured({ status: stdout.slice(0, 100_000) });
    }));
    server.registerTool('talos_add_mcp_server', {
        description: 'Register an MCP server after explicit human confirmation; credentials are never accepted',
        inputSchema: {
            id: z.string(), name: z.string(), transport: z.enum(['stdio', 'streamable-http']), enabled: z.boolean().default(false),
            command: z.string().optional(), args: z.array(z.string()).max(30).optional(), url: z.string().optional(),
            authorization: z.enum(['none', 'oauth']).default('none'), allowedRoles: z.array(z.string()).max(30).default([]),
            allowedTools: z.array(z.string()).max(100).default([]), approval: z.enum(['read-only', 'always']).default('always'), confirm: z.boolean(),
        },
        annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    }, async ({ confirm, ...input }) => withTelemetrySpan('talos.mcp.registry.add', { 'talos.mcp.server.id': input.id }, () => {
        requireConfirmation(confirm);
        const serverRecord = addMcpServer(workspaceRoot, input);
        const servers = readMcpRegistry(workspaceRoot);
        setTelemetryGauge('mcp.servers.enabled', servers.filter(item => item.enabled).length);
        return structured({ server: serverRecord });
    }));
    server.registerTool('talos_set_mcp_server_enabled', {
        description: 'Enable or disable a registered MCP server after explicit human confirmation',
        inputSchema: { id: z.string(), enabled: z.boolean(), confirm: z.boolean() },
        annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    }, async ({ id, enabled, confirm }) => withTelemetrySpan('talos.mcp.registry.toggle', { 'talos.mcp.server.id': id, 'talos.mcp.server.enabled': enabled }, () => {
        requireConfirmation(confirm);
        const serverRecord = setMcpServerEnabled(workspaceRoot, id, enabled);
        const servers = readMcpRegistry(workspaceRoot);
        setTelemetryGauge('mcp.servers.enabled', servers.filter(item => item.enabled).length);
        return structured({ server: serverRecord });
    }));
    server.registerTool('talos_remove_mcp_server', {
        description: 'Remove a non-built-in MCP server registration after explicit human confirmation',
        inputSchema: { id: z.string(), confirm: z.boolean() },
        annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    }, async ({ id, confirm }) => withTelemetrySpan('talos.mcp.registry.remove', { 'talos.mcp.server.id': id }, () => {
        requireConfirmation(confirm);
        removeMcpServer(workspaceRoot, id);
        const servers = readMcpRegistry(workspaceRoot);
        setTelemetryGauge('mcp.servers.enabled', servers.filter(item => item.enabled).length);
        return structured({ removed: id });
    }));
    return server;
}
async function readJsonBody(req) {
    const chunks = [];
    let total = 0;
    for await (const chunk of req) {
        const buffer = Buffer.from(chunk);
        total += buffer.length;
        if (total > 1024 * 1024)
            throw new Error('MCP request exceeds 1 MiB');
        chunks.push(buffer);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export async function startMcpHttpServer(options = {}) {
    const root = path.resolve(options.root ?? projectRoot);
    const host = options.host ?? '127.0.0.1';
    const port = options.port ?? 3018;
    if (!['127.0.0.1', '::1', 'localhost'].includes(host))
        throw new Error('Talos MCP HTTP transport only binds to the local machine');
    if (!Number.isSafeInteger(port) || port < 0 || port > 65535)
        throw new Error('Invalid MCP port');
    const listener = http.createServer(async (req, res) => {
        if (req.url !== '/mcp') {
            res.writeHead(404).end('Not Found');
            return;
        }
        const origin = req.headers.origin;
        const allowedOrigins = new Set([`http://${host}:${port}`, `http://127.0.0.1:${port}`, `http://localhost:${port}`]);
        if (origin && !allowedOrigins.has(origin)) {
            res.writeHead(403).end('Forbidden origin');
            return;
        }
        if (req.method !== 'POST') {
            res.writeHead(405, { 'Content-Type': 'application/json', Allow: 'POST' });
            res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed' }, id: null }));
            return;
        }
        try {
            const body = await readJsonBody(req);
            const server = createTalosMcpServer(root);
            const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
            await server.connect(transport);
            await transport.handleRequest(req, res, body);
            res.on('close', () => { void transport.close(); void server.close(); });
        }
        catch (error) {
            await recordTelemetryEvent('talos.mcp.transport.error', { 'error.type': error instanceof Error ? error.name : 'Error' });
            if (!res.headersSent)
                res.writeHead(500, { 'Content-Type': 'application/json' });
            if (!res.writableEnded)
                res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal server error' }, id: null }));
        }
    });
    await new Promise((resolve, reject) => listener.once('error', reject).listen(port, host, resolve));
    const address = listener.address();
    const actualPort = typeof address === 'object' && address ? address.port : port;
    return {
        server: listener,
        url: `http://${host}:${actualPort}/mcp`,
        close: () => new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve())),
    };
}
async function main() {
    initializeTelemetry(projectRoot);
    const transport = option('--transport', process.env.TALOS_MCP_TRANSPORT || 'stdio');
    if (transport === 'http') {
        const host = option('--host', process.env.TALOS_MCP_HOST || '127.0.0.1');
        if (!['127.0.0.1', '::1', 'localhost'].includes(host))
            throw new Error('Talos MCP HTTP transport only binds to the local machine');
        const port = Number(option('--port', process.env.TALOS_MCP_PORT || '3018'));
        if (!Number.isSafeInteger(port) || port < 1 || port > 65535)
            throw new Error('Invalid MCP port');
        const instance = await startMcpHttpServer({ root: projectRoot, host, port });
        console.error(`Talos MCP Streamable HTTP server: ${instance.url}`);
        return;
    }
    if (transport !== 'stdio')
        throw new Error('MCP transport must be stdio or http');
    const server = createTalosMcpServer();
    await server.connect(new StdioServerTransport());
    console.error('Talos MCP server running on stdio');
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    main().catch(error => {
        console.error(`Talos MCP server failed: ${error instanceof Error ? error.message : 'unknown error'}`);
        process.exitCode = 1;
    });
}
