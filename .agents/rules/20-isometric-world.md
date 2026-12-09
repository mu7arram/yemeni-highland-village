---
trigger: model_decision
description: Apply when implementing maps, isometric coordinates, camera behavior, placement, anchors, depth sorting, or navigation.
---

# Isometric world conventions

- Keep grid, world, and screen coordinates distinct and use one shared conversion implementation.
- Define tile dimensions, object anchors, footprints, and depth-sort points explicitly.
- Keep placement and navigation rules in simulation modules, not Phaser sprites.
- Check boundaries, overlap, all four grid directions, and camera behavior at target scale.
- Update architecture documentation when conventions change.
