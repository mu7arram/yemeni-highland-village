# Player guide

A complete playable game is not implemented yet. This document describes only verified, implemented preview behavior.

## Current preview

The page displays an interactive `16×16` isometric highland village map preview built with code-drawn geometric placeholders (upper, middle, and lower visual terraces, stone retaining walls, a footpath, a village clearing, stone houses, a granary, a well, trees, limestone boulders, three independently selectable placeholder villagers with non-overlapping idle routes, a shared water-gathering loop at two well-adjacent work positions, a single-capacity stone-gathering loop at the upper limestone boulder, and a `2×2` neutral placeholder structure placement loop).

## Controls and camera (interactive map preview)

- **Pointer / mouse:**
  - Click any villager on the map (or click its roster card below the map) to select `Villager 1`, `Villager 2`, or `Villager 3`; click any empty tile on the map to deselect the villager and inspect that tile (verified on desktop and at `320px` width for roster selection).
  - While building placement mode is active, move the pointer across the map to preview the `2×2` candidate footprint and click a valid tile to place the neutral placeholder structure (clicking an invalid site keeps placement mode active and announces the rejection reason).
  - Move the pointer across tiles to preview coordinates and terrain in the hover readout (verified on desktop).
  - Drag across the map to pan within bounds and scroll the mouse wheel over the map to zoom (`45%`–`160%`) are implemented in the map scene; in-canvas pointer drag pan and wheel zoom await direct verification outside the MCP browser environment.
- **Keyboard (when the map region is focused):**
  - `1`, `2`, `3`: Directly select `Villager 1`, `Villager 2`, or `Villager 3` (verified on desktop).
  - `V`: Cycle selection through `Villager 1`, `Villager 2`, and `Villager 3`.
  - `G`: Assign the `Gather water` task to the currently selected villager when idle and a well work spot is open (verified on desktop).
  - `T`: Assign the `Gather stone` task to the currently selected villager when idle and the single upper boulder work spot is open (verified on desktop).
  - `B`: Enter or exit `2×2` placeholder building placement mode.
  - `Escape`: Exit placement mode if active, or deselect the currently selected villager.
  - `ArrowUp` / `ArrowDown` / `ArrowLeft` / `ArrowRight`: Move tile selection north, south, west, or east (or move the `2×2` placement candidate while placement mode is active; verified on desktop).
  - `W` / `A` / `S` / `D` or `Shift` + `Arrow` keys: Pan the camera within map bounds.
  - `+` (`=`) / `-`: Zoom in or out (`45%`–`160%`).
  - `0` or `Home`: Reset the camera framing and zoom.
  - `Enter` or `Space`: Confirm placement when placement mode is active, or center the camera on the currently selected villager or tile.
- **On-screen buttons and status panel:**
  - The village header displays the shared `Water` and `Stone` counts (`0` initially, each increasing by `1` when any villager completes gathering water at the well or stone at the upper limestone boulder `(14, 1)`).
  - The villager panel shows the `Well spots` (`2 / 2 open` down to `0 / 2 open`) and `Stone spot` (`1 / 1 open` or `0 / 1 open`) availability badges, three individual villager roster cards with live activity labels, per-gatherer progress bars while drawing water at the well spots (`(6, 7)` and `(7, 6)`) or gathering stone at `(14, 2)`, `Gather water`, `Gather stone`, `Deselect villager`, and live status updates (including clean rejection without queuing when both well spots or the single stone spot are occupied; verified on desktop and at `320px` mobile layout width).
  - The building placement panel shows the current placement badge (`○ Inactive`, `✓ Valid 2×2 site`, or `✕ Invalid site`), the placed structure count (`Placed: N`), `Place structure (2×2)`, `Confirm placement`, `Cancel placement`, and live status announcements explaining valid placement or why a candidate site was rejected (verified on desktop and at `320px` mobile layout width).
  - Use the pan (`Pan left`, `Pan up`, `Pan down`, `Pan right`), zoom (`Zoom −`, zoom percentage, `Zoom +`, `Reset view`), and tile-selection (`North`, `West`, `South`, `East`, `Center tile`) buttons below the map (verified on desktop and at `320px` layout width).
  - The live status panel announces selected-tile changes (coordinates, `Walkable` / `Blocked` status, terrain and terrace band, and any placeholder structure or placed `2×2` structure footprint).
- **Touch and text-scaling notes:** Touch-specific tap-to-select on the canvas, continuous touch pan, and two-finger pinch zoom are implemented in the map scene but were not directly verified in this browser environment. The `200%` text-scaling check also remains unverified in this environment.

## Unavailable sections (not implemented yet)

- **General pathfinding:** Not implemented yet (villagers follow authored idle loops and authored walkable well/boulder connectors).
- **Building costs, multiple building types, multiple stone sources, and construction tasks:** Not implemented yet (only one neutral `2×2` placeholder structure, the `Gather water` task, and the single-source `Gather stone` task are implemented).
- **Local save and load:** Not implemented yet.
- **Production art, audio, and settings:** Not implemented yet.
