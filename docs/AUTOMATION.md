# Automation plan

## Current status

- A basic GitHub Actions workflow is in place for scripts that exist.
- Antigravity hooks are not enabled.
- No image generation, auto-push, auto-merge, or production deployment automation is configured.

## Rollout order

1. Keep deterministic package scripts as the source of repeatable checks.
2. Use GitHub Actions for the current typecheck, lint, and production build commands.
3. Consider one harmless session-start summary after scripts and event behavior are verified in the installed IDE.
4. Add narrowly scoped formatting hooks only after changed-file behavior is known.
5. Use a read-only review workflow only when it saves repeated effort.

All generated workflow scripts should be inspected before running. Hooks must never install packages, call paid image APIs, delete project data, push, merge, or deploy.
