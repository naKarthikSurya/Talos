import fs from 'node:fs';
import path from 'node:path';
import { OrchestrationError } from '../orchestration/errors.js';
import { assertSecretFree } from '../orchestration/redaction.js';

export type McpTransport = 'stdio' | 'streamable-http';
export type McpAuthorization = 'none' | 'oauth';

export interface McpServerRecord {
  id: string;
  name: string;
  transport: McpTransport;
  enabled: boolean;
  command?: string;
  args?: string[];
  url?: string;
  authorization: McpAuthorization;
  allowedRoles: string[];
  allowedTools: string[];
  approval: 'read-only' | 'always';
  createdAt: string;
  updatedAt: string;
}

interface McpRegistryFile { schemaVersion: 1; servers: McpServerRecord[] }

const BUILTIN: McpServerRecord = {
  id: 'talos-local',
  name: 'Talos Local Tools',
  transport: 'stdio',
  enabled: true,
  authorization: 'none',
  allowedRoles: ['*'],
  allowedTools: ['talos_status', 'talos_list_agents', 'talos_report_agent_status', 'talos_get_metrics', 'talos_get_recent_traces', 'talos_get_ai_configuration', 'talos_list_mcp_servers', 'talos_list_artifacts', 'git_status', 'talos_add_mcp_server', 'talos_set_mcp_server_enabled', 'talos_remove_mcp_server'],
  approval: 'read-only',
  createdAt: 'builtin',
  updatedAt: 'builtin',
};

function registryPath(projectRoot: string): string {
  return path.join(projectRoot, '.talos', 'mcp', 'servers.json');
}

function validateRecord(record: McpServerRecord): void {
  if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(record.id)) throw new OrchestrationError('INVALID_SCHEMA', 'MCP server ID must use lowercase letters, digits, and hyphens');
  if (!record.name.trim() || record.name.length > 100) throw new OrchestrationError('INVALID_SCHEMA', 'MCP server name is required and must be under 100 characters');
  if (!['stdio', 'streamable-http'].includes(record.transport)) throw new OrchestrationError('INVALID_SCHEMA', 'Unsupported MCP transport');
  if (record.transport === 'stdio') {
    if (!record.command?.trim() || record.command.length > 300) throw new OrchestrationError('INVALID_SCHEMA', 'stdio MCP servers require a bounded command');
    if (record.url) throw new OrchestrationError('INVALID_SCHEMA', 'stdio MCP servers cannot declare a URL');
  } else {
    if (!record.url) throw new OrchestrationError('INVALID_SCHEMA', 'Streamable HTTP MCP servers require a URL');
    let parsed: URL;
    try { parsed = new URL(record.url); } catch { throw new OrchestrationError('INVALID_SCHEMA', 'MCP server URL is invalid'); }
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new OrchestrationError('INVALID_SCHEMA', 'MCP server URL must use HTTP or HTTPS');
    if (record.command) throw new OrchestrationError('INVALID_SCHEMA', 'Streamable HTTP MCP servers cannot declare a command');
  }
  if (record.args && (record.args.length > 30 || record.args.some(value => value.length > 500))) throw new OrchestrationError('INVALID_SCHEMA', 'MCP stdio arguments exceed limits');
  if (record.allowedRoles.length > 30 || record.allowedTools.length > 100) throw new OrchestrationError('INVALID_SCHEMA', 'MCP allowlists exceed limits');
  assertSecretFree(JSON.stringify(record));
}

export function readMcpRegistry(projectRoot: string): McpServerRecord[] {
  const target = registryPath(projectRoot);
  if (!fs.existsSync(target)) return [BUILTIN];
  let parsed: McpRegistryFile;
  try { parsed = JSON.parse(fs.readFileSync(target, 'utf8')) as McpRegistryFile; } catch { throw new OrchestrationError('INVALID_SCHEMA', 'MCP registry is not valid JSON'); }
  if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.servers)) throw new OrchestrationError('INVALID_SCHEMA', 'MCP registry shape is invalid');
  parsed.servers.forEach(validateRecord);
  return [BUILTIN, ...parsed.servers];
}

function writeMcpRegistry(projectRoot: string, servers: McpServerRecord[]): void {
  servers.forEach(validateRecord);
  const target = registryPath(projectRoot);
  const dir = path.dirname(target);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const temp = `${target}.${process.pid}.tmp`;
  const serialized = `${JSON.stringify({ schemaVersion: 1, servers }, null, 2)}\n`;
  assertSecretFree(serialized);
  fs.writeFileSync(temp, serialized, { encoding: 'utf8', mode: 0o600 });
  if (fs.existsSync(target)) fs.rmSync(target);
  fs.renameSync(temp, target);
}

export function addMcpServer(projectRoot: string, input: Omit<McpServerRecord, 'createdAt' | 'updatedAt'>): McpServerRecord {
  if (input.id === BUILTIN.id) throw new OrchestrationError('INVALID_SCHEMA', 'The built-in Talos MCP server cannot be replaced');
  const existing = readMcpRegistry(projectRoot).filter(server => server.id !== BUILTIN.id);
  if (existing.some(server => server.id === input.id)) throw new OrchestrationError('INVALID_SCHEMA', `MCP server already exists: ${input.id}`);
  const now = new Date().toISOString();
  const record: McpServerRecord = { ...input, createdAt: now, updatedAt: now };
  validateRecord(record);
  writeMcpRegistry(projectRoot, [...existing, record]);
  return record;
}

export function setMcpServerEnabled(projectRoot: string, id: string, enabled: boolean): McpServerRecord {
  if (id === BUILTIN.id) throw new OrchestrationError('INVALID_SCHEMA', 'The built-in Talos MCP server cannot be disabled');
  const existing = readMcpRegistry(projectRoot).filter(server => server.id !== BUILTIN.id);
  const index = existing.findIndex(server => server.id === id);
  if (index < 0) throw new OrchestrationError('INVALID_SCHEMA', `Unknown MCP server: ${id}`);
  existing[index] = { ...existing[index], enabled, updatedAt: new Date().toISOString() };
  writeMcpRegistry(projectRoot, existing);
  return existing[index];
}

export function removeMcpServer(projectRoot: string, id: string): void {
  if (id === BUILTIN.id) throw new OrchestrationError('INVALID_SCHEMA', 'The built-in Talos MCP server cannot be removed');
  const existing = readMcpRegistry(projectRoot).filter(server => server.id !== BUILTIN.id);
  if (!existing.some(server => server.id === id)) throw new OrchestrationError('INVALID_SCHEMA', `Unknown MCP server: ${id}`);
  writeMcpRegistry(projectRoot, existing.filter(server => server.id !== id));
}
