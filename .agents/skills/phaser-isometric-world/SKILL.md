---
name: phaser-isometric-world
description: Implements or reviews Phaser maps, isometric coordinates, camera controls, placement footprints, object anchors, depth sorting, and navigation. Don't use for React-only interface work.
---

# Phaser isometric world workflow

1. Read coordinate, map, and boundary decisions in `docs/DECISIONS.md` and `docs/ARCHITECTURE.md`; flag unresolved grid/projection decisions before inventing conventions.
2. Confirm the shared grid/world/screen converter and explicit tile size, anchor, depth-sort point, and footprint metadata before adding or editing scene entities.
3. Implement placement and navigation checks in pure simulation modules, keeping Phaser scenes as display and input adapters.
4. Verify map edges, multi-tile overlap, all four grid directions, depth ordering, and camera pan/zoom bounds at gameplay scale.
5. Update `docs/ARCHITECTURE.md` (and `docs/DECISIONS.md` if needed) when world conventions change.
