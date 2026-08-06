import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { startDashboardServer } from '../dist/dashboard/server.js';

test('dashboard exposes local monitoring and gates MCP writes with CSRF', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'talos-dashboard-'));
  fs.mkdirSync(path.join(root, '.talos'), { recursive: true });
  const app = await startDashboardServer({ root, port: 0 });
  try {
    const page = await (await fetch(app.url)).text();
    assert.match(page, /--bg:#030303/);
    assert.doesNotMatch(page, /#60f2c3|--mint|radial-gradient/i);
    const overview = await fetch(`${app.url}/api/overview`);
    assert.equal(overview.status, 200);
    const data = await overview.json();
    assert.equal(data.workspace, path.basename(root));
    assert.equal(data.mcpServers[0].id, 'talos-local');
    assert.equal(data.aiConfiguration.defaultProvider, 'codex');

    const rejected = await fetch(`${app.url}/api/mcp/servers`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(rejected.status, 403);

    const added = await fetch(`${app.url}/api/mcp/servers`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-talos-csrf': app.csrfToken },
      body: JSON.stringify({ id: 'local-docs', name: 'Local Docs', transport: 'stdio', enabled: false, command: 'node', args: ['docs.js'], authorization: 'none', allowedRoles: [], allowedTools: [], approval: 'always', confirm: true }),
    });
    assert.equal(added.status, 201);
    const after = await (await fetch(`${app.url}/api/overview`)).json();
    assert.equal(after.mcpServers.some(server => server.id === 'local-docs'), true);

    const configured = await fetch(`${app.url}/api/ai-config`, {
      method: 'PUT', headers: { 'content-type': 'application/json', 'x-talos-csrf': app.csrfToken },
      body: JSON.stringify({
        defaultProvider: 'gemini',
        providers: {
          codex: { enabled: true, authentication: 'host-oauth', model: 'inherit' },
          claude: { enabled: true, authentication: 'host-oauth', model: 'inherit' },
          gemini: { enabled: true, authentication: 'host-oauth', model: 'gemini-host-default' },
          antigravity: { enabled: false, authentication: 'host-oauth', model: 'inherit' },
        },
        roleRouting: { 'frontend-developer': 'gemini' },
      }),
    });
    assert.equal(configured.status, 200);
    const configuredOverview = await (await fetch(`${app.url}/api/overview`)).json();
    assert.equal(configuredOverview.aiConfiguration.defaultProvider, 'gemini');
    assert.equal(configuredOverview.aiConfiguration.roleRouting['frontend-developer'], 'gemini');
  } finally {
    await app.close();
  }
});
