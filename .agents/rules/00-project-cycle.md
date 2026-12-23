---
trigger: model_decision
description: Apply when planning work, choosing scope, reviewing a change, or updating project status.
---

# Project cycle and human approval gates

Follow the Claude/Antigravity role split and 6-step handoff in root `AGENTS.md`.

## Scope and documentation rules

- Do not treat general discussion, repository notes, or external references as authorization to implement or expand scope.
- Do not automatically implement improvement suggestions found during review; log them for user selection.
- Keep `docs/PROJECT_STATUS.md` (current snapshot), `docs/DEVELOPMENT_LOG.md` (dated history), `docs/ROADMAP.md` (approved milestones), and `docs/PLAYER_GUIDE.md` (verified gameplay only) accurate and distinct.

## GitHub planning and milestones

- At early planning, group related approved work into a GitHub milestone when it forms a meaningful player-facing or project-delivery outcome with a clear completion point. Use milestones for major slices (for example, First Playable), not for every issue, PR, or development cycle.
- Create or update the milestone before creating its issues. Give it a concise outcome-focused title, a description of the intended result and completion conditions, and a due date only when the user has approved a real target date.
- Link an issue to a milestone only when that issue directly contributes to its outcome and is expected to be completed as part of it. Leave independent, exploratory, maintenance, or not-yet-scheduled work unassigned; do not force every issue into a milestone.
- When preparing an issue, check the approved roadmap and open GitHub milestones first. If the issue belongs to an existing milestone, assign it; if it reveals a missing major outcome, propose the milestone and its scope before creating it. Do not create milestones or expand approved scope solely from repository suggestions.
- Keep the GitHub milestone, `docs/ROADMAP.md`, and `docs/PROJECT_STATUS.md` consistent. Close a milestone only after its agreed completion conditions are met and its included work is complete or explicitly removed by the user.

## Human approval gates

Require explicit user approval before:

- Starting implementation of any scoped cycle or task brief.
- Running paid image generation or batch generation, or promoting any candidate asset into production folders.
- Adding accounts, backend services, multiplayer, cloud saves, analytics, approved later-phase mobile packaging (Capacitor, deferred until browser gameplay is stable), or deferred technologies (in-game AI, Rust, separate asset repo).
- Committing, pushing, opening pull requests, merging, or deploying to production.
