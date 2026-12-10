---
name: phaser-isometric-world
description: Implements or reviews Phaser maps, isometric coordinates, camera controls, placement footprints, object anchors, depth sorting, and navigation. Don't use for React-only interface work.
---

# Phaser isometric world workflow

1. Read approved coordinate and map decisions in docs/DECISIONS.md and docs/ARCHITECTURE.md.
2. Reuse shared grid/world/screen conversion utilities; do not introduce another convention.
3. Separate simulation coordinates and footprints from Phaser display objects.
4. Define tile size, object anchor, depth-sort point, and collision footprint before drawing entities.
5. Check boundaries, overlap, all four grid directions, and camera behavior at target scale.
6. Update architecture documentation when conventions change.
