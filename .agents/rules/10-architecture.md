---
trigger: model_decision
description: Apply when changing application structure, game state, React integration, persistence, or module boundaries.
---

# Architecture boundaries

- Keep simulation state and rules independent of React components and Phaser display objects.
- React owns surrounding management UI; Phaser owns rendering and in-world input.
- Keep game state typed, serializable, and suitable for versioned local saves.
- Introduce abstractions only for a concrete need; avoid speculative backends and dependencies.
- Document material changes in docs/ARCHITECTURE.md and docs/DECISIONS.md.
