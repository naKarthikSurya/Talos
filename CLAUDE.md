# Talos Direct-Delivery Workspace

Work directly from the user's current request and relevant repository files. Do not require `state.yaml`. The only durable delivery artifacts are `@.talos/implementation_plan.md`, `@.talos/task_list.md`, and `@.talos/final_walkthrough.md`.

- Select only needed roles and skills from `@.talos/registry.json`.
- Keep supplied context compact and scoped to the task.
- Respect path, tool, MCP, budget, and approval limits.
- Never expose secrets, inspect provider credentials, or access `.git/`.
- Run relevant tests before completion.
- Do not create feature, solution, contract, status, review, or other progress artifacts.
