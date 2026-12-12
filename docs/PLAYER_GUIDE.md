# Player guide

A complete playable game is not implemented yet. This document describes only verified, implemented preview behavior.

## Current preview

The page displays an interactive `16×16` isometric highland village map preview built with code-drawn geometric placeholders (upper, middle, and lower visual terraces, stone retaining walls, a footpath, a village clearing, stone houses, a granary, a well, trees, limestone boulders, and three independently selectable placeholder villagers with non-overlapping idle routes and a shared water-gathering loop at two well-adjacent work positions).

## Controls and camera (interactive map preview)

- **Pointer / mouse:**
  - Click any villager on the map (or click its roster card below the map) to select `Villager 1`, `Villager 2`, or `Villager 3`; click any empty tile on the map to deselect the villager and inspect that tile (verified on desktop and at `320px` width for roster selection).
  - Move the pointer across tiles to preview coordinates and terrain in the hover readout (verified on desktop).
  - Drag across the map to pan within bounds and scroll the mouse wheel over the map to zoom (`45%`–`160%`) are implemented in the map scene; in-canvas pointer drag pan and wheel zoom await direct verification outside the MCP browser environment.
- **Keyboard (when the map region is focused):**
  - `1`, `2`, `3`: Directly select `Villager 1`, `Villager 2`, or `Villager 3` (verified on desktop).
  - `V`: Cycle selection through `Villager 1`, `Villager 2`, and `Villager 3`.
  - `G`: Assign the `Gather water` task to the currently selected villager when idle and a well work spot is open (verified on desktop).
  - `Escape`: Deselect the currently selected villager.
  - `ArrowUp` / `ArrowDown` / `ArrowLeft` / `ArrowRight`: Move tile selection north, south, west, or east (verified on desktop).
  - `W` / `A` / `S` / `D` or `Shift` + `Arrow` keys: Pan the camera within map bounds.
  - `+` (`=`) / `-`: Zoom in or out (`45%`–`160%`).
  - `0` or `Home`: Reset the camera framing and zoom.
  - `Enter` or `Space`: Center the camera on the currently selected villager or tile.
- **On-screen buttons and status panel:**
  - The village header displays the shared `Water` count (`0` initially, increasing by `1` each time any villager finishes gathering water at the well).
  - The villager panel shows the `Well spots` availability badge (`2 / 2 open` down to `0 / 2 open`), three individual villager roster cards with live activity labels, per-gatherer progress bars while drawing water at separate well spots (`(6, 7)` and `(7, 6)`), `Gather water`, `Deselect villager`, and live status updates (including clean rejection when both well work spots are occupied; verified on desktop and at `320px` mobile layout width).
  - Use the pan (`Pan left`, `Pan up`, `Pan down`, `Pan right`), zoom (`Zoom −`, zoom percentage, `Zoom +`, `Reset view`), and tile-selection (`North`, `West`, `South`, `East`, `Center tile`) buttons below the map (verified on desktop and at `320px` layout width).
  - The live status panel announces selected-tile changes (coordinates, `Walkable` / `Blocked` status, terrain and terrace band, and any placeholder structure footprint).
- **Touch and text-scaling notes:** Touch-specific tap-to-select on the canvas, continuous touch pan, and two-finger pinch zoom are implemented in the map scene but were not directly verified in this browser environment. The `200%` text-scaling check also remains unverified in this environment.

## Unavailable sections (not implemented yet)

- **General pathfinding:** Not implemented yet (villagers follow authored idle loops and authored walkable well connectors).
- **Additional task types, resources, and construction:** Not implemented yet (only the one-shot `Gather water` task is implemented).
- **Local save and load:** Not implemented yet.
- **Production art, audio, and settings:** Not implemented yet.
