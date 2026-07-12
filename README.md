<!-- TALOS_PROTOCOL_ACTIVE: ALWAYS_FOLLOW .cursorrules AND .talos/state.yaml -->
# Talos

**Talos** is an autonomous, role-based AI engineering engine built for Antigravity. It transforms raw requests into deterministic results through a governed lifecycle of Roles, Skills, and Artifacts.

---

## Installation

### Install into your project

```bash
# Via SSH (recommended)
npm install git+ssh://git@github.com:naKarthikSurya/Talos.git --no-save

# Via HTTPS
npm install https://github.com/naKarthikSurya/Talos.git --no-save
```

> `--no-save` keeps this out of your `package.json` â€” it's a local AI workflow tool, not a production dependency.

### Initialize Talos

```bash
npx talos init
```

This will:

1. **Auto-sync** `templates/` from the live `.talos/` and `.talos/` in the package
2. **Copy** `.talos/`, `.talos/`, and `.cursorrules` into your current project
3. **Add** all folders/files to `.git/info/exclude` to keep them out of version control
4. **Automate**: The `.cursorrules` file automatically instructs any AI assistant to follow the squad protocol without manual setup.

### After making changes to roles, skills, rules, or workflows

Run the sync command inside the squad package to rebuild `templates/` automatically:

```bash
npx talos sync
```

This deletes the old `templates/` contents and rebuilds them fresh from the current `.talos/` and `.talos/`. No manual copying needed.

### Configure your stack

Open `.talos/state.yaml` and update the `## Stack` section to match your project:

```markdown
frontend: nextjs      # react | nextjs | angular
backend: nestjs       # nestjs | fastapi | django
database: postgresql  # postgresql | mongodb | redis
cloud: aws            # aws | gcp | azure | none
```

Roles read this to automatically select the correct Skill (e.g. `nestjs-expert` vs `fastapi-expert`).

### Removal

```bash
npm uninstall talos-ai --no-save
rm -rf .talos .talos
```

---

## How It Works

Talos is organized into four layers:

```
Role â†’ selects â†’ Skills
Role â†’ enforces â†’ Rules
Role â†’ follows â†’ Workflow
Workflow â†’ produces â†’ Antigravity Artifacts
```

A task always moves forward through **stages**, each stage owned by a **Role**, producing an **Artifact** that must be reviewed before the next stage begins.

---

## Project Structure

```
.talos/
  roles/        # 11 Role definitions â€” each Role owns a domain
  skills/       # 41 Skills â€” technical deep-dives used by Roles
  rules/        # 11 Role-specific rule files â€” enforced constraints
  workflows/    # 12 Role-specific workflow files â€” phased procedures

.talos/
  state.yaml      # Current task state, stage, stack config, and artifact status

templates/      # Scaffold source â€” auto-managed by the CLI
                # Rebuilt automatically on every `init` and `sync` run
                # Never edit manually â€” always edit .talos/ and .talos/ directly
```

---

## The 20 Roles

Each Role has a `ROLE.md` in `.talos/roles/`, a dedicated rule file in `.talos/rules/`, and a workflow file in `.talos/workflows/`.

