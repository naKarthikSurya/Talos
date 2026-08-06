import { OrchestrationError } from './errors.js';

export const DELIVERY_ARTIFACT_PATHS = [
  '.talos/implementation_plan.md',
  '.talos/task_list.md',
  '.talos/final_walkthrough.md',
] as const;

export type DeliveryArtifactPath = typeof DELIVERY_ARTIFACT_PATHS[number];

const allowed = new Set<string>(DELIVERY_ARTIFACT_PATHS);

export function assertAllowedDeliveryArtifact(candidate: string): DeliveryArtifactPath {
  const normalized = candidate.replace(/\\/g, '/').replace(/^\.\//, '');
  if (!allowed.has(normalized)) {
    throw new OrchestrationError('FORBIDDEN_PATH', `Talos delivery artifact is not allowed: ${candidate}`);
  }
  return normalized as DeliveryArtifactPath;
}
