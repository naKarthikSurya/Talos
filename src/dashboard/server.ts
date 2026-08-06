import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DELIVERY_ARTIFACT_PATHS } from '../orchestration/artifacts.js';
import { readState } from '../orchestration/state.js';
import { readMetricSnapshot, readStoredSpans, recordTelemetryEvent, setTelemetryGauge } from '../telemetry/index.js';
import { addMcpServer, readMcpRegistry, removeMcpServer, setMcpServerEnabled, type McpServerRecord } from '../mcp/registry.js';
import { AI_PROVIDERS, readAiConfiguration, writeAiConfiguration, type AiConfiguration } from '../config/ai.js';

export interface DashboardOptions { root?: string; host?: string; port?: number }
export interface DashboardInstance { server: http.Server; url: string; csrfToken: string; close(): Promise<void> }

const MAX_BODY = 64 * 1024;

function jsonFile<T>(target: string): T | null {
  if (!fs.existsSync(target)) return null;
  try { return JSON.parse(fs.readFileSync(target, 'utf8')) as T; } catch { return null; }
}

function sendJson(res: http.ServerResponse, status: number, value: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

async function body(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const value = Buffer.from(chunk);
    size += value.length;
    if (size > MAX_BODY) throw new Error('Request body is too large');
    chunks.push(value);
  }
  const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('JSON object required');
  return parsed as Record<string, unknown>;
}

function overview(root: string): Record<string, unknown> {
  const state = readState(root);
  const team = jsonFile<{ assignments?: Array<Record<string, unknown>>; members?: Array<Record<string, unknown>> }>(path.join(root, '.talos', 'runtime', 'team.json'));
  const agents = state?.assignments ?? team?.assignments ?? [];
  const counts = { running: 0, pending: 0, completed: 0, failed: 0, paused: 0, blocked: 0 };
  for (const agent of agents) {
    const status = String(agent.status) as keyof typeof counts;
    if (status in counts) counts[status] += 1;
  }
  const servers = readMcpRegistry(root);
  const roleRegistry = jsonFile<{ roles?: Array<{ id: string; description?: string }> }>(path.join(root, '.talos', 'registry.json'));
  setTelemetryGauge('agents.active', counts.running);
  setTelemetryGauge('agents.pending', counts.pending);
  setTelemetryGauge('mcp.servers.enabled', servers.filter(server => server.enabled).length);
  return {
    generatedAt: new Date().toISOString(),
    workspace: path.basename(root),
    telemetry: { enabled: process.env.TALOS_OTEL_ENABLED !== 'false' && process.env.OTEL_SDK_DISABLED !== 'true', otlpConfigured: Boolean(process.env.OTEL_EXPORTER_OTLP_ENDPOINT) },
    task: state ? { id: state.taskId, stage: state.stage, target: state.target, updatedAt: state.updatedAt } : null,
    counts,
    agents,
    members: team?.members ?? [],
    metrics: readMetricSnapshot(root),
    traces: readStoredSpans(root, 150),
    mcpServers: servers,
    aiConfiguration: readAiConfiguration(root),
    aiProviders: AI_PROVIDERS,
    availableRoles: roleRegistry?.roles?.map(role => ({ id: role.id, description: role.description ?? '' })) ?? [],
    artifacts: DELIVERY_ARTIFACT_PATHS.map(relative => ({ path: relative, exists: fs.existsSync(path.join(root, relative)) })),
    tools: ['talos_status', 'talos_list_agents', 'talos_report_agent_status', 'talos_get_metrics', 'talos_get_recent_traces', 'talos_get_ai_configuration', 'talos_list_mcp_servers', 'talos_list_artifacts', 'git_status', 'talos_add_mcp_server', 'talos_set_mcp_server_enabled', 'talos_remove_mcp_server'],
  };
}