| Role | Domain | Mapped Skills |
|---|---|---|
| `product-manager` (@pm) | Requirements, MVP, user stories | `requirement-analysis`, `mvp-planning`, `user-story-definition` |
| `project-manager` (@project) | Sprint planning, estimation, documentation | `agile-scrum-master`, `task-estimation`, `technical-documentation` |
| `ux-ui-designer` (@designer) | UX flows, UI components, responsive design | `ux-research-flows`, `ui-component-design`, `responsive-design-expert` |
| `system-architect` (@architect) | Architecture, scalability, security design | `distributed-systems-design`, `scalability-architect`, `security-architecture` |
| `frontend-developer` (@frontend) | Frontend implementation | `react-expert`, `nextjs-expert`, `angular-expert`, `tailwind-styling` |
| `backend-developer` (@backend) | Backend APIs, services, database integration | `nestjs-expert`, `fastapi-expert`, `django-expert`, `api-design-standard` |
| `database-engineer` (@db) | Schema design, migrations, query optimization | `postgresql-optimization`, `nosql-modeling`, `database-migration-lead` |
| `devops-cloud-engineer` (@devops) | Containers, CI/CD, cloud infrastructure | `docker-containerization`, `ci-cd-pipelines`, `aws-infrastructure` |
| `qa-testing-engineer` (@qa) | Unit, integration, E2E, performance testing | `unit-integration-testing`, `e2e-playwright-cypress`, `performance-load-testing` |
| `security-observability-lead` (@security) | Auth, security hardening, logging, monitoring | `auth-security-hardening`, `logging-monitoring-grafana`, `error-tracking-sentry` |
| `maintenance-support-engineer` (@maintenance) | Bug fixes, refactoring, dependency management, incidents | `legacy-code-refactoring`, `dependency-lifecycle-management`, `incident-response-debugging` |
| `engineering-lead` | Team staffing, scheduling, handoff consolidation | Registry and orchestration policy |
| `mobile-engineer` | iOS, Android, and cross-platform delivery | React Native, Flutter, SwiftUI, Kotlin |
| `data-engineer` | Pipelines, transformations, analytics | Data pipeline and analytics engineering |
| `ai-ml-engineer` | AI/ML integration and evaluation | LLM integration, evaluation, responsible AI |
| `integration-engineer` | External and cross-system integration | API, WebSocket, integration contracts |
| `site-reliability-engineer` | Reliability and production readiness | SRE, Kubernetes, cost optimization |
| `performance-engineer` | Performance and load validation | Performance/load testing |
| `technical-writer` | User and maintainer documentation | Technical writing |
| `release-manager` | Release evidence and approval | Release management |

---

## The Standard Feature Workflow

Every new feature follows this stage progression. Each stage is owned by a Role and produces an Antigravity Artifact.

```
PM_ANALYSIS_PENDING        # Command: /pm-analysis
  â””â”€ Role: @pm
  â””â”€ Artifact: feature.md (type: other) â† USER APPROVAL REQUIRED

ARCHITECT_DESIGN_PENDING   # Command: /architect-design
  â””â”€ Role: @architect
  â””â”€ Artifact: solution.md (type: implementation_plan) â† USER APPROVAL REQUIRED
  â””â”€ Artifact: backend_contract.md (type: other)

SECURITY_REVIEW_PENDING    # Command: /security-audit
  â””â”€ Role: @security
  â””â”€ Artifact: security_review.md (type: other) â† STOP if CRITICAL/HIGH issues

TEST_STRATEGY_PENDING      # Command: /qa-audit
  â””â”€ Role: @qa
  â””â”€ Artifact: test_strategy.md (type: other)

DEV_PLANNING_PENDING       # Command: /project-planning
  â””â”€ Role: @backend or @frontend
  â””â”€ Artifact: implementation_steps.md (type: task) â† USER APPROVAL REQUIRED

PM_VERIFICATION_PENDING    # Command: /pm-analysis (verify mode)
  â””â”€ Role: @pm (verification pass)
  â””â”€ Artifact: pm_view.md (type: other)

EXECUTION_PENDING
  â””â”€ Role: @backend or @frontend
  â””â”€ Code + tests written step by step

COMPLETED
  â””â”€ Artifact: full_implementation.md (type: walkthrough)
```

---

## Slash Command Workflows

Talos is powered by custom slash commands in Antigravity. These commands chain together roles and skills to perform complex, multi-step tasks.

| Command | Role | Description |
|---|---|---|
| `/pm-analysis` | `@pm` | Extracts requirements, plans MVP, and writes user stories. |
| `/architect-design` | `@architect` | Defines architecture and API contracts. |
| `/security-audit` | `@security` | Audits for vulnerabilities and observability. |
| `/qa-audit` | `@qa` | Audits for bugs, edge cases, and test coverage. |
| `/project-planning` | `@project` | Estimates tasks and generates documentation. |
| `/ux-design-review` | `@designer` | Reviews UI consistency and UX flows. |
| `/backend-review` | `@backend` | Reviews server-side code and API standards. |
| `/frontend-review` | `@frontend` | Reviews UI implementation and state management. |
| `/db-optimization` | `@db` | Reviews schema design and optimizes queries. |
| `/devops-check` | `@devops` | Verifies CI/CD, Docker, and infrastructure. |
| `/maintenance-check` | `@maintenance` | Refactors debt and manages dependencies. |
| `/full-review` | `Talos` | Runs a comprehensive, multi-role project audit. |

