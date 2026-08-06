# Talos Direct-Delivery Conventions

Talos is task-directed rather than stage-directed. Start from the user's request and only load the relevant repository files, role definitions, and skills.

- Do not create `state.yaml`. The artifact allowlist is `.talos/implementation_plan.md`, `.talos/task_list.md`, and `.talos/final_walkthrough.md` only.
- Consolidate requirements, design, contracts, and validation strategy into the implementation plan instead of separate files.
- Select the smallest qualified specialist set from `.talos/registry.json`.
- Keep agent contexts and handoffs short; use `.talos/runtime/` only for compact resumable execution state.
- Preserve least-privilege paths, tools, MCP capabilities, and approval requirements.
- Run relevant tests and report the result.
