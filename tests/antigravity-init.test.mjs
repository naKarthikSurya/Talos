import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Antigravity init installs native agents without an Obsidian artifact vault', { timeout: 15_000 }, async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'talos-antigravity-'));
  fs.mkdirSync(path.join(workspace, '.git', 'info'), { recursive: true });
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, 'bin', 'cli.js'), 'init', '--target', 'antigravity'], { cwd: workspace, stdio: 'pipe' });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(output)));
  });
  assert.equal(fs.existsSync(path.join(workspace, 'GEMINI.md')), true);
  assert.equal(fs.existsSync(path.join(workspace, 'AGENTS.md')), true);
  assert.equal(fs.existsSync(path.join(workspace, '.gemini', 'agents', 'talos-engineering-lead.md')), true);
  assert.equal(fs.existsSync(path.join(workspace, '.talos', 'knowledge-vault')), false);
  const exclude = fs.readFileSync(path.join(workspace, '.git', 'info', 'exclude'), 'utf8');
  assert.match(exclude, /\/\.gemini\/agents\/talos-engineering-lead\.md/);
  assert.match(exclude, /\/GEMINI\.md/);
});
