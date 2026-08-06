import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { initializeTelemetry, readMetricSnapshot, readStoredSpans, shutdownTelemetry, withTelemetrySpan } from '../dist/telemetry/index.js';

test('OTEL spans and local metrics are bounded and redact sensitive attributes', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'talos-otel-'));
  fs.mkdirSync(path.join(root, '.talos'), { recursive: true });
  initializeTelemetry(root);
  await withTelemetrySpan('talos.test.operation', {
    'talos.agent.role': 'qa-testing-engineer',
    'prompt.content': 'do not retain this',
    note: 'Bearer definitely-not-a-real-token',
  }, async () => undefined);
  await shutdownTelemetry();
  const spans = readStoredSpans(root, 10);
  assert.equal(spans.length, 1);
  assert.equal(spans[0].name, 'talos.test.operation');
  assert.equal(spans[0].attributes['talos.agent.role'], 'qa-testing-engineer');
  assert.equal('prompt.content' in spans[0].attributes, false);
  assert.equal(spans[0].attributes.note, '[REDACTED]');
  const metrics = readMetricSnapshot(root);
  assert.equal(metrics.counters['operations.total'], 1);
  assert.equal(metrics.durations['talos.test.operation'].count, 1);
});
