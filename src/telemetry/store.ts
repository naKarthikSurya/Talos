import fs from 'node:fs';
import path from 'node:path';
import { redactSecrets } from '../orchestration/redaction.js';

export interface StoredSpan {
  timestamp: string;
  name: string;
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  durationMs: number;
  status: 'ok' | 'error' | 'unset';
  attributes: Record<string, string | number | boolean>;
  events: Array<{ name: string; timestamp: string }>;
}

export interface MetricSnapshot {
  updatedAt: string;
  counters: Record<string, number>;
  gauges: Record<string, number>;
  durations: Record<string, { count: number; sumMs: number; maxMs: number }>;
}

const EMPTY_METRICS: MetricSnapshot = { updatedAt: new Date(0).toISOString(), counters: {}, gauges: {}, durations: {} };
const MAX_SPAN_FILE_BYTES = 5 * 1024 * 1024;

function telemetryDir(projectRoot: string): string {
  return path.join(projectRoot, '.talos', 'runtime', 'telemetry');
}

function ensureDir(projectRoot: string): string {
  const dir = telemetryDir(projectRoot);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

function cleanText(value: unknown, limit = 240): string {
  return redactSecrets(String(value)).replace(/[\r\n]+/g, ' ').slice(0, limit);
}

export function sanitizeAttributes(attributes: Record<string, unknown>): Record<string, string | number | boolean> {
  const safe: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(attributes)) {
    if (value === undefined || value === null) continue;
    if (/(prompt|response|content|source|code|arguments?|result|credential|secret|authorization|cookie)/i.test(key)) continue;
    if (typeof value === 'number' && Number.isFinite(value)) safe[key] = value;
    else if (typeof value === 'boolean') safe[key] = value;
    else safe[key] = cleanText(value);
  }
  return safe;
}

export function appendStoredSpan(projectRoot: string, span: StoredSpan): void {
  const dir = ensureDir(projectRoot);
  const target = path.join(dir, 'spans.jsonl');
  if (fs.existsSync(target) && fs.statSync(target).size >= MAX_SPAN_FILE_BYTES) {
    const rotated = path.join(dir, 'spans.1.jsonl');
    if (fs.existsSync(rotated)) fs.rmSync(rotated);
    fs.renameSync(target, rotated);
  }
  fs.appendFileSync(target, `${JSON.stringify(span)}\n`, { encoding: 'utf8', mode: 0o600 });
}

export function readStoredSpans(projectRoot: string, limit = 200): StoredSpan[] {
  const target = path.join(telemetryDir(projectRoot), 'spans.jsonl');
  if (!fs.existsSync(target)) return [];
  const lines = fs.readFileSync(target, 'utf8').split(/\r?\n/).filter(Boolean).slice(-Math.max(1, Math.min(limit, 1000)));
  const result: StoredSpan[] = [];
  for (const line of lines) {
    try { result.push(JSON.parse(line) as StoredSpan); } catch { /* Ignore incomplete tail records. */ }
  }
  return result.reverse();
}

export function readMetricSnapshot(projectRoot: string): MetricSnapshot {
  const target = path.join(telemetryDir(projectRoot), 'metrics.json');
  if (!fs.existsSync(target)) return structuredClone(EMPTY_METRICS);
  try {
    const parsed = JSON.parse(fs.readFileSync(target, 'utf8')) as MetricSnapshot;
    return { updatedAt: parsed.updatedAt, counters: parsed.counters ?? {}, gauges: parsed.gauges ?? {}, durations: parsed.durations ?? {} };
  } catch {
    return structuredClone(EMPTY_METRICS);
  }
}

function writeMetricSnapshot(projectRoot: string, snapshot: MetricSnapshot): void {
  const dir = ensureDir(projectRoot);
  const target = path.join(dir, 'metrics.json');
  const temp = path.join(dir, `.metrics.${process.pid}.tmp`);
  fs.writeFileSync(temp, `${JSON.stringify(snapshot, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  if (fs.existsSync(target)) fs.rmSync(target);
  fs.renameSync(temp, target);
}

export function incrementStoredCounter(projectRoot: string, name: string, value = 1): void {
  const snapshot = readMetricSnapshot(projectRoot);
  snapshot.updatedAt = new Date().toISOString();
  snapshot.counters[name] = (snapshot.counters[name] ?? 0) + value;
  writeMetricSnapshot(projectRoot, snapshot);
}

export function setStoredGauge(projectRoot: string, name: string, value: number): void {
  const snapshot = readMetricSnapshot(projectRoot);
  snapshot.updatedAt = new Date().toISOString();
  snapshot.gauges[name] = value;
  writeMetricSnapshot(projectRoot, snapshot);
}

export function recordStoredDuration(projectRoot: string, name: string, durationMs: number): void {
  const snapshot = readMetricSnapshot(projectRoot);
  snapshot.updatedAt = new Date().toISOString();
  const current = snapshot.durations[name] ?? { count: 0, sumMs: 0, maxMs: 0 };
  current.count += 1;
  current.sumMs += durationMs;
  current.maxMs = Math.max(current.maxMs, durationMs);
  snapshot.durations[name] = current;
  writeMetricSnapshot(projectRoot, snapshot);
}
