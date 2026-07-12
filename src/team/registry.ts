import fs from 'node:fs';
import path from 'node:path';
import { OrchestrationError } from '../orchestration/errors.js';
import { TeamRegistry } from './types.js';
import { validateRegistry } from './validate.js';

export function loadTeamRegistry(projectRoot: string): TeamRegistry {
  const registryPath = path.join(projectRoot, '.talos', 'registry.json');
  if (!fs.existsSync(registryPath)) throw new OrchestrationError('INVALID_SCHEMA', 'Missing .talos/registry.json');
  let parsed: unknown;
  try { parsed = JSON.parse(fs.readFileSync(registryPath, 'utf8')); } catch { throw new OrchestrationError('INVALID_SCHEMA', 'Team registry is not valid JSON'); }
  const registry = parsed as TeamRegistry;
  validateRegistry(registry, projectRoot);
  return registry;
}
