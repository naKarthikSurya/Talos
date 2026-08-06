import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { addMcpServer, readMcpRegistry, removeMcpServer, setMcpServerEnabled } from '../dist/mcp/registry.js';

function workspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'talos-mcp-'));
  fs.mkdirSync(path.join(root, '.talos'), { recursive: true });
  return root;
}

test('MCP registry is disabled-by-default, governed, and secret-free', () => {
  const root = workspace();
  assert.deepEqual(readMcpRegistry(root).map(server => server.id), ['talos-local']);
  const created = addMcpServer(root, {
    id: 'project-docs', name: 'Project Docs', transport: 'streamable-http', enabled: false,
    url: 'https://mcp.example.test/mcp', authorization: 'oauth', allowedRoles: ['technical-writer'],
    allowedTools: ['search'], approval: 'always',
  });
  assert.equal(created.enabled, false);
  assert.equal(setMcpServerEnabled(root, created.id, true).enabled, true);
  assert.throws(() => addMcpServer(root, {
    id: 'unsafe-server', name: 'Unsafe', transport: 'streamable-http', enabled: false,
    url: 'https://user:password@example.test/mcp', authorization: 'none', allowedRoles: [], allowedTools: [], approval: 'always',
  }), /secret/i);
  removeMcpServer(root, created.id);
  assert.deepEqual(readMcpRegistry(root).map(server => server.id), ['talos-local']);
  assert.throws(() => setMcpServerEnabled(root, 'talos-local', false), /built-in/);
});

test('MCP registry rejects transport confusion and duplicate IDs', () => {
  const root = workspace();
  const stdio = { id: 'local-search', name: 'Local Search', transport: 'stdio', enabled: false, command: 'node', args: ['server.js'], authorization: 'none', allowedRoles: [], allowedTools: [], approval: 'always' };
  addMcpServer(root, stdio);
  assert.throws(() => addMcpServer(root, stdio), /already exists/);
  assert.throws(() => addMcpServer(root, { ...stdio, id: 'bad-protocol', transport: 'streamable-http', url: 'file:///tmp/mcp', command: undefined }), /HTTP or HTTPS/);
});
