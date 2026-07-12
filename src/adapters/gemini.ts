import { Adapter, OutputFile, TalosContext } from './index.js';
import { renderTemplate } from '../render/renderTemplate.js';
import { getAgentsMd, shouldIncludeAgentsMd } from './common.js';
import { CAPABILITY_PROFILES } from '../orchestration/capabilities.js';
import fs from 'node:fs';
import path from 'node:path';

const TALOS_AGENT_ROLES = [
  ['product-manager', 'Turns raw requests into approved, testable feature specifications.', 'read_file\n  - glob\n  - grep_search'],
  ['system-architect', 'Designs approved system architecture without writing implementation code.', 'read_file\n  - glob\n  - grep_search'],
  ['backend-developer', 'Implements bounded server-side or CLI assignments with tests.', 'read_file\n  - write_file\n  - replace\n  - glob\n  - grep_search\n  - run_shell_command'],
  ['frontend-developer', 'Implements bounded frontend assignments with accessibility and tests.', 'read_file\n  - write_file\n  - replace\n  - glob\n  - grep_search\n  - run_shell_command'],
  ['database-engineer', 'Reviews and implements safe data-layer assignments.', 'read_file\n  - write_file\n  - replace\n  - glob\n  - grep_search\n  - run_shell_command'],
  ['qa-testing-engineer', 'Creates and executes tests for approved acceptance criteria.', 'read_file\n  - write_file\n  - replace\n  - glob\n  - grep_search\n  - run_shell_command'],
  ['security-observability-lead', 'Reviews security boundaries and secret-safe observability.', 'read_file\n  - glob\n  - grep_search\n  - run_shell_command'],
  ['devops-cloud-engineer', 'Handles approved infrastructure and delivery assignments.', 'read_file\n  - write_file\n  - replace\n  - glob\n  - grep_search\n  - run_shell_command'],
] as const;

function agentRoles(context: TalosContext): ReadonlyArray<readonly [string, string, string]> {
  const registryPath = path.join(context.projectRoot, '.talos', 'registry.json');
  if (!fs.existsSync(registryPath)) return TALOS_AGENT_ROLES;
  try {
    const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8')) as { roles?: Array<{ id: string; description: string; defaultScope: string }> };
    if (!Array.isArray(registry.roles)) return TALOS_AGENT_ROLES;
    return registry.roles.map(role => [
      role.id,
      role.description,
      role.defaultScope === 'read-only' ? 'read_file\n  - glob\n  - grep_search' : 'read_file\n  - write_file\n  - replace\n  - glob\n  - grep_search\n  - run_shell_command',
    ] as const);
  } catch {
    return TALOS_AGENT_ROLES;
  }
}

export const geminiAdapter: Adapter = {
  name: 'gemini',
  capability: CAPABILITY_PROFILES.gemini,
  async render(context: TalosContext): Promise<OutputFile[]> {
    const outputs: OutputFile[] = [
      {
        path: 'GEMINI.md',
        content: renderTemplate('GEMINI.md.hbs', context),
        overwriteStrategy: 'merge',
      },
      {
        path: '.gemini/settings.json',
        content: JSON.stringify(
          {
            context: {
              fileName: "GEMINI.md"
            },
            approvalMode: "default"
          },
          null,
          2
        ),
        overwriteStrategy: 'safe',
      }
    ];
    if (shouldIncludeAgentsMd(false, context)) {
      const agentsMd = getAgentsMd(context);
      if (agentsMd) outputs.push(agentsMd);
    }
    if (!context.options.noAgents) {
      for (const [role, description, tools] of agentRoles(context)) {
        outputs.push({ path: `.gemini/agents/talos-${role}.md`, content: renderTemplate('gemini-agent.md.hbs', { role, description, tools }), overwriteStrategy: 'merge' });
      }
    }
    return outputs;
  },
};
