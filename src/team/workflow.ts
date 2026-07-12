import { OrchestrationError } from '../orchestration/errors.js';
import { WorkflowDefinition } from './types.js';

export function workflowWaves(workflow: WorkflowDefinition): string[][] {
  const pending = new Map(workflow.stages.map(stage => [stage.id, stage]));
  const completed = new Set<string>();
  const waves: string[][] = [];
  while (pending.size) {
    const ready = [...pending.values()].filter(stage => stage.dependsOn.every(id => completed.has(id))).sort((a, b) => a.id.localeCompare(b.id));
    if (!ready.length) throw new OrchestrationError('INVALID_SCHEMA', 'Workflow contains a cycle');
    const wave = ready.filter((stage, index) => index === 0 || stage.parallelizable).map(stage => stage.id);
    waves.push(wave);
    wave.forEach(id => { pending.delete(id); completed.add(id); });
  }
  return waves;
}
