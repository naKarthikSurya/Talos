# Talos Direct Agent Catalogue

Talos selects the smallest qualified, registered set of specialists for the user's current task. It does not require staged state. Its complete artifact allowlist is `.talos/implementation_plan.md`, `.talos/task_list.md`, and `.talos/final_walkthrough.md`.

## Core profiles

- **Coordination:** engineering lead, product manager, planner, codebase researcher, system architect
- **Implementation:** backend, frontend, QA/testing, security/observability
- **Conditional:** UX/UI, mobile, database, data, AI/ML, integration, DevOps/cloud, performance, SRE, technical writer, release, support

Use `.talos/registry.json` as the source of role, skill, workflow, and capability metadata. Load only the roles and skills relevant to the task. Work is bounded by scoped inputs, allowed tools, budgets, and explicit approvals; specialists must not recursively delegate or access `.git/`.

Keep the handoff to the next specialist concise: outcome, evidence, changed files, tests, risks, and next action.

The implementation plan consolidates requirements, architecture, contracts, security, and test strategy. The task list is the only progress tracker. The final walkthrough consolidates implementation results and evidence. No specialist may create another durable workflow document.
