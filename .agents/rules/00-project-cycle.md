---
trigger: model_decision
description: Apply when planning work, choosing scope, reviewing a change, or updating project status.
---

# Project cycle and human approval gates

Follow the Codex/Antigravity role split and 6-step handoff in root `AGENTS.md`.

## Scope and documentation rules

- Do not treat general discussion, repository notes, or external references as authorization to implement or expand scope.
- Do not automatically implement improvement suggestions found during review; log them for user selection.
- Keep `docs/PROJECT_STATUS.md` (current snapshot), `docs/DEVELOPMENT_LOG.md` (dated history), `docs/ROADMAP.md` (approved milestones), and `docs/PLAYER_GUIDE.md` (verified gameplay only) accurate and distinct.

## Human approval gates

Require explicit user approval before:

- Starting implementation of any scoped cycle or task brief.
- Running paid image generation or batch generation, or promoting any candidate asset into production folders.
- Adding accounts, backend services, multiplayer, cloud saves, analytics, approved later-phase mobile packaging (Capacitor, deferred until browser gameplay is stable), or deferred technologies (in-game AI, Rust, separate asset repo).
- Committing, pushing, opening pull requests, merging, or deploying to production.
