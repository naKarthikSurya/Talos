import { getCapabilityProfile, selectExecution } from '../orchestration/capabilities.js';
import { AgentAssignment, SCHEMA_VERSION } from '../orchestration/types.js';
import { OrchestrationError } from '../orchestration/errors.js';
import { TeamManifest, TeamMember, TeamRegistry, TeamRequest } from './types.js';

const COMPONENT_ROLES: Record<string, string> = {
  frontend: 'frontend-developer', backend: 'backend-developer', mobile: 'mobile-engineer', database: 'database-engineer',
  data: 'data-engineer', ai: 'ai-ml-engineer', integration: 'integration-engineer', platform: 'devops-cloud-engineer', documentation: 'technical-writer',
};

export function buildTeam(registry: TeamRegistry, request: TeamRequest): TeamManifest {
  const profiles = request.stack.map(id => registry.stackProfiles.find(profile => profile.id === id));
  if (profiles.some(profile => !profile)) throw new OrchestrationError('INVALID_CONFIG', `Unknown or ambiguous stack: ${request.stack.filter((_, index) => !profiles[index]).join(', ')}`);
  const skillIds = new Set<string>();
  const selectors = new Map<string, string>();
  for (const profile of profiles) {
    for (const [group, skill] of Object.entries(profile!.exclusiveSelections)) {
      const existing = selectors.get(group);
      if (existing && existing !== skill) throw new OrchestrationError('INVALID_CONFIG', `Conflicting ${group}: ${existing} and ${skill}`);
      selectors.set(group, skill); skillIds.add(skill);
    }
    profile!.defaultCompanions.forEach(skill => skillIds.add(skill));
  }
  for (const feature of request.features) {
    for (const skill of registry.skills.filter(item => item.signals.includes(feature))) skillIds.add(skill.id);
  }
  for (const id of [...skillIds]) {
    const skill = registry.skills.find(item => item.id === id)!;
    skill.companions.forEach(item => skillIds.add(item));
    for (const conflict of skill.conflicts) if (skillIds.has(conflict)) throw new OrchestrationError('INVALID_CONFIG', `Conflicting skills: ${id} and ${conflict}`);
  }
  const roleIds = new Set(['engineering-lead', 'product-manager', 'system-architect', 'qa-testing-engineer', 'security-observability-lead', 'release-manager']);
  request.components.forEach(component => roleIds.add(COMPONENT_ROLES[component]));
  for (const skillId of skillIds) registry.skills.find(item => item.id === skillId)!.roles.forEach(role => { if (roleIds.has(role) || request.components.includes(role.split('-')[0] as never)) roleIds.add(role); });
  if (roleIds.size > registry.policy.maxMembers) throw new OrchestrationError('INVALID_CONFIG', 'Team exceeds maximum members');
  const execution = selectExecution(getCapabilityProfile(request.target), 'auto');
  const members: TeamMember[] = [];
  const assignments: AgentAssignment[] = [];
  for (const role of [...roleIds].sort()) {
    const roleSkills = [...skillIds].filter(id => registry.skills.find(item => item.id === id)!.roles.includes(role));
    const id = `${request.taskId.toLocaleLowerCase()}-${role}`.replace(/[^a-z0-9-]/g, '-');
    const member: TeamMember = { role, skills: roleSkills, rationale: role === 'engineering-lead' ? ['Coordinates the approved workflow'] : [`Owns ${role.replace(/-/g, ' ')} deliverables`], assignmentIds: [id] };
    members.push(member);
    assignments.push({ schemaVersion: SCHEMA_VERSION, id, taskId: request.taskId, stage: 'DIRECT', role, provider: request.target, model: 'inherit', objective: `Complete the ${role} deliverable`, acceptanceCriteria: ['Produce required evidence', 'Respect scope and budget'], readScopes: ['.'], writeScopes: role.includes('manager') || role.includes('architect') || role.includes('security') || role.includes('qa-') || role === 'engineering-lead' ? [] : [`work/${role}`], dependencies: role === 'engineering-lead' ? [] : [`${request.taskId.toLocaleLowerCase()}-engineering-lead`.replace(/[^a-z0-9-]/g, '-')], context: { files: [], handoffs: [] }, budget: { tokenLimit: 12000, warningPercent: 75, stopPercent: 95, handoffTokenLimit: 800, source: 'default' }, execution, status: 'pending' });
  }
  if (assignments.length > registry.policy.maxAssignments) throw new OrchestrationError('INVALID_CONFIG', 'Plan exceeds maximum assignments');
  return { schemaVersion: SCHEMA_VERSION, taskId: request.taskId, mode: request.mode, workflow: request.mode === 'product' ? 'product-delivery' : 'feature-delivery', stackProfiles: request.stack, terminalTarget: request.target, execution, members, assignments, approvalGates: registry.policy.mandatoryGates };
}