---

## Artifact Reference

All workflow documents are **Antigravity Artifacts** â€” not loose files. They are written with `IsArtifact: true` and appear in the Antigravity UI.

| Artifact | Antigravity Type | Needs User Approval |
|---|---|---|
| `feature.md` | `other` | âœ… Yes |
| `solution.md` | `implementation_plan` | âœ… Yes |
| `backend_contract.md` | `other` | âŒ No |
| `implementation_steps.md` | `task` | âœ… Yes |
| `pm_view.md` | `other` | âŒ No |
| `full_implementation.md` | `walkthrough` | âŒ No |
| `test_strategy.md` | `other` | âŒ No |
| `security_review.md` | `other` | âš ï¸ Only if CRITICAL/HIGH |
| `schema_design.md` | `implementation_plan` | âœ… Yes |
| `deployment_runbook.md` | `other` | âŒ No |
| `postmortem_[date].md` | `other` | âŒ No |

---

## How to Start a Task

### Step 1 â€” Describe your task

Tell Antigravity what you want to build or fix in plain language. No special syntax needed.

> Example: *"I want to add a payment history page to the admin dashboard."*

### Step 2 â€” Product Manager Role activates

Antigravity activates the `product-manager` role. It runs three skills in sequence:

- `requirement-analysis` â†’ extracts functional and non-functional requirements
- `mvp-planning` â†’ scopes the MVP (P0 only) and defers non-essentials
- `user-story-definition` â†’ writes formal user stories with acceptance criteria

A `feature.md` Antigravity Artifact is produced. **You must approve it** before anything else happens.

### Step 3 â€” Approve or send back

Review the `feature.md` artifact in Antigravity. Either:

- âœ… Approve â†’ moves to `ARCHITECT_DESIGN_PENDING`
- ðŸ’¬ Comment â†’ the Product Manager Role revises and resubmits

### Step 4 â€” System Architect Role activates

Produces `solution.md` (architecture) and `backend_contract.md` (API contract) as Antigravity Artifacts. **You must approve `solution.md`** before implementation planning begins.

### Step 5 â€” Security + QA runs automatically

`security-observability-lead` produces `security_review.md`. If no CRITICAL/HIGH issues, it clears automatically.

`qa-testing-engineer` produces `test_strategy.md` mapping every acceptance criterion to test cases.

### Step 6 â€” Developer Role plans implementation

`backend-developer` or `frontend-developer` produces `implementation_steps.md` as a `task` artifact â€” a checklist of every file to create, in order. **You must approve it** before coding starts.

### Step 7 â€” Execution

The developer role follows `implementation_steps.md` step by step, checking off each item. Tests are written alongside code.

### Step 8 â€” Completion

`full_implementation.md` walkthrough artifact is produced summarizing all changes, test results, and coverage.

---

## How to Start a Bug Fix

Tell Antigravity about the bug.

> Example: *"The payment status is not updating correctly after a successful Stripe webhook."*

The `maintenance-support-engineer` role activates:

1. `incident-response-debugging` skill â†’ triages, isolates root cause
2. Writes a failing regression test first
3. Applies the minimal fix
4. Runs full test suite
5. Produces a post-mortem Antigravity Artifact (for P0/P1 incidents)

---

## How to Start a Refactor

> Example: *"The BookingsService is 800 lines and very hard to maintain."*

The `maintenance-support-engineer` role activates `legacy-code-refactoring`:

1. Writes a `refactor_[module].md` plan as an `implementation_plan` artifact
2. **You approve the plan** before any code changes
3. Refactoring proceeds one small step per commit with test coverage verified at each step

---

## How to Set Up Infrastructure / Deploy

> Example: *"Containerize the API and set up a GitHub Actions pipeline to deploy to AWS ECS."*

The `devops-cloud-engineer` role activates:

