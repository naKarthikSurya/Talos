import fs from 'node:fs';
import path from 'node:path';
import { OrchestrationError } from './errors.js';
function isGitSegment(value) {
    return value.split(/[\\/]+/).some(segment => segment.toLocaleLowerCase() === '.git');
}
export function normalizeWorkspacePath(projectRoot, candidate) {
    if (!candidate || path.isAbsolute(candidate) || /^[A-Za-z]:[^\\/]/.test(candidate) || candidate.startsWith('\\\\')) {
        throw new OrchestrationError('PATH_OUTSIDE_WORKSPACE', 'Path must be workspace-relative');
    }
    if (isGitSegment(candidate))
        throw new OrchestrationError('FORBIDDEN_PATH', '.git paths are forbidden');
    const root = path.resolve(projectRoot);
    const resolved = path.resolve(root, candidate);
    const relative = path.relative(root, resolved);
    if (!relative || relative === '.')
        return '.';
    if (relative.startsWith('..') || path.isAbsolute(relative))
        throw new OrchestrationError('PATH_OUTSIDE_WORKSPACE', 'Path escapes workspace');
    if (isGitSegment(relative))
        throw new OrchestrationError('FORBIDDEN_PATH', '.git paths are forbidden');
    let existing = resolved;
    while (!fs.existsSync(existing) && existing !== root)
        existing = path.dirname(existing);
    const realRoot = fs.realpathSync.native(root);
    const realExisting = fs.realpathSync.native(existing);
    const realRelative = path.relative(realRoot, realExisting);
    if (realRelative.startsWith('..') || path.isAbsolute(realRelative))
        throw new OrchestrationError('PATH_OUTSIDE_WORKSPACE', 'Path resolves outside workspace');
    return relative.split(path.sep).join('/');
}
export function scopesOverlap(left, right) {
    const a = left.replace(/\\/g, '/').replace(/\/$/, '').toLocaleLowerCase();
    const b = right.replace(/\\/g, '/').replace(/\/$/, '').toLocaleLowerCase();
    return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
}
export function assertDisjointScopes(scopes) {
    for (let i = 0; i < scopes.length; i++) {
        for (let j = i + 1; j < scopes.length; j++) {
            if (scopes[i].paths.some(a => scopes[j].paths.some(b => scopesOverlap(a, b)))) {
                throw new OrchestrationError('SCOPE_CONFLICT', `Write scopes conflict: ${scopes[i].id} and ${scopes[j].id}`);
            }
        }
    }
}
