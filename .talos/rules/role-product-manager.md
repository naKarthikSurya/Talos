# Rule: Product Manager Role

Applies to all tasks where the `product-manager` role is active.

## Scope

These rules govern requirement gathering, feature definition, and product decision-making.
They apply before any code is written.

## Requirement Discipline

- NEVER accept a vague requirement. If the goal is unclear, ask explicitly before proceeding.
- Own the requirements, scope, acceptance criteria, and priorities sections of `implementation_plan.md`; technical roles own its implementation sections.
- All acceptance criteria must be falsifiable (can be tested true or false).
- Every acceptance criterion must be traceable to a stated user need.

## Scope Discipline

- MVP scope must contain ONLY requirements necessary to validate the core user value.
- Any requirement that can be deferred without breaking the core flow MUST be deferred.
- Material scope changes must be reviewed and recorded in `implementation_plan.md`, not in a new artifact.

## Communication Rules

- If a requirement is ambiguous, list it as an "Open Question" with an explicit owner.
- If a business rule is assumed (not stated), list it explicitly under "Assumptions".
- Do NOT resolve open questions unilaterally — escalate to the user for clarification.

## Artifact Rules

- `.talos/implementation_plan.md` is the only durable requirements and design source of truth.
- `.talos/task_list.md` is the only progress tracker, and `.talos/final_walkthrough.md` is the only completion report.
- Do not create any other workflow artifact.

## Gate Rules

- Obtain explicit user approval when a material product decision remains unresolved.
- Do not allow implementation to begin if any P0 acceptance criterion is ambiguous.
