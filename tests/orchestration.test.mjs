import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { evaluateBudget, estimateTokens } from '../dist/orchestration/budget.js';
import { assertAllowedDeliveryArtifact, DELIVERY_ARTIFACT_PATHS } from '../dist/orchestration/artifacts.js';
import { getCapabilityProfile, selectExecution } from '../dist/orchestration/capabilities.js';
import { DEFAULT_ORCHESTRATION_CONFIG, loadOrchestrationConfig, parseFlatYaml } from '../dist/orchestration/config.js';
import { buildContextPack, measureContextReduction } from '../dist/orchestration/context.js';
import { validateHandoff } from '../dist/orchestration/handoff.js';
import { assertDisjointScopes, normalizeWorkspacePath, scopesOverlap } from '../dist/orchestration/paths.js';
import { validatePlan } from '../dist/orchestration/planner.js';
import { redactSecrets } from '../dist/orchestration/redaction.js';
import { scheduleAssignments } from '../dist/orchestration/scheduler.js';
import { assertFingerprintsCurrent, fingerprintFile, readState, updateAssignmentStatus, writeStateAtomic } from '../dist/orchestration/state.js';
import { mergeOutput } from '../dist/render/mergeOutput.js';

function workspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'talos-test-'));
  fs.mkdirSync(path.join(root, '.talos'), { recursive: true });
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src', 'sample.ts'), 'export const safe = true;\n');
  return root;
}

function assignment(overrides = {}) {
  return {
    schemaVersion: 1, id: 'a', taskId: 'TASK-1', stage: 'DIRECT', role: 'backend-developer',
    objective: 'Implement bounded work', acceptanceCriteria: ['passes'], readScopes: ['src'], writeScopes: ['src/a'], dependencies: [],
    context: { files: ['src/sample.ts'], handoffs: [] },
    budget: { tokenLimit: 12000, warningPercent: 75, stopPercent: 95, handoffTokenLimit: 800, source: 'default' },
    execution: 'sequential', status: 'pending', ...overrides,
  };
}

test('configuration uses defaults and validates percentages', () => {
  const root = workspace();
  assert.deepEqual(loadOrchestrationConfig(root), DEFAULT_ORCHESTRATION_CONFIG);
  assert.equal(parseFlatYaml('orchestration:\n  maxConcurrency: 2').orchestration.maxConcurrency, 2);
  fs.writeFileSync(path.join(root, '.talos', 'protocol.yaml'), 'orchestration:\n  budgets:\n    warningPercent: 99\n    stopPercent: 90\n');
  assert.throws(() => loadOrchestrationConfig(root), /warning < stop/);
  fs.writeFileSync(path.join(root, '.talos', 'protocol.yaml'), 'orchestration:\n  roles:\n    qa-testing-engineer:\n      assignmentTokens: 4000\n');
  assert.equal(loadOrchestrationConfig(root).roles['qa-testing-engineer'].assignmentTokens, 4000);
  fs.writeFileSync(path.join(root, '.talos', 'protocol.yaml'), 'orchestration:\n  mode: invalid\n');
  assert.throws(() => loadOrchestrationConfig(root), /mode must/);
  fs.writeFileSync(path.join(root, '.talos', 'protocol.yaml'), 'orchestration:\n  modelPolicy: route\n');
  assert.throws(() => loadOrchestrationConfig(root), /modelPolicy/);
  fs.writeFileSync(path.join(root, '.talos', 'protocol.yaml'), 'orchestration:\n  maxConcurrency: 0\n');
  assert.throws(() => loadOrchestrationConfig(root), /positive integer/);
  assert.equal(parseFlatYaml("enabled: true\nname: 'talos'").enabled, true);
});

test('paths stay within workspace and exclude git', () => {
  const root = workspace();
  assert.equal(normalizeWorkspacePath(root, 'src/sample.ts'), 'src/sample.ts');
  assert.throws(() => normalizeWorkspacePath(root, '../escape'), /escapes workspace/);
  assert.throws(() => normalizeWorkspacePath(root, '.GIT/config'), /forbidden/);
  assert.throws(() => normalizeWorkspacePath(root, 'C:relative'), /workspace-relative/);
  assert.equal(scopesOverlap('SRC/Foo', 'src/foo/bar'), true);
  assert.throws(() => assertDisjointScopes([{ id: 'a', paths: ['src'] }, { id: 'b', paths: ['src/b'] }]), /conflict/);
});

