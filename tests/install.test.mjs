import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { excludeTalosFromGit } from '../dist/install/gitExclude.js';

test('Talos installation uses repository-local Git exclusions idempotently', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'talos-install-'));
  fs.mkdirSync(path.join(root, '.git', 'info'), { recursive: true });
  const exclude = path.join(root, '.git', 'info', 'exclude');
  fs.writeFileSync(exclude, '# user rule\n/local.cache\n');
  assert.equal(excludeTalosFromGit(root, ['AGENTS.md', '.codex/config.toml']), exclude);
  const once = fs.readFileSync(exclude, 'utf8');
  excludeTalosFromGit(root, ['AGENTS.md', '.codex/config.toml']);
  assert.equal(fs.readFileSync(exclude, 'utf8'), once);
  assert.match(once, /# user rule/);
  assert.match(once, /\/\.talos\//);
  assert.match(once, /\/AGENTS\.md/);
  assert.match(once, /\/\.codex\/config\.toml/);
});
