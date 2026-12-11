# Player guide

A complete playable game is not implemented yet. This document describes only verified, implemented preview behavior.

## Current preview

The page displays an interactive `16×16` isometric highland village map preview built with code-drawn geometric placeholders (upper, middle, and lower visual terraces, stone retaining walls, a footpath, a village clearing, stone houses, a granary, a well, trees, limestone boulders, and one selectable placeholder villager with a one-shot water-gathering loop at the village well).

## Controls and camera (interactive map preview)

- **Pointer / mouse:**
  - Click the villager or its current tile to select `Villager 1`; click any other tile on the map to select and inspect that tile (verified on desktop).
  - Move the pointer across tiles to preview coordinates and terrain in the hover readout (verified on desktop).
  - Drag across the map to pan within bounds and scroll the mouse wheel over the map to zoom (`45%`–`160%`) are implemented in the map scene; in-canvas pointer drag pan and wheel zoom await direct verification outside the MCP browser environment.
- **Keyboard (when the map region is focused):**
  - `V`: Select `Villager 1`.
  - `G`: Assign the `Gather water` task when `Villager 1` is selected and idle on the route.
  - `Escape`: Deselect `Villager 1` when selected.
  - `ArrowUp` / `ArrowDown` / `ArrowLeft` / `ArrowRight`: Move tile selection north, south, west, or east.
  - `W` / `A` / `S` / `D` or `Shift` + `Arrow` keys: Pan the camera within map bounds.
  - `+` (`=`) / `-`: Zoom in or out (`45%`–`160%`).
  - `0` or `Home`: Reset the camera framing and zoom.
  - `Enter` or `Space`: Center the camera on the currently selected villager or tile.
- **On-screen buttons and status panel:**
  - The village header displays the current `Water` count (`0` initially, increasing by `1` each time `Villager 1` finishes gathering water at the well).
  - The villager task panel shows `Villager 1` selection status, current activity, gathering progress bar, `Select villager` / `Deselect villager`, `Gather water`, and live status updates (verified on desktop and at `320px` mobile layout width).
  - Use the pan (`Pan left`, `Pan up`, `Pan down`, `Pan right`), zoom (`Zoom −`, zoom percentage, `Zoom +`, `Reset view`), and tile-selection (`North`, `West`, `South`, `East`, `Center tile`) buttons below the map (verified on desktop and at `320px` layout width).
  - The live status panel announces selected-tile changes (coordinates, `Walkable` / `Blocked` status, terrain and terrace band, and any placeholder structure footprint).
- **Touch and text-scaling notes:** Touch-specific tap-to-select on the canvas, continuous touch pan, and two-finger pinch zoom are implemented in the map scene but were not directly verified in this browser environment. The `200%` text-scaling check also remains unverified in this environment.

## Unavailable sections (not implemented yet)

- **Multiple villagers and general pathfinding:** Not implemented yet (one villager uses a validated route to the village well).
- **Additional task types, resources, and construction:** Not implemented yet (only the one-shot `Gather water` task is implemented).
- **Local save and load:** Not implemented yet.
- **Production art, audio, and settings:** Not implemented yet.
