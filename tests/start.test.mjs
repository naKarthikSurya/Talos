import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('single Talos start command supervises dashboard and MCP together', { timeout: 15_000 }, async () => {
  const child = spawn(process.execPath, ['bin/cli.js', 'start', '--dashboard-port', '0', '--mcp-port', '0'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Talos start timed out: ${output}`)), 10_000);
    const collect = chunk => {
      output += chunk.toString();
      if (output.includes('MCP endpoint:')) { clearTimeout(timer); resolve(); }
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.once('error', reject);
    child.once('exit', code => { if (!output.includes('MCP endpoint:')) reject(new Error(`Talos exited early (${code}): ${output}`)); });
  });
  try {
    await ready;
    const dashboardUrl = /Control Center:\s+(http:\/\/\S+)/.exec(output)?.[1];
    const mcpUrl = /MCP endpoint:\s+(http:\/\/\S+)/.exec(output)?.[1];
    assert.ok(dashboardUrl);
    assert.ok(mcpUrl);
    assert.equal((await fetch(`${dashboardUrl}/api/overview`)).status, 200);
    assert.match(mcpUrl, /\/mcp$/);
  } finally {
    child.kill();
    await new Promise(resolve => child.once('exit', resolve));
  }
});