1. `docker-containerization` â†’ writes Dockerfile + docker-compose
2. `ci-cd-pipelines` â†’ writes GitHub Actions workflow
3. `aws-infrastructure` â†’ writes Terraform for ECS, RDS, ALB
4. `deployment_runbook.md` artifact produced with rollback procedures

---

## Adding a New Role

1. Create `.talos/roles/<role-name>/ROLE.md` â€” define purpose, mapped skills, and constraints.
2. Create `.talos/rules/role-<role-name>.md` â€” define enforceable rules for this role.
3. Create `.talos/workflows/role-<role-name>.md` â€” define the phased workflow with Artifact creation specs.
4. Add the role to this README's role table.

## Adding a New Skill

1. Create `.talos/skills/<skill-name>/SKILL.md` â€” define goal, implementation rules, code examples, review checklist.
2. Add the skill to the appropriate Role's `ROLE.md` `mapped_skills` list.
3. Reference the skill in the Role's workflow at the appropriate phase.

---

## Updating Task State

The `.talos/state.yaml` file tracks the current stage and artifact status. Update it manually or ask Antigravity to update it as stages complete.

```markdown
<!-- TALOS_PROTOCOL_ACTIVE: ALWAYS_FOLLOW THE CURRENT STAGE IN THIS FILE -->
# AI Workflow State

Task ID: TASK-002
Description: Add payment history page to admin dashboard

Current Stage: PM_ANALYSIS_PENDING
Active Agent: product-manager
```

Advance the stage by updating `Current Stage` after each artifact is approved.

---

## IDE-Native Multi-Agent Orchestration

Talos can coordinate bounded role assignments while continuing to use the model and authentication already provided by the active IDE. Talos does not require a separate model API key or run a model gateway.

```bash
talos plan --target gemini --role backend-developer --read src --write src
talos status
talos resume
talos team --stack nextjs,nestjs,postgresql --components frontend,backend,database --target gemini --explain
talos workflow status
```

Configuration lives in `.talos/protocol.yaml`:

```yaml
orchestration:
  mode: auto             # off | sequential | auto
  maxConcurrency: 3
  modelPolicy: inherit
  budgets:
    taskTokens: 60000
    assignmentTokens: 12000
    warningPercent: 75
    stopPercent: 95
    handoffTokens: 800
  context:
    maxFiles: 20
    maxExcerptLines: 240
```

Gemini CLI currently has a verified native custom-agent mapping. Other IDE targets use conservative sequential execution until their native delegation interface is verified. Unknown or stale capability data always falls back safely.

Token values are guardrail estimates unless the IDE exposes exact telemetry. Talos reduces usage by loading only the active role, relevant rules and skills, scoped files, approved artifacts, and compact upstream handoffs. Runtime state is stored in `.talos/runtime/` without prompts, source excerpts, or credentials.

Concurrent work is allowed only when dependencies are satisfied and normalized write scopes do not overlap. Talos excludes `.git/`, known secret locations, paths outside the workspace, and recursively delegated agents.

### Universal engineering team

The engineering lead builds a deterministic team from `.talos/registry.json`, stack profiles, approved requirements, and safe repository signals. Roles are staffed only when they have a deliverable. Framework skills are exclusive within their selector group, so a Next.js assignment does not also load Angular, Vue, or Svelte. Optional skills such as Three.js, accessibility, queues, WebSockets, AI evaluation, or Kubernetes load only when requested.

Use `feature-delivery` for an existing repository and `product-delivery` for a new product. Both operate autonomously between feature, architecture, implementation-plan, sensitive-operation, security, and release gates.

---

## Git Management

`.talos/` contains reusable team definitions and local workflow state. Decide through your normal repository policy which parts should be committed. Talos never edits `.git/` automatically.

---

## Stack Selection Reference

The `frontend-developer` and `backend-developer` roles select a framework skill based on your stack. Define your stack in `.talos/state.yaml`:

```markdown
Stack:
  frontend: nextjs     # react | nextjs | angular | vue | svelte
  backend: nestjs      # nestjs | fastapi | django | express-fastify | spring-boot | go-service
  database: postgresql # postgresql | mongodb | redis
  cloud: aws           # aws | gcp | azure
```

---

## License

ISC
