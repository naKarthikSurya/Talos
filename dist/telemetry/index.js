import crypto from 'node:crypto';
import { SpanStatusCode, metrics, trace } from '@opentelemetry/api';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { BatchSpanProcessor, SimpleSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';
import { appendStoredSpan, incrementStoredCounter, readMetricSnapshot, recordStoredDuration, sanitizeAttributes, setStoredGauge, } from './store.js';
const VERSION = '1.2.0';
let projectRoot = process.cwd();
let sdk;
let initialized = false;
let enabled = true;
const locallyStoredSpanIds = new Set();
let operationsCounter;
let operationErrorsCounter;
let operationDuration;
const customCounters = new Map();
function hrTimeMs(value) {
    return value[0] * 1000 + value[1] / 1_000_000;
}
class LocalSpanExporter {
    root;
    constructor(root) {
        this.root = root;
    }
    export(spans, callback) {
        try {
            for (const span of spans) {
                const context = span.spanContext();
                if (locallyStoredSpanIds.delete(context.spanId))
                    continue;
                appendStoredSpan(this.root, {
                    timestamp: new Date(hrTimeMs(span.startTime)).toISOString(),
                    name: span.name,
                    traceId: context.traceId,
                    spanId: context.spanId,
                    parentSpanId: span.parentSpanContext?.spanId,
                    durationMs: Math.round(hrTimeMs(span.duration) * 100) / 100,
                    status: span.status.code === SpanStatusCode.ERROR ? 'error' : span.status.code === SpanStatusCode.OK ? 'ok' : 'unset',
                    attributes: sanitizeAttributes(span.attributes),
                    events: span.events.slice(0, 20).map(event => ({ name: event.name.slice(0, 100), timestamp: new Date(hrTimeMs(event.time)).toISOString() })),
                });
            }
            callback({ code: 0 });
        }
        catch (error) {
            callback({ code: 1, error: error instanceof Error ? error : new Error(String(error)) });
        }
    }
    async shutdown() { }
}
function endpoint(base, signal) {
    const clean = base.replace(/\/$/, '');
    return clean.endsWith(`/v1/${signal}`) ? clean : `${clean}/v1/${signal}`;
}
export function initializeTelemetry(root = process.cwd()) {
    if (initialized)
        return;
    initialized = true;
    projectRoot = root;
    enabled = process.env.TALOS_OTEL_ENABLED !== 'false' && process.env.OTEL_SDK_DISABLED !== 'true';
    if (!enabled)
        return;
    const spanProcessors = [new SimpleSpanProcessor(new LocalSpanExporter(root))];
    const metricReaders = [];
    const otlpEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim();
    const traceEndpoint = process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT?.trim() || (otlpEndpoint ? endpoint(otlpEndpoint, 'traces') : undefined);
    const metricsEndpoint = process.env.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT?.trim() || (otlpEndpoint ? endpoint(otlpEndpoint, 'metrics') : undefined);
    if (traceEndpoint) {
        spanProcessors.push(new BatchSpanProcessor(new OTLPTraceExporter({ url: traceEndpoint })));
    }
    if (metricsEndpoint) {
        metricReaders.push(new PeriodicExportingMetricReader({
            exporter: new OTLPMetricExporter({ url: metricsEndpoint }),
            exportIntervalMillis: 15_000,
        }));
    }
    sdk = new NodeSDK({
        resource: resourceFromAttributes({
            [ATTR_SERVICE_NAME]: process.env.OTEL_SERVICE_NAME || 'talos',
            [ATTR_SERVICE_VERSION]: VERSION,
            'service.instance.id': `${process.pid}`,
            'talos.workspace.name': root.split(/[\\/]/).at(-1) || 'workspace',
        }),
        spanProcessors,
        metricReaders,
    });
    sdk.start();
    const meter = metrics.getMeter('talos', VERSION);
    operationsCounter = meter.createCounter('talos.operations.total', { description: 'Completed Talos operations' });
    operationErrorsCounter = meter.createCounter('talos.operations.errors', { description: 'Failed Talos operations' });
    operationDuration = meter.createHistogram('talos.operation.duration', { description: 'Talos operation duration', unit: 'ms' });
    meter.createObservableGauge('talos.agents.active', { description: 'Number of active Talos agent assignments' })
        .addCallback(result => result.observe(readMetricSnapshot(projectRoot).gauges['agents.active'] ?? 0));
    meter.createObservableGauge('talos.mcp.servers.enabled', { description: 'Number of enabled MCP servers' })
        .addCallback(result => result.observe(readMetricSnapshot(projectRoot).gauges['mcp.servers.enabled'] ?? 0));
}
export async function shutdownTelemetry() {
    const active = sdk;
    sdk = undefined;
    if (active)
        await active.shutdown();
}
function safeAttributes(attributes) {
    return sanitizeAttributes(attributes);
}
export async function withTelemetrySpan(name, attributes, operation) {
    if (!enabled)
        return operation({});
    const start = performance.now();
    const sanitized = safeAttributes(attributes);
    return trace.getTracer('talos', VERSION).startActiveSpan(name, { attributes: sanitized }, async (span) => {
        let failed = false;
        try {
            const result = await operation(span);
            span.setStatus({ code: SpanStatusCode.OK });
            incrementStoredCounter(projectRoot, 'operations.total');
            operationsCounter?.add(1, { 'talos.operation.name': name.slice(0, 100) });
            return result;
        }
        catch (error) {
            failed = true;
            span.recordException(error instanceof Error ? error : new Error(String(error)));
            span.setStatus({ code: SpanStatusCode.ERROR, message: error instanceof Error ? error.message.slice(0, 160) : 'operation failed' });
            incrementStoredCounter(projectRoot, 'operations.errors');
            operationErrorsCounter?.add(1, { 'talos.operation.name': name.slice(0, 100) });
            throw error;
        }
        finally {
            const duration = performance.now() - start;
            recordStoredDuration(projectRoot, name, duration);
            operationDuration?.record(duration, { 'talos.operation.name': name.slice(0, 100) });
            const context = span.spanContext();
            const traceId = /^0+$/.test(context.traceId) ? crypto.randomBytes(16).toString('hex') : context.traceId;
            const spanId = /^0+$/.test(context.spanId) ? crypto.randomBytes(8).toString('hex') : context.spanId;
            locallyStoredSpanIds.add(spanId);
            appendStoredSpan(projectRoot, {
                timestamp: new Date(Date.now() - duration).toISOString(),
                name,
                traceId,
                spanId,
                durationMs: Math.round(duration * 100) / 100,
                status: failed ? 'error' : 'ok',
                attributes: sanitized,
                events: [],
            });
            span.end();
            locallyStoredSpanIds.delete(spanId);
        }
    });
}
export async function recordTelemetryEvent(name, attributes = {}) {
    await withTelemetrySpan(name, attributes, () => undefined);
}
export function incrementTelemetryCounter(name, value = 1) {
    if (!enabled)
        return;
    if (!/^[a-z0-9_.-]{1,80}$/i.test(name) || !Number.isFinite(value))
        throw new Error('Invalid telemetry counter');
    incrementStoredCounter(projectRoot, name, value);
    let counter = customCounters.get(name);
    if (!counter) {
        counter = metrics.getMeter('talos', VERSION).createCounter(`talos.${name}`);
        customCounters.set(name, counter);
    }
    counter.add(value);
}
export function setTelemetryGauge(name, value) {
    if (!enabled)
        return;
    setStoredGauge(projectRoot, name, value);
}
export { readMetricSnapshot, readStoredSpans } from './store.js';
