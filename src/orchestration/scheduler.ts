import { AgentAssignment } from './types.js';
import { scopesOverlap } from './paths.js';

export function scheduleAssignments(assignments: AgentAssignment[], maxConcurrency: number): AgentAssignment[][] {
  const pending = new Map(assignments.map(item => [item.id, item]));
  const completed = new Set(assignments.filter(item => item.status === 'completed').map(item => item.id));
  const waves: AgentAssignment[][] = [];
  while (pending.size > 0) {
    const eligible = [...pending.values()].filter(item => item.dependencies.every(id => completed.has(id)));
    if (eligible.length === 0) throw new Error('Assignment dependency cycle or unresolved dependency');
    eligible.sort((a, b) => a.id.localeCompare(b.id));
    const wave: AgentAssignment[] = [];
    for (const candidate of eligible) {
      const conflict = wave.some(active => candidate.writeScopes.some(a => active.writeScopes.some(b => scopesOverlap(a, b))));
      if (!conflict && wave.length < Math.max(1, maxConcurrency)) wave.push(candidate);
    }
    if (wave.length === 0) wave.push(eligible[0]);
    waves.push(wave);
    for (const item of wave) {
      pending.delete(item.id);
      completed.add(item.id);
    }
  }
  return waves;
}
