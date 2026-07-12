import { redactSecrets } from './redaction.js';
export function serializeAuditEvent(event) {
    return JSON.stringify({ schemaVersion: 1, ...event, outcome: event.outcome ? redactSecrets(event.outcome).slice(0, 500) : undefined });
}
