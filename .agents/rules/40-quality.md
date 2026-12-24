---
trigger: model_decision
description: Apply when changing code, configuration, dependencies, or release readiness.
---

# Quality and Definition of Done

## Standards

- Prefer small, typed changes that solve the selected task without unrelated refactoring.
- Use the lockfile (`npm ci`) and real scripts from `package.json`; never invent commands or report unrun checks as passing.
- Add focused tests for behavioral changes when included in the approved task scope.

## Definition of Done

Before declaring a cycle ready for review, verify:

1. The diff stays strictly within the approved task brief, with no secrets, stray build output, or unreviewed `art-workbench/` files.
2. Relevant available checks (`npm run typecheck`, `npm run lint`, `npm run build`, and tests when configured) actually ran and passed, with exact results and any known issues reported.
3. Visible UI or scene changes received focused browser QA (desktop + narrow mobile width, keyboard focus, console/network errors).
4. Affected docs are updated (`docs/PROJECT_STATUS.md`, `docs/DEVELOPMENT_LOG.md`, `docs/ARCHITECTURE.md` / `docs/DECISIONS.md` when changed; `docs/PLAYER_GUIDE.md` only for verified gameplay; `docs/ASSET_MANIFEST.md` and `docs/ASSET_CREDITS.md` for approved assets).
5. Work stops for Claude review and user approval before commit, push, merge, or deploy.
