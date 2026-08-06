import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildTeam } from '../dist/team/builder.js';
import { loadTeamRegistry } from '../dist/team/registry.js';
import { validateRegistry } from '../dist/team/validate.js';
import { workflowWaves } from '../dist/team/workflow.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const registry = loadTeamRegistry(root);
const request = (overrides = {}) => ({ taskId: 'TASK-GOLDEN', mode: 'feature', target: 'codex', stack: [], features: [], components: [], ...overrides });
const skills = manifest => new Set(manifest.members.flatMap(member => member.skills));

test('registry is structurally valid and specialist recursion is disabled', () => {
  assert.doesNotThrow(() => validateRegistry(registry, root));
  assert.equal(registry.policy.specialistRecursion, false);
  assert.equal(registry.roles.length, 20);
  assert.ok(registry.skills.length >= 45);
});

test('registry validation fails closed for unsafe definitions', () => {
  const mutate = callback => { const value = structuredClone(registry); callback(value); return value; };
  assert.throws(() => validateRegistry(mutate(value => { value.roles[1].id = value.roles[0].id; })), /Duplicate role/);
  assert.throws(() => validateRegistry(mutate(value => { value.roles[0].id = 'Invalid ID'; })), /Invalid role/);
  assert.throws(() => validateRegistry(mutate(value => { value.roles[0].reviewers = ['engineering-lead']; })), /Invalid reviewer/);
  assert.throws(() => validateRegistry(mutate(value => { value.skills[0].roles = ['missing-role']; })), /Unknown skill role/);
  assert.throws(() => validateRegistry(mutate(value => { value.skills[0].companions = ['missing-skill']; })), /Unknown related skill/);
  assert.throws(() => validateRegistry(mutate(value => { value.workflows[0].stages[0].ownerRole = 'missing-role'; })), /Unknown workflow role/);
  assert.throws(() => validateRegistry(mutate(value => { value.workflows[0].stages[0].dependsOn = ['missing-stage']; })), /Unknown workflow dependency/);
  assert.throws(() => validateRegistry(mutate(value => { value.workflows[0].stages[0].dependsOn = ['release']; })), /Workflow cycle/);
  assert.throws(() => validateRegistry(mutate(value => { value.stackProfiles[0].defaultCompanions = ['missing-skill']; })), /Unknown stack skill/);
  assert.throws(() => validateRegistry(mutate(value => { value.policy.specialistRecursion = true; })), /Unsafe team policy/);
});

test('registry loader rejects missing and malformed registries', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'talos-registry-'));
  fs.mkdirSync(path.join(temp, '.talos'));
  assert.throws(() => loadTeamRegistry(temp), /Missing/);
  fs.writeFileSync(path.join(temp, '.talos', 'registry.json'), '{broken');
  assert.throws(() => loadTeamRegistry(temp), /valid JSON/);
});

test('Next.js team selects one frontend framework and excludes Three.js by default', () => {
  const manifest = buildTeam(registry, request({ stack: ['nextjs'], components: ['frontend'] }));
  const selected = skills(manifest);
  assert.equal(selected.has('nextjs-expert'), true);
  for (const excluded of ['react-expert', 'angular-expert', 'vue-expert', 'svelte-expert', 'threejs-webgl']) assert.equal(selected.has(excluded), false);
  assert.equal(manifest.execution, 'sequential');
});

test('3D Next.js product adds Three.js without adding another framework', () => {
  const selected = skills(buildTeam(registry, request({ stack: ['nextjs'], features: ['threejs'], components: ['frontend'] })));
  assert.equal(selected.has('nextjs-expert'), true);
  assert.equal(selected.has('threejs-webgl'), true);
  assert.equal([...selected].filter(id => ['react-expert', 'nextjs-expert', 'angular-expert', 'vue-expert', 'svelte-expert'].includes(id)).length, 1);
});

test('conflicting frontend profiles fail closed', () => {
  assert.throws(() => buildTeam(registry, request({ stack: ['nextjs', 'angular'], components: ['frontend'] })), /Conflicting frontend-framework/);
});

test('mobile product staffs mobile engineer and excludes web frontend', () => {
  const manifest = buildTeam(registry, request({ mode: 'product', stack: ['react-native'], components: ['mobile'] }));
  assert.equal(manifest.members.some(member => member.role === 'mobile-engineer'), true);
  assert.equal(manifest.members.some(member => member.role === 'frontend-developer'), false);
  assert.equal(skills(manifest).has('react-native-expert'), true);
});

test('backend-only API does not staff frontend or mobile', () => {
  const manifest = buildTeam(registry, request({ stack: ['nestjs', 'postgresql'], components: ['backend', 'database'] }));
  assert.equal(manifest.members.some(member => member.role === 'backend-developer'), true);
  assert.equal(manifest.members.some(member => member.role === 'database-engineer'), true);
  assert.equal(manifest.members.some(member => ['frontend-developer', 'mobile-engineer'].includes(member.role)), false);
});

test('LLM feature selects evaluation and responsible AI companions', () => {
  const manifest = buildTeam(registry, request({ features: ['llm'], components: ['ai', 'backend'] }));
  const selected = skills(manifest);
  assert.equal(selected.has('llm-integration'), true);
  assert.equal(selected.has('ai-evaluation'), true);
  assert.equal(selected.has('responsible-ai'), true);
});

test('unknown stack asks for resolution by failing before implementation', () => {
  assert.throws(() => buildTeam(registry, request({ stack: ['unknown-stack'], components: ['frontend'] })), /Unknown or ambiguous stack/);
});

test('workflow graphs preserve required approval sequence', () => {
  const feature = registry.workflows.find(item => item.id === 'feature-delivery');
  const waves = workflowWaves(feature);
  assert.deepEqual(waves[3], ['security-strategy', 'test-strategy']);
  assert.equal(feature.stages.find(stage => stage.id === 'release').approval, 'required');
});

test('selected team context is at least 60 percent smaller than universal catalogue', () => {
  const manifest = buildTeam(registry, request({ stack: ['nextjs', 'nestjs', 'postgresql'], components: ['frontend', 'backend', 'database'] }));
  const selected = skills(manifest);
  const totalWeight = registry.skills.reduce((sum, skill) => sum + skill.contextWeight, 0);
  const selectedWeight = registry.skills.filter(skill => selected.has(skill.id)).reduce((sum, skill) => sum + skill.contextWeight, 0);
  assert.ok(1 - selectedWeight / totalWeight >= 0.6);
});

test('new skills follow concise skill-creator frontmatter rules', () => {
  const names = ['vue-expert','threejs-webgl','express-fastify-expert','react-native-expert','data-pipeline-engineering','llm-integration','kubernetes-operations','technical-writing'];
  for (const name of names) {
    const content = fs.readFileSync(path.join(root, 'templates', 'core', 'skills', name, 'SKILL.md'), 'utf8');
    const frontmatter = content.split('---')[1];
    assert.deepEqual(frontmatter.trim().split(/\r?\n/).map(line => line.split(':')[0]), ['name', 'description']);
    assert.ok(content.split(/\r?\n/).length < 120);
  }
});

test('workspace state and legacy artifacts are not shipped in templates', () => {
  for (const file of ['state.yaml','task.md','feature.md','solution.md','implementation_steps.md','security_review.md','test_strategy.md','pm_view.md','full_implementation.md']) {
    assert.equal(fs.existsSync(path.join(root, 'templates', 'core', file)), false);
  }
});
