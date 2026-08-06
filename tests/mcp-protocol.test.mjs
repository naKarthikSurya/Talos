import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

import { createTalosMcpServer } from '../dist/mcp/server.js';

test('Talos MCP server negotiates the protocol and exposes governed tools', async () => {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createTalosMcpServer();
  const client = new Client({ name: 'talos-test-client', version: '1.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  try {
    const listed = await client.listTools();
    const names = listed.tools.map(tool => tool.name);
    for (const required of ['talos_status', 'talos_list_agents', 'talos_report_agent_status', 'talos_get_metrics', 'talos_get_ai_configuration', 'talos_add_mcp_server', 'talos_remove_mcp_server']) {
      assert.equal(names.includes(required), true, `missing MCP tool ${required}`);
    }
    const result = await client.callTool({ name: 'talos_get_metrics', arguments: {} });
    assert.equal(result.isError, false);
    assert.equal(typeof result.structuredContent.metrics, 'object');
  } finally {
    await client.close();
    await server.close();
  }
});
