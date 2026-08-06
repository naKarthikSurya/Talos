# Talos Direct-Delivery Workspace

Talos uses direct, task-scoped execution. Do not require `state.yaml`. The only durable delivery artifacts Talos may create are `.talos/implementation_plan.md`, `.talos/task_list.md`, and `.talos/final_walkthrough.md`.

## Operating rules

- Work from the user's current request and the relevant repository files only.
- Keep requirements, architecture, contracts, and validation strategy in `implementation_plan.md`; keep execution tracking in `task_list.md`; write results and test evidence in `final_walkthrough.md`.
- Do not create feature, solution, contract, status, review, or other progress artifacts.
- Select the smallest qualified set of specialist roles and skills from `.talos/registry.json`.
- Keep context compact: include only files needed for the assigned work; summarize handoffs.
- Use deny-by-default tools, paths, MCP capabilities, and external writes.
- Never expose secrets, read provider credential stores, or access `.git/`.
- Keep changes small and reviewable, then run relevant tests before claiming completion.
- Ask for approval only for consequential actions, such as destructive commands, deployments, migrations, external writes, or sensitive files.

` .talos/runtime/` may hold compact, resumable execution state. It is not planning context and must never contain credentials or full model output.
