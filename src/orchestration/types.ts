export const SCHEMA_VERSION = 1 as const;

export const TALOS_TARGETS = [
  'antigravity', 'claude', 'codex', 'gemini', 'cursor', 'cline', 'aider', 'windsurf',
] as const;
export type TalosTarget = typeof TALOS_TARGETS[number];
export type Support = 'supported' | 'unsupported' | 'unknown';
export type Telemetry = 'exact' | 'estimated' | 'unavailable';
export type ExecutionMode = 'off' | 'sequential' | 'auto';
export type AssignmentStatus = 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'blocked';

export interface CapabilityProfile {
  schemaVersion: 1;
  target: TalosTarget;
  delegation: Support;
  concurrency: Support;
  modelInheritance: Support;
  telemetry: Telemetry;
  agentDefinitionPaths: string[];
  limits: { turns?: boolean; actions?: boolean; timeout?: boolean };
  evidence: { source: string; verifiedAt: string }[];
}

export interface BudgetConfig {
  taskTokens: number;
  assignmentTokens: number;
  warningPercent: number;
  stopPercent: number;
  handoffTokens: number;
}

export interface OrchestrationConfig {
  mode: ExecutionMode;
  maxConcurrency: number;
  modelPolicy: 'inherit';
  budgets: BudgetConfig;
  context: { maxFiles: number; maxExcerptLines: number };
  roles: Record<string, Partial<BudgetConfig>>;
}

export interface AgentAssignment {
  schemaVersion: 1;
  id: string;
  taskId: string;
  stage: string;
  role: string;
  provider?: TalosTarget;
  model?: string;
  objective: string;
  acceptanceCriteria: string[];
  readScopes: string[];
  writeScopes: string[];
  dependencies: string[];
  context: { files: string[]; handoffs: string[] };
  budget: {
    tokenLimit: number;
    warningPercent: number;
    stopPercent: number;
    handoffTokenLimit: number;
    source: 'configured' | 'default';
  };
  execution: 'native' | 'sequential';
  status: AssignmentStatus;
}

export interface AgentHandoff {
  schemaVersion: 1;
  assignmentId: string;
  status: 'completed' | 'paused' | 'failed' | 'blocked';
  outcome: string;
  evidence: string[];
  changedFiles: string[];
  tests: { command: string; result: 'passed' | 'failed' | 'not-run'; summary: string }[];
  risks: string[];
  nextAction: string;
  usage: { value: number; unit: 'tokens' | 'estimatedTokens'; source: string };
}

export interface OrchestrationState {
  schemaVersion: 1;
  taskId: string;
  stage: string;
  target: TalosTarget;
  updatedAt: string;
  assignments: AgentAssignment[];
  fingerprints: Record<string, string>;
}

export interface ContextPack {
  assignmentId: string;
  policy: string;
  untrustedContext: string;
  estimatedTokens: number;
  includedFiles: string[];
}
