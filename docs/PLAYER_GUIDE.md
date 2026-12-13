# Player guide

A complete playable game is not implemented yet. This document describes only verified, implemented preview behavior.

## Current preview

The page displays an interactive `16×16` isometric highland village map preview built with code-drawn geometric placeholders (upper, middle, and lower visual terraces, stone retaining walls, a footpath, a village clearing, stone houses, a granary, a well, trees, limestone boulders, three independently selectable placeholder villagers with non-overlapping idle routes, a shared water-gathering loop at two well-adjacent work positions, a single-capacity stone-gathering loop at the upper limestone boulder, and a `3`-stone `2×2` construction loop turning placed sites into completed placeholder structures).

## Controls and camera (interactive map preview)

- **Pointer / mouse:**
  - Click any villager on the map (or click its roster card below the map) to select `Villager 1`, `Villager 2`, or `Villager 3`; click any empty tile on the map to deselect the villager and inspect that tile (verified on desktop and at `320px` width for roster selection).
  - While building placement mode is active, move the pointer across the map to preview the `2×2` candidate footprint and click a valid tile when you have at least `3` stone to place an unfinished construction site (clicking an invalid site or clicking without `3` stone keeps placement mode active and announces the rejection reason without deducting stone).
  - Move the pointer across tiles to preview coordinates and terrain in the hover readout (verified on desktop).
  - Drag across the map to pan within bounds and scroll the mouse wheel over the map to zoom (`45%`–`160%`) are implemented in the map scene; in-canvas pointer drag pan and wheel zoom await direct verification outside the MCP browser environment.
- **Keyboard (when the map region is focused):**
  - `1`, `2`, `3`: Directly select `Villager 1`, `Villager 2`, or `Villager 3` (verified on desktop).
  - `V`: Cycle selection through `Villager 1`, `Villager 2`, and `Villager 3`.
  - `G`: Assign the `Gather water` task to the currently selected villager when idle or when switching off a construction site while a well work spot is open (verified on desktop).
  - `T`: Assign the `Gather stone` task to the currently selected villager when idle or when switching off a construction site while the single upper boulder work spot is open (verified on desktop).
  - `C`: Assign `Build site` to send the currently selected villager to an open unfinished construction site (verified on desktop).
  - `B`: Enter or exit `2×2` placeholder building placement mode.
  - `Escape`: Exit placement mode if active, or deselect the currently selected villager.
  - `ArrowUp` / `ArrowDown` / `ArrowLeft` / `ArrowRight`: Move tile selection north, south, west, or east (or move the `2×2` placement candidate while placement mode is active; verified on desktop).
  - `W` / `A` / `S` / `D` or `Shift` + `Arrow` keys: Pan the camera within map bounds.
  - `+` (`=`) / `-`: Zoom in or out (`45%`–`160%`).
  - `0` or `Home`: Reset the camera framing and zoom.
  - `Enter` or `Space`: Confirm placement when placement mode is active (if valid and `3` stone is available; verified on desktop), or center the camera on the currently selected villager or tile.
- **On-screen buttons and status panel:**
  - The village header displays the shared `Water` and `Stone` counts (`0` initially, each increasing by `1` when any villager completes gathering water at the well or stone at the upper limestone boulder `(14, 1)`; placing a `2×2` construction site deducts `3` stone).
  - The villager panel shows the `Well spots` (`2 / 2 open` down to `0 / 2 open`), `Stone spot` (`1 / 1 open` or `0 / 1 open`), and `Build sites` (when unfinished sites exist) availability badges, three individual villager roster cards with live activity labels, per-worker progress bars while gathering water/stone or building a construction site, `Gather water`, `Gather stone`, `Build site`, `Deselect villager`, and live status updates (including clean rejection without queuing when well spots, the stone spot, or a construction site are occupied, and preserved site progress without stone refund when switching a builder to water or stone; verified on desktop and at `320px` mobile layout width).
  - The building placement & construction panel shows the current placement badge (`○ Inactive`, `✓ Valid 2×2 site`, `! Needs 3 stone`, or `✕ Invalid site`), the stone cost and availability badge (`Cost: 3 stone`), `In progress` / `Built` counts, `Place structure (2×2)`, `Confirm placement`, `Cancel placement`, live status announcements, and per-site cards showing coordinates, status (`○ Needs builder`, `● Building`, `✓ Completed`), assigned builder and work spot, progress bar, and `Assign builder` button (verified on desktop and at `320px` mobile layout width).
  - Use the pan (`Pan left`, `Pan up`, `Pan down`, `Pan right`), zoom (`Zoom −`, zoom percentage, `Zoom +`, `Reset view`), and tile-selection (`North`, `West`, `South`, `East`, `Center tile`) buttons below the map (verified on desktop and at `320px` layout width).
  - The `Local village save` panel provides `Save village` and `Load saved village` buttons (plus `Retry storage check` when a storage-read error occurs), a save-availability badge (`✓ Save available`, `○ No local save`, `! Incompatible save`, `! Storage error`, or `! Storage unavailable`), a saved-state summary (timestamp, `Water`, `Stone`, `In progress`, and `Built` counts), and live status messages. `Load saved village` stays disabled unless a validated local save is available; saves are stored locally in IndexedDB for this browser and site origin only, loading replaces the current in-memory village and redraws the map, and malformed, unsupported, or failed storage reads/writes leave the current session usable and report the error (save/refresh/load flow verified on desktop and at `320px` mobile layout width; malformed-save, failed-save, and storage-error paths verified via automated tests).
  - The live status panel announces selected-tile changes (coordinates, `Walkable` / `Blocked` status, terrain and terrace band, and any placeholder structure or placed `2×2` construction site / completed structure footprint).
- **Touch and text-scaling notes:** Touch-specific tap-to-select on the canvas, continuous touch pan, and two-finger pinch zoom are implemented in the map scene but were not directly verified in this browser environment. The `200%` text-scaling check also remains unverified in this environment.

## Unavailable sections (not implemented yet)

- **General pathfinding:** Not implemented yet (villagers follow authored idle loops, authored walkable well/boulder connectors, and deterministic spine-and-corridor site routes).
- **Multiple building types, multiple stone sources, construction animations, and refunds/demolition:** Not implemented yet (only one neutral `2×2` placeholder structure, `Gather water`, single-source `Gather stone`, and `Build site` construction are implemented).
- **Autosave, multiple save slots, and save import/export:** Not implemented yet (only single-slot manual `Save village` and `Load saved village` in browser-local IndexedDB are implemented).
- **Production art, audio, and settings:** Not implemented yet.
