import fs from 'node:fs';
import path from 'node:path';
import { OrchestrationError } from './errors.js';
import { BudgetConfig, ExecutionMode, OrchestrationConfig } from './types.js';

export const DEFAULT_ORCHESTRATION_CONFIG: OrchestrationConfig = {
  mode: 'auto',
  maxConcurrency: 3,
  modelPolicy: 'inherit',
  budgets: {
    taskTokens: 60000,
    assignmentTokens: 12000,
    warningPercent: 75,
    stopPercent: 95,
    handoffTokens: 800,
  },
  context: { maxFiles: 20, maxExcerptLines: 240 },
  roles: {},
};

function scalar(value: string): string | number | boolean {
  const clean = value.trim().replace(/^['"]|['"]$/g, '');
  if (/^-?\d+$/.test(clean)) return Number(clean);
  if (clean === 'true' || clean === 'false') return clean === 'true';
  return clean;
}

// Parses the small scalar-only YAML subset used by Talos protocol settings.
export function parseFlatYaml(source: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const stack: { indent: number; value: Record<string, unknown> }[] = [{ indent: -1, value: result }];
  for (const rawLine of source.split(/\r?\n/)) {
    if (!rawLine.trim() || rawLine.trimStart().startsWith('#') || rawLine.trimStart().startsWith('- ')) continue;
    const match = /^(\s*)([A-Za-z0-9_-]+):(?:\s*(.*))?$/.exec(rawLine);
    if (!match) continue;
    const indent = match[1].length;
    while (stack.length > 1 && stack.at(-1)!.indent >= indent) stack.pop();
    const parent = stack.at(-1)!.value;
    if (match[3] === undefined || match[3].trim() === '') {
      const child: Record<string, unknown> = {};
      parent[match[2]] = child;
      stack.push({ indent, value: child });
    } else {
      parent[match[2]] = scalar(match[3].split(' #')[0]);
    }
  }
  return result;
}

function positiveInteger(value: unknown, fallback: number, name: string): number {
  if (value === undefined) return fallback;
  if (!Number.isSafeInteger(value) || Number(value) <= 0) {
    throw new OrchestrationError('INVALID_CONFIG', `${name} must be a positive integer`);
  }
  return Number(value);
}

export function loadOrchestrationConfig(projectRoot: string): OrchestrationConfig {
  const protocolPath = path.join(projectRoot, '.talos', 'protocol.yaml');
  if (!fs.existsSync(protocolPath)) return structuredClone(DEFAULT_ORCHESTRATION_CONFIG);
  const root = parseFlatYaml(fs.readFileSync(protocolPath, 'utf8'));
  const raw = (root.orchestration ?? {}) as Record<string, unknown>;
  const budgets = (raw.budgets ?? {}) as Record<string, unknown>;
  const context = (raw.context ?? {}) as Record<string, unknown>;
  const rawRoles = (raw.roles ?? {}) as Record<string, unknown>;
  const mode = (raw.mode ?? DEFAULT_ORCHESTRATION_CONFIG.mode) as ExecutionMode;
  if (!['off', 'sequential', 'auto'].includes(mode)) throw new OrchestrationError('INVALID_CONFIG', 'mode must be off, sequential, or auto');
  if (raw.modelPolicy !== undefined && raw.modelPolicy !== 'inherit') throw new OrchestrationError('INVALID_CONFIG', 'modelPolicy must be inherit');
  const warningPercent = positiveInteger(budgets.warningPercent, 75, 'warningPercent');
  const stopPercent = positiveInteger(budgets.stopPercent, 95, 'stopPercent');
  if (warningPercent >= stopPercent || stopPercent > 100) throw new OrchestrationError('INVALID_CONFIG', 'budget percentages must satisfy warning < stop <= 100');
  const roles: Record<string, Partial<BudgetConfig>> = {};
  for (const [role, rawValue] of Object.entries(rawRoles)) {
    if (!rawValue || typeof rawValue !== 'object') throw new OrchestrationError('INVALID_CONFIG', `Role budget ${role} must be a mapping`);
    const value = rawValue as Record<string, unknown>;
    roles[role] = {};
    for (const key of ['taskTokens', 'assignmentTokens', 'warningPercent', 'stopPercent', 'handoffTokens'] as const) {
      if (value[key] !== undefined) roles[role][key] = positiveInteger(value[key], 1, `roles.${role}.${key}`);
    }
    const roleWarning = roles[role].warningPercent ?? warningPercent;
    const roleStop = roles[role].stopPercent ?? stopPercent;
    if (roleWarning >= roleStop || roleStop > 100) throw new OrchestrationError('INVALID_CONFIG', `Role budget percentages are invalid for ${role}`);
  }
  return {
    mode,
    maxConcurrency: positiveInteger(raw.maxConcurrency, 3, 'maxConcurrency'),
    modelPolicy: 'inherit',
    budgets: {
      taskTokens: positiveInteger(budgets.taskTokens, 60000, 'taskTokens'),
      assignmentTokens: positiveInteger(budgets.assignmentTokens, 12000, 'assignmentTokens'),
      warningPercent,
      stopPercent,
      handoffTokens: positiveInteger(budgets.handoffTokens, 800, 'handoffTokens'),
    },
    context: {
      maxFiles: positiveInteger(context.maxFiles, 20, 'maxFiles'),
      maxExcerptLines: positiveInteger(context.maxExcerptLines, 240, 'maxExcerptLines'),
    },
    roles,
  };
}

export function resolveBudget(config: OrchestrationConfig, role: string, override: Partial<BudgetConfig> = {}): BudgetConfig {
  return { ...config.budgets, ...(config.roles[role] ?? {}), ...override };
}
