import fs from 'node:fs';
import path from 'node:path';
import { OrchestrationError } from '../orchestration/errors.js';
import { normalizeWorkspacePath } from '../orchestration/paths.js';
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
function uniqueIds(values, kind) {
    const result = new Set();
    for (const value of values) {
        if (!ID.test(value.id) || value.id.length > 63)
            throw new OrchestrationError('INVALID_SCHEMA', `Invalid ${kind} ID: ${value.id}`);
        if (result.has(value.id))
            throw new OrchestrationError('INVALID_SCHEMA', `Duplicate ${kind} ID: ${value.id}`);
        result.add(value.id);
    }
    return result;
}
function validateWorkflow(workflow, roles) {
    const stages = uniqueIds(workflow.stages, 'stage');
    const visiting = new Set();
    const visited = new Set();
    const byId = new Map(workflow.stages.map(stage => [stage.id, stage]));
    const visit = (id) => {
        if (visiting.has(id))
            throw new OrchestrationError('INVALID_SCHEMA', `Workflow cycle at ${id}`);
        if (visited.has(id))
            return;
        visiting.add(id);
        const stage = byId.get(id);
        if (!roles.has(stage.ownerRole))
            throw new OrchestrationError('INVALID_SCHEMA', `Unknown workflow role: ${stage.ownerRole}`);
        for (const dependency of stage.dependsOn) {
            if (!stages.has(dependency))
                throw new OrchestrationError('INVALID_SCHEMA', `Unknown workflow dependency: ${dependency}`);
            visit(dependency);
        }
        visiting.delete(id);
        visited.add(id);
    };
    for (const id of stages)
        visit(id);
}
export function validateRegistry(registry, projectRoot) {
    if (registry.schemaVersion !== 1)
        throw new OrchestrationError('INVALID_SCHEMA', 'Unsupported team registry schema');
    const roles = uniqueIds(registry.roles, 'role');
    const skills = uniqueIds(registry.skills, 'skill');
    uniqueIds(registry.workflows, 'workflow');
    uniqueIds(registry.stackProfiles, 'stack profile');
    for (const role of registry.roles)
        for (const reviewer of role.reviewers)
            if (!roles.has(reviewer) || reviewer === role.id)
                throw new OrchestrationError('INVALID_SCHEMA', `Invalid reviewer ${reviewer} for ${role.id}`);
    for (const skill of registry.skills) {
        if (skill.contextWeight <= 0)
            throw new OrchestrationError('INVALID_SCHEMA', `Invalid context weight for ${skill.id}`);
        for (const role of skill.roles)
            if (!roles.has(role))
                throw new OrchestrationError('INVALID_SCHEMA', `Unknown skill role: ${role}`);
        for (const related of [...skill.companions, ...skill.conflicts])
            if (!skills.has(related))
                throw new OrchestrationError('INVALID_SCHEMA', `Unknown related skill: ${related}`);
        if (projectRoot) {
            const relative = normalizeWorkspacePath(projectRoot, skill.path);
            if (!fs.existsSync(path.join(projectRoot, relative)))
                throw new OrchestrationError('INVALID_SCHEMA', `Missing skill file: ${skill.path}`);
        }
    }
    for (const workflow of registry.workflows)
        validateWorkflow(workflow, roles);
    for (const profile of registry.stackProfiles) {
        for (const skill of [...Object.values(profile.exclusiveSelections), ...profile.defaultCompanions])
            if (!skills.has(skill))
                throw new OrchestrationError('INVALID_SCHEMA', `Unknown stack skill: ${skill}`);
    }
    if (registry.policy.specialistRecursion !== false || registry.policy.maxMembers <= 0 || registry.policy.maxAssignments <= 0)
        throw new OrchestrationError('INVALID_SCHEMA', 'Unsafe team policy');
}
