import { AgentAssignment, TalosTarget } from '../orchestration/types.js';

export interface RoleDefinition {
  id: string;
  description: string;
  triggers: string[];
  skillCategories: string[];
  stages: string[];
  defaultScope: 'read-only' | 'component-write' | 'workspace-write';
  reviewers: string[];
}

export interface SkillDefinition {
  id: string;
  path: string;
  category: string;
  roles: string[];
  selectorGroup?: string;
  signals: string[];
  companions: string[];
  conflicts: string[];
  contextWeight: number;
}

export interface WorkflowStage {
  id: string;
  ownerRole: string;
  dependsOn: string[];
  approval: 'none' | 'required' | 'on-critical-high';
  parallelizable: boolean;
  outputs: string[];
}

export interface WorkflowDefinition { id: string; stages: WorkflowStage[] }
export interface StackProfile {
  id: string;
  signals: string[];
  exclusiveSelections: Record<string, string>;
  defaultCompanions: string[];
}

export interface TeamPolicy {
  maxMembers: number;
  maxAssignments: number;
  maxConcurrency: number;
  specialistRecursion: false;
  mandatoryGates: string[];
}

export interface TeamRegistry {
  schemaVersion: 1;
  roles: RoleDefinition[];
  skills: SkillDefinition[];
  workflows: WorkflowDefinition[];
  stackProfiles: StackProfile[];
  policy: TeamPolicy;
}

export interface TeamMember { role: string; skills: string[]; rationale: string[]; assignmentIds: string[] }
export interface TeamManifest {
  schemaVersion: 1;
  taskId: string;
  mode: 'feature' | 'product';
  workflow: string;
  stackProfiles: string[];
  terminalTarget: TalosTarget;
  execution: 'native' | 'sequential';
  members: TeamMember[];
  assignments: AgentAssignment[];
  approvalGates: string[];
}

export interface TeamRequest {
  taskId: string;
  mode: 'feature' | 'product';
  target: TalosTarget;
  stack: string[];
  features: string[];
  components: Array<'frontend' | 'backend' | 'mobile' | 'database' | 'data' | 'ai' | 'integration' | 'platform' | 'documentation'>;
}