function page(csrfToken: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="talos-csrf" content="${csrfToken}"><title>Talos Control Center</title><style>
:root{color-scheme:dark;--bg:#030303;--panel:#0a0a0a;--panel2:#101010;--line:#252525;--ink:#d2d2d2;--muted:#777;--accent:#a0a0a0;--danger:#8a6565}*{box-sizing:border-box}body{margin:0;background:#030303;font:14px/1.45 Inter,ui-sans-serif,system-ui;color:var(--ink)}header{padding:28px max(24px,5vw) 18px;display:flex;justify-content:space-between;align-items:end;border-bottom:1px solid #111}h1{margin:0;font-size:30px;letter-spacing:-1px;color:#e2e2e2}h2{font-size:15px;margin:0 0 16px;color:#c8c8c8}.sub,.muted{color:var(--muted)}main{padding:18px max(24px,5vw) 50px;display:grid;gap:16px}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:12px}.card,.panel{background:var(--panel);border:1px solid var(--line);border-radius:12px;box-shadow:0 16px 50px #000}.card{padding:17px}.value{font-size:26px;font-weight:750;color:#bebebe}.label{text-transform:uppercase;font-size:10px;letter-spacing:1.4px;color:var(--muted)}.grid{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(300px,.75fr);gap:16px}.panel{padding:18px;overflow:auto}table{border-collapse:collapse;width:100%;min-width:620px}th,td{padding:10px 9px;text-align:left;border-bottom:1px solid #202020}th{color:var(--muted);font-size:10px;text-transform:uppercase;letter-spacing:1px}.pill{display:inline-block;padding:3px 8px;border-radius:20px;background:#1a1a1a;color:#aaa;border:1px solid #303030;font-size:11px}.failed,.error{color:var(--danger)}button,input,select{font:inherit;border-radius:7px;border:1px solid #303030;background:#080808;color:var(--ink);padding:8px 10px}button{cursor:pointer;background:#181818;color:#c2c2c2}button:hover{border-color:#5a5a5a;background:#202020}form{display:grid;grid-template-columns:1fr 1fr;gap:9px}.wide{grid-column:1/-1}.tools{display:flex;gap:7px;flex-wrap:wrap}.tool{font-family:ui-monospace,monospace;font-size:11px;padding:5px 8px;background:#080808;border:1px solid #252525;border-radius:6px}.trace{padding:9px 0;border-bottom:1px solid #202020;display:grid;grid-template-columns:1fr auto;gap:8px}.trace small{color:var(--muted)}.dot{height:8px;width:8px;display:inline-block;border-radius:50%;background:#777;margin-right:7px}.dot.error{background:#755}.config-grid{display:grid;grid-template-columns:minmax(300px,.8fr) minmax(420px,1.2fr);gap:18px}.provider-row{display:grid;grid-template-columns:auto 140px 1fr;gap:9px;align-items:center;padding:9px 0;border-bottom:1px solid #202020}.provider-row label{min-width:110px}.routing-table{max-height:360px;overflow:auto;border:1px solid #202020;border-radius:8px}.routing-table table{min-width:500px}.section-title{margin:12px 0 8px;color:#aaa;font-size:12px;text-transform:uppercase;letter-spacing:1px}@media(max-width:850px){.grid,.config-grid{grid-template-columns:1fr}header{align-items:start;flex-direction:column;gap:8px}}
</style></head><body><header><div><div class="label">Agent operations</div><h1>Talos Control Center</h1><div class="sub" id="workspace">Connecting…</div></div><div class="muted" id="freshness"></div></header><main>
<section class="cards" id="cards"></section><section class="panel"><h2>AI and model routing</h2><form id="ai-config" class="wide"><div class="config-grid wide"><div><label class="label" for="default-provider">Default provider</label><select id="default-provider" class="wide"></select><div class="section-title">Providers</div><div id="providers"></div></div><div><div class="section-title">Role routing</div><div class="routing-table"><table><thead><tr><th>Role</th><th>Provider</th></tr></thead><tbody id="role-routing"></tbody></table></div></div></div><button type="submit">Save AI configuration</button><div id="ai-status" class="muted">Authentication remains with each IDE through OAuth. Talos stores no tokens or API keys.</div></form></section><section class="grid"><div class="panel"><h2>Agents</h2><table><thead><tr><th>Agent</th><th>Role</th><th>Provider</th><th>Model</th><th>Status</th><th>Execution</th><th>Budget</th></tr></thead><tbody id="agents"></tbody></table></div><div class="panel"><h2>Recent traces</h2><div id="traces"></div></div></section>
<section class="grid"><div class="panel"><h2>MCP servers</h2><table><thead><tr><th>Name</th><th>Transport</th><th>Auth</th><th>Approval</th><th>Enabled</th></tr></thead><tbody id="servers"></tbody></table></div><div class="panel"><h2>Add governed MCP server</h2><form id="add"><input name="id" placeholder="server-id" required><input name="name" placeholder="Display name" required><select name="transport"><option value="stdio">stdio</option><option value="streamable-http">Streamable HTTP</option></select><select name="authorization"><option value="none">No auth</option><option value="oauth">OAuth</option></select><input class="wide" name="location" placeholder="Command (stdio) or https://…/mcp" required><select name="approval"><option value="always">Always ask</option><option value="read-only">Read-only auto approval</option></select><button type="submit">Add disabled server</button><div class="wide muted" id="form-status">Secrets are never stored. OAuth credentials stay with the host client.</div></form></div></section>
<section class="panel"><h2>Available Talos MCP tools</h2><div class="tools" id="tools"></div></section></main><script>
const csrf=document.querySelector('meta[name=talos-csrf]').content;const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));let aiLoaded=false;
async function api(url,options={}){options.headers={...(options.headers||{}),'Content-Type':'application/json','X-Talos-CSRF':csrf};const r=await fetch(url,options);const data=await r.json();if(!r.ok)throw new Error(data.error||'Request failed');return data}
function card(label,value){return '<div class="card"><div class="value">'+esc(value)+'</div><div class="label">'+esc(label)+'</div></div>'}
function renderAi(d){if(aiLoaded)return;const c=d.aiConfiguration,providerOptions=d.aiProviders.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('');document.getElementById('default-provider').innerHTML=providerOptions;document.getElementById('default-provider').value=c.defaultProvider;document.getElementById('providers').innerHTML=d.aiProviders.map(p=>{const v=c.providers[p.id];return '<div class="provider-row" data-provider="'+esc(p.id)+'"><input class="provider-enabled" type="checkbox" '+(v.enabled?'checked':'')+' aria-label="Enable '+esc(p.name)+'"><label>'+esc(p.name)+'<br><small class="muted">Host OAuth</small></label><input class="provider-model" value="'+esc(v.model)+'" placeholder="inherit" aria-label="Model for '+esc(p.name)+'"></div>'}).join('');document.getElementById('role-routing').innerHTML=d.availableRoles.map(r=>{const options='<option value="inherit">Default provider</option>'+providerOptions;return '<tr><td>'+esc(r.id)+'</td><td><select data-role="'+esc(r.id)+'">'+options+'</select></td></tr>'}).join('');for(const select of document.querySelectorAll('[data-role]'))select.value=c.roleRouting[select.dataset.role]||'inherit';aiLoaded=true}
async function refresh(){try{const d=await api('/api/overview');renderAi(d);document.getElementById('workspace').textContent=d.workspace+(d.task?' · '+d.task.id+' · '+d.task.target:' · no active task');document.getElementById('freshness').textContent='Updated '+new Date(d.generatedAt).toLocaleTimeString();const m=d.metrics;document.getElementById('cards').innerHTML=card('Running',d.counts.running)+card('Pending',d.counts.pending)+card('Completed',d.counts.completed)+card('Errors',m.counters['operations.errors']||0)+card('Operations',m.counters['operations.total']||0)+card('MCP enabled',d.mcpServers.filter(x=>x.enabled).length);document.getElementById('agents').innerHTML=d.agents.length?d.agents.map(a=>'<tr><td>'+esc(a.id)+'</td><td>'+esc(a.role)+'</td><td>'+esc(a.provider||d.task?.target||'—')+'</td><td>'+esc(a.model||'inherit')+'</td><td><span class="pill '+esc(a.status)+'">'+esc(a.status)+'</span></td><td>'+esc(a.execution)+'</td><td>'+esc(a.budget?.tokenLimit||'—')+'</td></tr>').join(''):'<tr><td colspan="7" class="muted">No agent assignments have been planned.</td></tr>';document.getElementById('traces').innerHTML=d.traces.length?d.traces.slice(0,20).map(t=>'<div class="trace"><div><span class="dot '+esc(t.status)+'"></span>'+esc(t.name)+'<br><small>'+esc(new Date(t.timestamp).toLocaleTimeString())+'</small></div><small>'+esc(t.durationMs)+' ms</small></div>').join(''):'<div class="muted">No traces recorded yet.</div>';document.getElementById('servers').innerHTML=d.mcpServers.map(s=>'<tr><td>'+esc(s.name)+'</td><td>'+esc(s.transport)+'</td><td>'+esc(s.authorization)+'</td><td>'+esc(s.approval)+'</td><td>'+(s.id==='talos-local'?'<span class="pill">built-in</span>':'<button data-toggle="'+esc(s.id)+'" data-enabled="'+(!s.enabled)+'">'+(s.enabled?'Disable':'Enable')+'</button>')+'</td></tr>').join('');document.getElementById('tools').innerHTML=d.tools.map(x=>'<span class="tool">'+esc(x)+'</span>').join('')}catch(e){document.getElementById('freshness').textContent=e.message}}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-toggle]');if(!b)return;try{await api('/api/mcp/servers/'+encodeURIComponent(b.dataset.toggle),{method:'PATCH',body:JSON.stringify({enabled:b.dataset.enabled==='true',confirm:true})});await refresh()}catch(err){alert(err.message)}});
document.getElementById('add').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target),transport=f.get('transport'),location=String(f.get('location'));const payload={id:String(f.get('id')),name:String(f.get('name')),transport,enabled:false,authorization:String(f.get('authorization')),allowedRoles:[],allowedTools:[],approval:String(f.get('approval')),confirm:true};if(transport==='stdio'){payload.command=location;payload.args=[]}else payload.url=location;const status=document.getElementById('form-status');try{await api('/api/mcp/servers',{method:'POST',body:JSON.stringify(payload)});status.textContent='Server added. Review it before enabling.';e.target.reset();await refresh()}catch(err){status.textContent=err.message}});
document.getElementById('ai-config').addEventListener('submit',async e=>{e.preventDefault();const providers={};for(const row of document.querySelectorAll('[data-provider]'))providers[row.dataset.provider]={enabled:row.querySelector('.provider-enabled').checked,authentication:'host-oauth',model:row.querySelector('.provider-model').value.trim()||'inherit'};const roleRouting={};for(const select of document.querySelectorAll('[data-role]'))if(select.value!=='inherit')roleRouting[select.dataset.role]=select.value;const status=document.getElementById('ai-status');try{await api('/api/ai-config',{method:'PUT',body:JSON.stringify({defaultProvider:document.getElementById('default-provider').value,providers,roleRouting})});status.textContent='AI configuration saved locally. OAuth remains host-owned.';aiLoaded=false;await refresh()}catch(err){status.textContent=err.message}});refresh();setInterval(refresh,2500);
</script></body></html>`;
}

export async function startDashboardServer(options: DashboardOptions = {}): Promise<DashboardInstance> {
  const root = path.resolve(options.root ?? process.cwd());
  const host = options.host ?? '127.0.0.1';
  if (!['127.0.0.1', '::1', 'localhost'].includes(host)) throw new Error('Talos dashboard only binds to the local machine');
  const port = options.port ?? 3417;
  if (!Number.isSafeInteger(port) || port < 0 || port > 65535) throw new Error('Invalid dashboard port');
  const csrfToken = crypto.randomBytes(24).toString('base64url');
  const server = http.createServer(async (req, res) => {
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const url = new URL(req.url ?? '/', `http://${host}`);
    try {
      if (req.method === 'GET' && url.pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(page(csrfToken)); return; }
      if (req.method === 'GET' && url.pathname === '/api/overview') { sendJson(res, 200, overview(root)); return; }
      if (req.method !== 'GET' && req.headers['x-talos-csrf'] !== csrfToken) { sendJson(res, 403, { error: 'Invalid dashboard session token' }); return; }
      if (req.method === 'PUT' && url.pathname === '/api/ai-config') {
        const input = await body(req);
        const configuration = writeAiConfiguration(root, input as unknown as Omit<AiConfiguration, 'schemaVersion' | 'updatedAt'>);
        await recordTelemetryEvent('talos.dashboard.ai.configure', { 'talos.provider.name': configuration.defaultProvider, 'talos.providers.enabled': Object.values(configuration.providers).filter(provider => provider.enabled).length });
        sendJson(res, 200, { configuration }); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/mcp/servers') {
        const input = await body(req);
        if (input.confirm !== true) throw new Error('Explicit confirmation is required');
        delete input.confirm;
        const record = addMcpServer(root, input as unknown as Omit<McpServerRecord, 'createdAt' | 'updatedAt'>);
        await recordTelemetryEvent('talos.dashboard.mcp.add', { 'talos.mcp.server.id': record.id });
        sendJson(res, 201, { server: record }); return;
      }
      const match = url.pathname.match(/^\/api\/mcp\/servers\/([a-z0-9-]+)$/);
      if (match && req.method === 'PATCH') {
        const input = await body(req);
        if (input.confirm !== true || typeof input.enabled !== 'boolean') throw new Error('Enabled state and explicit confirmation are required');
        const record = setMcpServerEnabled(root, match[1], input.enabled);
        await recordTelemetryEvent('talos.dashboard.mcp.toggle', { 'talos.mcp.server.id': record.id, 'talos.mcp.server.enabled': record.enabled });
        sendJson(res, 200, { server: record }); return;
      }
      if (match && req.method === 'DELETE') {
        const input = await body(req);
        if (input.confirm !== true) throw new Error('Explicit confirmation is required');
        removeMcpServer(root, match[1]);
        await recordTelemetryEvent('talos.dashboard.mcp.remove', { 'talos.mcp.server.id': match[1] });
        sendJson(res, 200, { removed: match[1] }); return;
      }
      sendJson(res, 404, { error: 'Not found' });
    } catch (error) {
      await recordTelemetryEvent('talos.dashboard.request.error', { 'error.type': error instanceof Error ? error.name : 'Error' });
      sendJson(res, 400, { error: error instanceof Error ? error.message : 'Request failed' });
    }
  });
  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(port, host, resolve));
  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;
  return { server, url: `http://${host}:${actualPort}`, csrfToken, close: () => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())) };
}
