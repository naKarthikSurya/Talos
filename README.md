<!-- TALOS_DIRECT_DELIVERY: KEEP CONTEXT TASK-SCOPED -->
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

### Plan direct work

Talos detects the stack from repository manifests, source layout, and migrations. Start work with a bounded objective instead of maintaining a workspace state file:

```bash
talos plan --objective "Add payment history to the admin dashboard" --task payment-history
```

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
Workflow â†’ updates â†’ Three allowed delivery artifacts
```

A task runs directly from its objective. Roles update one shared implementation plan, one task list, and one final walkthrough.

---

## Project Structure

```
.talos/
  roles/        # 11 Role definitions â€” each Role owns a domain
  skills/       # 41 Skills â€” technical deep-dives used by Roles
  rules/        # 11 Role-specific rule files â€” enforced constraints
  workflows/    # 12 Role-specific workflow files â€” phased procedures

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

## Direct Delivery Workflow

Talos works directly from the current objective and creates at most three durable delivery artifacts:

1. `.talos/implementation_plan.md` consolidates requirements, architecture, contracts, security controls, and test strategy.
2. `.talos/task_list.md` contains the bounded implementation checklist and is the only progress tracker.
3. `.talos/final_walkthrough.md` records completed changes, tests, evidence, risks, and follow-up work.

There is no `state.yaml` stage machine and no separate feature, solution, contract, QA, security, status, or release artifact. Material decisions still require user approval when needed.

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

| Artifact | Purpose | Updated by |
|---|---|---|
| `.talos/implementation_plan.md` | Requirements, design, contracts, security, test strategy | Planning and assurance roles |
| `.talos/task_list.md` | Small execution checklist and progress | Engineering lead and implementers |
| `.talos/final_walkthrough.md` | Results, changed files, tests, risks, evidence | Implementers and reviewers |

This allowlist is exhaustive. Other durable workflow artifacts are invalid.

---

## How to Start a Task

### Step 1 â€” Describe your task

Tell Antigravity what you want to build or fix in plain language. No special syntax needed.

> Example: *"I want to add a payment history page to the admin dashboard."*

### Step 2 â€” Select the team and plan

Talos selects only the roles and skills required for the objective. Product, architecture, security, QA, and implementation decisions are consolidated into `.talos/implementation_plan.md`.

### Step 3 â€” Build the task list

Talos writes the small, ordered execution checklist to `.talos/task_list.md`. Material unresolved choices are presented to the user before implementation.

### Step 4 â€” Execute and verify

Implementers follow and update the task list, write tests alongside code, and use compact handoffs between specialists. No additional progress or review documents are generated.

### Step 5 â€” Complete

Talos writes `.talos/final_walkthrough.md` with changed files, validation results, remaining risks, and next actions.

---

## How to Start a Bug Fix

Tell Antigravity about the bug.

> Example: *"The payment status is not updating correctly after a successful Stripe webhook."*

The `maintenance-support-engineer` role activates:

1. `incident-response-debugging` skill â†’ triages, isolates root cause
2. Writes a failing regression test first
3. Applies the minimal fix
4. Runs full test suite
5. Records the outcome and any post-mortem summary in `.talos/final_walkthrough.md`

---

## How to Start a Refactor

> Example: *"The BookingsService is 800 lines and very hard to maintain."*

The `maintenance-support-engineer` role activates `legacy-code-refactoring`:

1. Adds the refactoring approach and rollback plan to `.talos/implementation_plan.md`
2. **You approve the plan** before any code changes
3. Refactoring proceeds one small step per commit with test coverage verified at each step

---

## How to Set Up Infrastructure / Deploy

> Example: *"Containerize the API and set up a GitHub Actions pipeline to deploy to AWS ECS."*

The `devops-cloud-engineer` role activates:

1. `docker-containerization` â†’ writes Dockerfile + docker-compose
2. `ci-cd-pipelines` â†’ writes GitHub Actions workflow
3. `aws-infrastructure` â†’ writes Terraform for ECS, RDS, ALB
4. Rollout and rollback procedures are recorded in `.talos/implementation_plan.md`, with results in `.talos/final_walkthrough.md`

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