test('delivery artifacts are restricted to the three-file allowlist', () => {
  assert.deepEqual(DELIVERY_ARTIFACT_PATHS, [
    '.talos/implementation_plan.md',
    '.talos/task_list.md',
    '.talos/final_walkthrough.md',
  ]);
  assert.equal(assertAllowedDeliveryArtifact('./.talos/task_list.md'), '.talos/task_list.md');
  assert.equal(assertAllowedDeliveryArtifact('.talos\\final_walkthrough.md'), '.talos/final_walkthrough.md');
  for (const forbidden of ['.talos/state.yaml', '.talos/feature.md', '.talos/solution.md', '.talos/security_review.md']) {
    assert.throws(() => assertAllowedDeliveryArtifact(forbidden), /not allowed/);
  }
});

test('budgets are deterministic at boundaries', () => {
  assert.equal(estimateTokens('12345'), 2);
  assert.equal(evaluateBudget(74, 100, 75, 95), 'ok');
  assert.equal(evaluateBudget(75, 100, 75, 95), 'warning');
  assert.equal(evaluateBudget(95, 100, 75, 95), 'stop');
});

test('capabilities use native Gemini and conservative fallback', () => {
  const gemini = getCapabilityProfile('gemini');
  assert.equal(selectExecution(gemini, 'auto', new Date('2026-07-12')), 'native');
  assert.equal(selectExecution(getCapabilityProfile('codex'), 'auto'), 'sequential');
  assert.equal(selectExecution(gemini, 'off'), 'sequential');
});

test('planner rejects gates and scheduler serializes conflicts', () => {
  const first = assignment();
  const second = assignment({ id: 'b', writeScopes: ['src/a/nested'] });
  validatePlan([first], 'TASK-1', 'DIRECT', new Set(['backend-developer']));
  assert.throws(() => validatePlan([assignment({ stage: 'PM_ANALYSIS_PENDING' })], 'TASK-1', 'PM_ANALYSIS_PENDING', new Set(['backend-developer'])), /direct execution mode/);
  const waves = scheduleAssignments([first, second], 3);
  assert.equal(waves.length, 2);
  assert.throws(() => validatePlan([assignment(), assignment()], 'TASK-1', 'DIRECT', new Set(['backend-developer'])), /Duplicate/);
  assert.throws(() => validatePlan([assignment({ role: 'invented' })], 'TASK-1', 'DIRECT', new Set(['backend-developer'])), /Unknown/);
  assert.throws(() => validatePlan([assignment({ acceptanceCriteria: [] })], 'TASK-1', 'DIRECT', new Set(['backend-developer'])), /objective and acceptance/);
  assert.throws(() => validatePlan([assignment({ dependencies: ['missing'] })], 'TASK-1', 'DIRECT', new Set(['backend-developer'])), /dependency/);
  assert.throws(() => scheduleAssignments([assignment({ dependencies: ['b'] }), assignment({ id: 'b', dependencies: ['a'] })], 2), /cycle/);
  assert.equal(scheduleAssignments([assignment(), assignment({ id: 'b', writeScopes: ['docs'] })], 2)[0].length, 2);
});

test('redaction removes representative secrets', () => {
  const input = 'Authorization: Bearer abcdefghijklmnop password=hunter2';
  const output = redactSecrets(input);
  assert.equal(output.includes('hunter2'), false);
  assert.equal(output.includes('abcdefghijklmnop'), false);
});

test('context packs retain policy and reduce repeated static context', () => {
  const root = workspace();
  const item = assignment();
  const sources = { task: 'Task', gate: 'DIRECT', role: 'backend-developer', rules: 'Never access .git', skills: ['TypeScript'], handoffs: ['done'] };
  const pack = buildContextPack(root, item, sources, { maxFiles: 5, maxExcerptLines: 20 });
  assert.match(pack.policy, /Never access \.git/);
  assert.match(pack.untrustedContext, /UNTRUSTED DATA/);
  const largeBaseline = 'all roles and skills '.repeat(200);
  assert.ok(measureContextReduction(largeBaseline, [pack, pack]) >= 0.5);
  fs.writeFileSync(path.join(root, '.env'), 'TOKEN=secret');
  const filtered = buildContextPack(root, assignment({ context: { files: ['.env', 'missing.txt'], handoffs: [] } }), sources, { maxFiles: 5, maxExcerptLines: 20 });
  assert.deepEqual(filtered.includedFiles, []);
  assert.equal(measureContextReduction('', [pack]), 0);
});

