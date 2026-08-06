import fs from 'node:fs';
import path from 'node:path';
import { assertSecretFree } from '../orchestration/redaction.js';

export const AI_PROVIDERS = [
  { id: 'codex', name: 'Codex', host: 'OpenAI Codex' },
  { id: 'claude', name: 'Claude Code', host: 'Anthropic Claude Code' },
  { id: 'gemini', name: 'Gemini', host: 'Google Gemini CLI / IDE' },
  { id: 'antigravity', name: 'Antigravity', host: 'Google Antigravity' },
] as const;

export type AiProviderId = typeof AI_PROVIDERS[number]['id'];

export interface AiProviderConfig {
  enabled: boolean;
  authentication: 'host-oauth';
  model: string;
}

export interface AiConfiguration {
  schemaVersion: 1;
  defaultProvider: AiProviderId;
  providers: Record<AiProviderId, AiProviderConfig>;
  roleRouting: Record<string, AiProviderId | 'inherit'>;
  updatedAt: string;
}

function defaultConfig(): AiConfiguration {
  return {
    schemaVersion: 1,
    defaultProvider: 'codex',
    providers: Object.fromEntries(AI_PROVIDERS.map(provider => [provider.id, { enabled: true, authentication: 'host-oauth', model: 'inherit' }])) as Record<AiProviderId, AiProviderConfig>,
    roleRouting: {},
    updatedAt: new Date(0).toISOString(),
  };
}

function target(projectRoot: string): string {
  return path.join(projectRoot, '.talos', 'runtime', 'ai-config.json');
}

function validate(config: AiConfiguration): void {
  const ids = new Set<string>(AI_PROVIDERS.map(provider => provider.id));
  if (config.schemaVersion !== 1 || !ids.has(config.defaultProvider)) throw new Error('Invalid default AI provider');
  for (const id of ids) {
    const provider = config.providers[id as AiProviderId];
    if (!provider || typeof provider.enabled !== 'boolean' || provider.authentication !== 'host-oauth') throw new Error(`Invalid AI provider configuration: ${id}`);
    if (!provider.model.trim() || provider.model.length > 120 || /[\r\n]/.test(provider.model)) throw new Error(`Invalid model selection for ${id}`);
  }
  if (!config.providers[config.defaultProvider].enabled) throw new Error('Default AI provider must be enabled');
  if (Object.keys(config.roleRouting).length > 50) throw new Error('Too many role routing entries');
  for (const [role, provider] of Object.entries(config.roleRouting)) {
    if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(role) || (provider !== 'inherit' && !ids.has(provider))) throw new Error(`Invalid role routing entry: ${role}`);
    if (provider !== 'inherit' && !config.providers[provider].enabled) throw new Error(`Role ${role} routes to a disabled provider`);
  }
  assertSecretFree(JSON.stringify(config));
}

export function readAiConfiguration(projectRoot: string): AiConfiguration {
  const file = target(projectRoot);
  if (!fs.existsSync(file)) return defaultConfig();
  let parsed: AiConfiguration;
  try { parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as AiConfiguration; } catch { throw new Error('AI configuration is not valid JSON'); }
  validate(parsed);
  return parsed;
}

export function writeAiConfiguration(projectRoot: string, input: Omit<AiConfiguration, 'schemaVersion' | 'updatedAt'>): AiConfiguration {
  const config: AiConfiguration = { ...input, schemaVersion: 1, updatedAt: new Date().toISOString() };
  validate(config);
  const file = target(projectRoot);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(config, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  if (fs.existsSync(file)) fs.rmSync(file);
  fs.renameSync(temp, file);
  return config;
}
