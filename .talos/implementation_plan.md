# Implementation Plan

## Objective

Add production-oriented monitoring and control for Talos agent orchestration without restoring the removed `state.yaml` workflow or generating extra delivery artifacts.

The complete local control plane must run through one command, AI/provider/model routing must be editable in the GUI using host-owned OAuth, the interface must use a neutral black theme, and installed workspace files must remain outside project Git history.

## Design

- Initialize OpenTelemetry before CLI and MCP operations, emit spans and metrics for commands, planning, teams, agent status transitions, dashboard actions, and MCP calls, and optionally export with OTLP/HTTP.
- Maintain a bounded, redacted local telemetry mirror under `.talos/runtime/telemetry/` so the GUI remains useful without an external collector.
- Replace the legacy MCP transport with the official SDK using stdio or Streamable HTTP, plus structured, annotated Talos tools.
- Store governed external MCP registrations in `.talos/mcp/servers.json`; accept no credentials, add servers disabled, and require confirmation for mutations.
- Serve a localhost-only dashboard that polls runtime state, metrics, recent traces, artifacts, and MCP registrations, with CSRF and browser hardening headers.
- Supervise the dashboard and MCP HTTP endpoint in one process behind `npm start` / `talos start`.
- Route agents from a GUI-managed default provider, per-provider inherited/custom model selection, and optional per-role provider overrides.
- Add installed Talos paths to the repository-local `.git/info/exclude` rather than modifying a shared `.gitignore` or untracking user files.

## Security and privacy

- Never record prompts, responses, source/code content, tool arguments/results, authorization headers, cookies, or credentials.
- Restrict dashboard and MCP HTTP listeners to loopback interfaces and validate browser origin/CSRF boundaries.
- Use bounded request bodies, atomic mode-0600 runtime/config writes, validated assignment transitions, no shell-based MCP command tool, and disabled-by-default external registrations.

## Verification

- Compile with strict TypeScript.
- Test telemetry redaction/retention, MCP registry governance, MCP protocol negotiation/tool discovery, agent state transitions, and dashboard CSRF behavior.
- Run the complete existing test suite to protect orchestration, role/skill selection, context, and artifact constraints.
