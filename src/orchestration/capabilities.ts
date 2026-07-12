import { CapabilityProfile, SCHEMA_VERSION, TALOS_TARGETS, TalosTarget } from './types.js';

const GEMINI_SOURCE = 'https://geminicli.com/docs/core/subagents/';

export const CAPABILITY_PROFILES: Record<TalosTarget, CapabilityProfile> = Object.fromEntries(
  TALOS_TARGETS.map(target => [target, {
    schemaVersion: SCHEMA_VERSION,
    target,
    delegation: target === 'gemini' ? 'supported' : 'unknown',
    concurrency: target === 'gemini' ? 'supported' : 'unknown',
    modelInheritance: target === 'gemini' ? 'supported' : 'unknown',
    telemetry: target === 'gemini' ? 'estimated' : 'unavailable',
    agentDefinitionPaths: target === 'gemini' ? ['.gemini/agents'] : [],
    limits: target === 'gemini' ? { turns: true, timeout: true } : {},
    evidence: target === 'gemini' ? [{ source: GEMINI_SOURCE, verifiedAt: '2026-06-08' }] : [],
  }]),
) as Record<TalosTarget, CapabilityProfile>;

export function getCapabilityProfile(target: string): CapabilityProfile | null {
  return TALOS_TARGETS.includes(target as TalosTarget) ? structuredClone(CAPABILITY_PROFILES[target as TalosTarget]) : null;
}

export function isProfileStale(profile: CapabilityProfile, now = new Date(), maxAgeDays = 180): boolean {
  if (profile.evidence.length === 0) return true;
  const newest = Math.max(...profile.evidence.map(item => Date.parse(item.verifiedAt)));
  return !Number.isFinite(newest) || now.getTime() - newest > maxAgeDays * 86_400_000;
}

export function selectExecution(profile: CapabilityProfile | null, mode: 'off' | 'sequential' | 'auto', now = new Date()): 'native' | 'sequential' {
  if (mode !== 'auto' || !profile || isProfileStale(profile, now)) return 'sequential';
  return profile.delegation === 'supported' && profile.modelInheritance === 'supported' ? 'native' : 'sequential';
}
