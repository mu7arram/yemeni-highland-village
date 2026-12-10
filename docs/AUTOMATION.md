# Automation plan

## Current status

- GitHub Actions CI (`.github/workflows/ci.yml`) installs locked dependencies (`npm ci`) and runs real `package.json` scripts (`typecheck`, `lint`, `build`) with `permissions: contents: read`.
- Antigravity workspace hooks (`.agents/hooks.json`) are not enabled.
- No image generation, auto-push, auto-merge, or production deployment automation is configured.

## Antigravity surface compatibility

- **Hooks (`.agents/hooks.json`):** Supported across Antigravity App, Antigravity IDE, and Antigravity CLI using `"type": "command"` shell handlers on supported lifecycle events (`SessionStart`, `PreToolUse`, `PostToolUse`, `PreInvocation`, `PostInvocation`, `Stop`), receiving camelCase JSON on `stdin` and returning JSON on `stdout`.
- **Execution semantics:** Hooks run synchronously (blocking the agent loop, so keep commands fast with short timeouts) and workspace hooks **fail open** on non-zero exit. A `PreToolUse` guardrail must exit `0` and output `{"decision": "deny", "reason": "..."}` on `stdout` to block a tool call.
- **Workflows vs. skills:** Legacy Markdown workflow files (`.agents/workflows/*.md`) are deprecated in Antigravity. Put repeatable single-agent procedures in `.agents/skills/<name>/SKILL.md` (supported across Antigravity App, IDE, and CLI, and slash-invocable as `/<name>`). Dynamic Workflows (`run_workflow` / `/run-workflow` Python orchestration) are available in the Antigravity App and Antigravity CLI for multi-agent fan-out or review orchestration when justified.

## Rollout order

1. Keep deterministic `package.json` scripts as the source of repeatable checks.
2. Rely on GitHub Actions for `typecheck`, `lint`, and `build` (and tests once configured).
3. Consider one fast, read-only `SessionStart` hook in `.agents/hooks.json` only after verifying event behavior in the active Antigravity surface.
4. Add a narrowly scoped `PostToolUse` hook (e.g., matching `edit_file|write_file`) only after a real changed-file check is ready; ESLint is installed (`npm run lint`), while a standalone formatter and a changed-file hook check are not configured yet.
5. Use a read-only `run_workflow` review script only when multi-angle review saves repeated effort.

## Safety guardrails

Inspect all generated hook or workflow scripts before running. Hooks and automated workflows must never install packages, call paid image APIs, print secrets, delete project data, push, merge, or deploy.
