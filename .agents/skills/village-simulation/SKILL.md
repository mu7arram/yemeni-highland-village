---
name: village-simulation
description: Implements or reviews villagers, tasks, resources, buildings, simulation ticks, and saveable game state. Don't use for standalone art direction or website layout.
---

# Village simulation workflow

1. Read docs/GAME_DESIGN.md and relevant architecture decisions.
2. Keep villager identity, task, location, inventory, and state in typed simulation data, not Phaser objects.
3. Define explicit transitions, preconditions, outcomes, and failure behavior for tasks.
4. Keep resource changes deterministic and inspectable.
5. Consider save-schema compatibility before changing persisted data.
6. Document player-facing changes only after they exist and are verified.