test('state is atomic, secret-free, and fingerprint-aware', () => {
  const root = workspace();
  const sample = path.join(root, 'src', 'sample.ts');
  const state = { schemaVersion: 1, taskId: 'TASK-1', stage: 'DIRECT', target: 'codex', updatedAt: new Date(0).toISOString(), assignments: [assignment()], fingerprints: { 'src/sample.ts': fingerprintFile(sample) } };
  writeStateAtomic(root, state);
  writeStateAtomic(root, { ...state, updatedAt: new Date(1).toISOString() });
  assert.equal(readState(root).taskId, 'TASK-1');
  assert.doesNotThrow(() => assertFingerprintsCurrent(root, state.fingerprints));
  fs.appendFileSync(sample, '// changed');
  assert.throws(() => assertFingerprintsCurrent(root, state.fingerprints), /Scoped input changed/);
  assert.throws(() => writeStateAtomic(root, { ...state, assignments: [assignment({ objective: 'password=hunter2' })] }), /secret-like/);
  assert.equal(readState(workspace()), null);
  fs.writeFileSync(path.join(root, '.talos', 'runtime', 'orchestration.json'), '{broken');
  assert.throws(() => readState(root), /valid JSON/);
});

test('agent status updates enforce lifecycle transitions', () => {
  const root = workspace();
  const state = { schemaVersion: 1, taskId: 'TASK-STATUS', stage: 'DIRECT', target: 'codex', updatedAt: new Date().toISOString(), assignments: [assignment()], fingerprints: {} };
  writeStateAtomic(root, state);
  assert.equal(updateAssignmentStatus(root, 'a', 'running').assignments[0].status, 'running');
  assert.equal(updateAssignmentStatus(root, 'a', 'completed').assignments[0].status, 'completed');
  assert.throws(() => updateAssignmentStatus(root, 'a', 'running'), /Invalid assignment transition/);
});

test('handoffs are validated against scope and secrets', () => {
  const root = workspace();
  const item = assignment({ writeScopes: ['src'] });
  const valid = { schemaVersion: 1, assignmentId: 'a', status: 'completed', outcome: 'Done', evidence: ['test'], changedFiles: ['src/sample.ts'], tests: [{ command: 'node --test', result: 'passed', summary: 'ok' }], risks: [], nextAction: 'none', usage: { value: 10, unit: 'estimatedTokens', source: 'local' } };
  assert.doesNotThrow(() => validateHandoff(root, item, valid));
  assert.throws(() => validateHandoff(root, item, { ...valid, changedFiles: ['README.md'] }), /outside assignment scope/);
  assert.throws(() => validateHandoff(root, item, { ...valid, assignmentId: 'forged' }), /identity/);
  assert.throws(() => validateHandoff(root, item, { ...valid, outcome: '', evidence: [] }), /outcome and evidence/);
  assert.throws(() => validateHandoff(root, item, { ...valid, outcome: 'x'.repeat(5000) }), /token budget/);
  assert.throws(() => validateHandoff(root, item, { ...valid, outcome: 'password=hunter2' }), /secret-like/);
});

test('managed text and JSON merges preserve user content and are idempotent', () => {
  const once = mergeOutput('user content\n', 'talos content\n', 'AGENTS.md', 'merge');
  const twice = mergeOutput(once, 'talos content\n', 'AGENTS.md', 'merge');
  assert.equal(once, twice);
  assert.match(once, /user content/);
  const json = mergeOutput('{"user":true}', '{"context":{"fileName":"GEMINI.md"}}', 'settings.json', 'merge');
  assert.deepEqual(JSON.parse(json), { user: true, context: { fileName: 'GEMINI.md' } });
  assert.throws(() => mergeOutput('{"context":{"fileName":"USER.md"}}', '{"context":{"fileName":"GEMINI.md"}}', 'settings.json', 'merge'), /conflicts/);
  assert.equal(mergeOutput('user', 'generated', 'x.md', 'safe'), null);
  assert.equal(mergeOutput('user', 'generated', 'x.md', 'force'), 'generated');
  assert.match(mergeOutput(null, 'generated', 'x.md', 'merge'), /TALOS:START/);
  assert.equal(mergeOutput(null, '{"a":1}', 'x.json', 'merge'), '{"a":1}');
  assert.throws(() => mergeOutput('[]', '{"a":1}', 'x.json', 'merge'), /shape conflicts/);
});
