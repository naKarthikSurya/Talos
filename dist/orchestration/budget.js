import { OrchestrationError } from './errors.js';
export function estimateTokens(value) {
    return Math.ceil(Buffer.byteLength(value, 'utf8') / 4);
}
export function evaluateBudget(used, limit, warningPercent, stopPercent) {
    if (limit <= 0 || used < 0)
        throw new OrchestrationError('INVALID_CONFIG', 'Budget values must be positive');
    const percent = (used / limit) * 100;
    if (percent >= stopPercent)
        return 'stop';
    if (percent >= warningPercent)
        return 'warning';
    return 'ok';
}
