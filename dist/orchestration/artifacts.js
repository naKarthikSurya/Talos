import { OrchestrationError } from './errors.js';
export const DELIVERY_ARTIFACT_PATHS = [
    '.talos/implementation_plan.md',
    '.talos/task_list.md',
    '.talos/final_walkthrough.md',
];
const allowed = new Set(DELIVERY_ARTIFACT_PATHS);
export function assertAllowedDeliveryArtifact(candidate) {
    const normalized = candidate.replace(/\\/g, '/').replace(/^\.\//, '');
    if (!allowed.has(normalized)) {
        throw new OrchestrationError('FORBIDDEN_PATH', `Talos delivery artifact is not allowed: ${candidate}`);
    }
    return normalized;
}