## IDE-Native Multi-Agent Orchestration

Talos can coordinate bounded role assignments while continuing to use the model and authentication already provided by the active IDE. Talos does not require a separate model API key or run a model gateway.

```bash
talos plan --objective "Add the endpoint" --task payment-history --target gemini --role backend-developer --read src --write src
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

Token values are guardrail estimates unless the IDE exposes exact telemetry. Talos reduces usage by loading only the selected role, relevant rules and skills, scoped files, and compact upstream handoffs. Runtime state is stored in `.talos/runtime/` without prompts, source excerpts, credentials, or planning artifacts.

Concurrent work is allowed only when dependencies are satisfied and normalized write scopes do not overlap. Talos excludes `.git/`, known secret locations, paths outside the workspace, and recursively delegated agents.

### Universal engineering team

The engineering lead builds a deterministic team from `.talos/registry.json`, the direct objective, and safe repository signals. Roles are staffed only when they have a deliverable. Framework skills are exclusive within their selector group, so a Next.js assignment does not also load Angular, Vue, or Svelte. Optional skills such as Three.js, accessibility, queues, WebSockets, AI evaluation, or Kubernetes load only when requested.

Use `feature-delivery` for an existing repository and `product-delivery` for a new product. Both select only the roles needed for the direct objective; sensitive operations still stop for approval.

## Agent monitoring and MCP control

Start the complete local Talos control plane from the workspace with one command:

```bash
npm start
# or, from a consuming project:
npx talos start
```

This starts the Control Center at `http://127.0.0.1:3417` and MCP at `http://127.0.0.1:3018/mcp` under one lifecycle. The black/graphite dashboard shows agents, metrics, traces, MCP servers, and AI/model routing. Codex, Claude Code, Gemini, and Antigravity settings use host-owned OAuth only; the GUI stores provider enablement, inherited/custom model labels, and per-role routing, but never tokens or API keys.

Talos exposes an MCP server over stdio by default, or the current Streamable HTTP transport when requested:

```bash
node dist/mcp/server.js
node dist/mcp/server.js --transport http --port 3018
```

The HTTP endpoint is `http://127.0.0.1:3018/mcp`. Agent integrations can call `talos_report_agent_status` as assignments move through their validated lifecycle, which updates the dashboard without generating another planning artifact. Registry changes require explicit confirmation; arbitrary shell execution is not exposed as an MCP tool.

During `talos init`, generated Talos workspace paths are placed in the repository-local `.git/info/exclude`. Existing exclude rules are preserved, tracked user files are not untracked, and Talos runtime/configuration files do not appear in consumer-project Git history.

OpenTelemetry is enabled by default for privacy-safe Talos traces and metrics. Local summaries are retained under `.talos/runtime/telemetry/`, with bounded attributes and 5 MiB trace rotation. Prompts, responses, source code, tool arguments/results, cookies, authorization values, and secret-like strings are excluded or redacted.

To export OTLP/HTTP traces and metrics to your collector:

```bash
OTEL_SERVICE_NAME=talos \
OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:4318 \
talos dashboard
```

Talos appends `/v1/traces` and `/v1/metrics` to the base endpoint and also honors `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` and `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`. A safe localhost collector example is provided at `observability/otel-collector.yaml`. Set `TALOS_OTEL_ENABLED=false` or `OTEL_SDK_DISABLED=true` to disable telemetry.

---

## Git Management

`.talos/` contains reusable team definitions and local workflow state. Decide through your normal repository policy which parts should be committed. Talos never edits `.git/` automatically.

---

## Stack Selection Reference

The frontend, backend, and database profiles inspect repository manifests, source layout, configuration, and migrations to select the matching framework skill. When the repository is ambiguous, Talos asks for the smallest necessary clarification instead of creating configuration artifacts.

---

## License

ISC
