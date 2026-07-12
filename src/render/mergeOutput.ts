import { OrchestrationError } from '../orchestration/errors.js';

const START = '<!-- TALOS:START -->';
const END = '<!-- TALOS:END -->';

function structuralMerge(existing: unknown, generated: unknown, trail = ''): unknown {
  if (existing === undefined) return generated;
  if (generated === null || typeof generated !== 'object' || Array.isArray(generated)) {
    if (JSON.stringify(existing) !== JSON.stringify(generated)) throw new OrchestrationError('MERGE_CONFLICT', `User-owned JSON value conflicts at ${trail || '<root>'}`);
    return existing;
  }
  if (existing === null || typeof existing !== 'object' || Array.isArray(existing)) throw new OrchestrationError('MERGE_CONFLICT', `JSON shape conflicts at ${trail || '<root>'}`);
  const result = { ...(existing as Record<string, unknown>) };
  for (const [key, value] of Object.entries(generated as Record<string, unknown>)) result[key] = structuralMerge(result[key], value, trail ? `${trail}.${key}` : key);
  return result;
}

export function mergeOutput(existing: string | null, generated: string, filePath: string, strategy: 'safe' | 'merge' | 'force'): string | null {
  if (strategy === 'force') return generated;
  if (existing === null) {
    if (strategy === 'merge' && !filePath.toLocaleLowerCase().endsWith('.json')) return `${START}\n${generated.trimEnd()}\n${END}\n`;
    return generated;
  }
  if (strategy === 'safe') return null;
  if (existing === generated) return existing;
  if (filePath.toLocaleLowerCase().endsWith('.json')) return `${JSON.stringify(structuralMerge(JSON.parse(existing), JSON.parse(generated)), null, 2)}\n`;
  const block = `${START}\n${generated.trimEnd()}\n${END}`;
  const start = existing.indexOf(START);
  const end = existing.indexOf(END);
  if (start >= 0 && end > start) return `${existing.slice(0, start)}${block}${existing.slice(end + END.length)}`;
  return `${existing.trimEnd()}\n\n${block}\n`;
}
