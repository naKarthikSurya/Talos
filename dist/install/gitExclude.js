import fs from 'node:fs';
import path from 'node:path';
const START = '# >>> talos local workspace >>>';
const END = '# <<< talos local workspace <<<';
function gitDirectory(projectRoot) {
    const dotGit = path.join(projectRoot, '.git');
    if (!fs.existsSync(dotGit))
        return null;
    if (fs.statSync(dotGit).isDirectory())
        return dotGit;
    const match = /^gitdir:\s*(.+)\s*$/im.exec(fs.readFileSync(dotGit, 'utf8'));
    if (!match)
        return null;
    return path.resolve(projectRoot, match[1]);
}
function pattern(value) {
    const normalized = value.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
    if (!normalized || normalized === '.git' || normalized.startsWith('.git/'))
        return null;
    return `/${normalized}${normalized.endsWith('/') ? '' : ''}`;
}
export function excludeTalosFromGit(projectRoot, generatedPaths = []) {
    const gitDir = gitDirectory(projectRoot);
    if (!gitDir)
        return null;
    const infoDir = path.join(gitDir, 'info');
    const target = path.join(infoDir, 'exclude');
    fs.mkdirSync(infoDir, { recursive: true });
    const paths = new Set(['/.talos/']);
    for (const value of generatedPaths) {
        const normalized = pattern(value);
        if (normalized)
            paths.add(normalized);
    }
    const block = `${START}\n${[...paths].sort().join('\n')}\n${END}`;
    const existing = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
    const start = existing.indexOf(START);
    const end = existing.indexOf(END);
    const updated = start >= 0 && end > start
        ? `${existing.slice(0, start)}${block}${existing.slice(end + END.length)}`
        : `${existing.trimEnd()}${existing.trim() ? '\n\n' : ''}${block}\n`;
    if (updated !== existing)
        fs.writeFileSync(target, updated, 'utf8');
    return target;
}
