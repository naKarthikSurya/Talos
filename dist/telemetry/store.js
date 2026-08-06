import fs from 'node:fs';
import path from 'node:path';
import { redactSecrets } from '../orchestration/redaction.js';
const EMPTY_METRICS = { updatedAt: new Date(0).toISOString(), counters: {}, gauges: {}, durations: {} };
const MAX_SPAN_FILE_BYTES = 5 * 1024 * 1024;
function telemetryDir(projectRoot) {
    return path.join(projectRoot, '.talos', 'runtime', 'telemetry');
}
function ensureDir(projectRoot) {
    const dir = telemetryDir(projectRoot);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    return dir;
}
function cleanText(value, limit = 240) {
    return redactSecrets(String(value)).replace(/[\r\n]+/g, ' ').slice(0, limit);
}
export function sanitizeAttributes(attributes) {
    const safe = {};
    for (const [key, value] of Object.entries(attributes)) {
        if (value === undefined || value === null)
            continue;
        if (/(prompt|response|content|source|code|arguments?|result|credential|secret|authorization|cookie)/i.test(key))
            continue;
        if (typeof value === 'number' && Number.isFinite(value))
            safe[key] = value;
        else if (typeof value === 'boolean')
            safe[key] = value;
        else
            safe[key] = cleanText(value);
    }
    return safe;
}
export function appendStoredSpan(projectRoot, span) {
    const dir = ensureDir(projectRoot);
    const target = path.join(dir, 'spans.jsonl');
    if (fs.existsSync(target) && fs.statSync(target).size >= MAX_SPAN_FILE_BYTES) {
        const rotated = path.join(dir, 'spans.1.jsonl');
        if (fs.existsSync(rotated))
            fs.rmSync(rotated);
        fs.renameSync(target, rotated);
    }
    fs.appendFileSync(target, `${JSON.stringify(span)}\n`, { encoding: 'utf8', mode: 0o600 });
}
export function readStoredSpans(projectRoot, limit = 200) {
    const target = path.join(telemetryDir(projectRoot), 'spans.jsonl');
    if (!fs.existsSync(target))
        return [];
    const lines = fs.readFileSync(target, 'utf8').split(/\r?\n/).filter(Boolean).slice(-Math.max(1, Math.min(limit, 1000)));
    const result = [];
    for (const line of lines) {
        try {
            result.push(JSON.parse(line));
        }
        catch { /* Ignore incomplete tail records. */ }
    }
    return result.reverse();
}
export function readMetricSnapshot(projectRoot) {
    const target = path.join(telemetryDir(projectRoot), 'metrics.json');
    if (!fs.existsSync(target))
        return structuredClone(EMPTY_METRICS);
    try {
        const parsed = JSON.parse(fs.readFileSync(target, 'utf8'));
        return { updatedAt: parsed.updatedAt, counters: parsed.counters ?? {}, gauges: parsed.gauges ?? {}, durations: parsed.durations ?? {} };
    }
    catch {
        return structuredClone(EMPTY_METRICS);
    }
}
function writeMetricSnapshot(projectRoot, snapshot) {
    const dir = ensureDir(projectRoot);
    const target = path.join(dir, 'metrics.json');
    const temp = path.join(dir, `.metrics.${process.pid}.tmp`);
    fs.writeFileSync(temp, `${JSON.stringify(snapshot, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
    if (fs.existsSync(target))
        fs.rmSync(target);
    fs.renameSync(temp, target);
}
export function incrementStoredCounter(projectRoot, name, value = 1) {
    const snapshot = readMetricSnapshot(projectRoot);
    snapshot.updatedAt = new Date().toISOString();
    snapshot.counters[name] = (snapshot.counters[name] ?? 0) + value;
    writeMetricSnapshot(projectRoot, snapshot);
}
export function setStoredGauge(projectRoot, name, value) {
    const snapshot = readMetricSnapshot(projectRoot);
    snapshot.updatedAt = new Date().toISOString();
    snapshot.gauges[name] = value;
    writeMetricSnapshot(projectRoot, snapshot);
}
export function recordStoredDuration(projectRoot, name, durationMs) {
    const snapshot = readMetricSnapshot(projectRoot);
    snapshot.updatedAt = new Date().toISOString();
    const current = snapshot.durations[name] ?? { count: 0, sumMs: 0, maxMs: 0 };
    current.count += 1;
    current.sumMs += durationMs;
    current.maxMs = Math.max(current.maxMs, durationMs);
    snapshot.durations[name] = current;
    writeMetricSnapshot(projectRoot, snapshot);
}
