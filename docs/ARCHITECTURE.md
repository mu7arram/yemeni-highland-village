# Architecture

## Planned boundaries

- React provides the surrounding management interface.
- Phaser 4 renders the game world and handles in-world input.
- TypeScript is used across the browser application.
- Vite serves development and produces the web build.
- Future simulation state should remain independent of React and Phaser display objects.
- IndexedDB is the planned browser save store after a real save model exists.

## Current foundation

The current app shell mounts React from `src/main.tsx` and separates pure world conventions from rendering and UI:

- `src/world/iso.ts` owns the shared 2:1 isometric projection (`128×64` logical ground tile), grid/world/screen conversions, cardinal direction steps, ground-contact footprint anchors, anchor-based depth keys, and padded camera-bound clamping with zero Phaser or React dependencies.
- `src/world/sampleMap.ts` defines the initial `16×16` flat-grid sample highland village map (terrace bands, blocking retaining walls, footpath, clearing, and geometric placeholder prop footprints) plus cell inspection helpers.
- `src/sim/villagerMovement.ts` owns the pure, deterministic fixed-tick (`20 ms` / `50 Hz`) movement state, bounded elapsed-time accumulator, and walkable-route / open-path validation with zero Phaser or React dependencies.
- `src/sim/stoneGathering.ts` owns the pure stone-source constants and validation helpers (`STONE_PROP_ID = 'boulder-upper'`, single-capacity `DEFAULT_STONE_WORK_CELL = { col: 14, row: 2 }`, `DEFAULT_STONE_GATHER_TICKS = 120`, `findStoneProp`, `isStoneAdjacentWorkCell`) with zero Phaser or React dependencies.
- `src/sim/construction.ts` owns the pure construction cost/duration constants (`CONSTRUCTION_STONE_COST = 3`, `DEFAULT_CONSTRUCTION_TICKS = 150`), footprint-aware path validation (`validateWalkablePathWithoutBuildings`), deterministic spine-and-corridor routing (`buildSpineToCellCorridorRoute`, `resolveConstructionWorkPosition`, `buildVillagerConnectorToWorkCell`) without general pathfinding, and construction status types (`BuildingConstructionStatus`, `ConstructionWorkPosition`) with zero Phaser or React dependencies.
- `src/sim/waterGathering.ts` owns the pure, deterministic multi-villager gathering, construction, and village state (`createVillageSimulation` with three villagers on pairwise non-overlapping authored loops, authored walkable connectors to two well-adjacent work positions `(6, 7)` and `(7, 6)` and to the single-capacity boulder work position `(14, 2)`, independent per-villager route/task/return state sharing village `water` and `stone` stocks, atomic 3-stone site placement via `placeVillageBuildingAt` / `confirmVillageBuildingPlacement`, single-builder assignment via `assignConstructBuildingTask`, builder switching preserving site progress without refunds via `buildVirtualEntryForSwitchedBuilder`, fixed-tick progress for gathering and site construction, and `completedBuildings` tracking) with zero Phaser or React dependencies.
- `src/sim/buildingPlacement.ts` owns the pure placeholder building placement state, single neutral `2×2` structure spec (`PLACEHOLDER_BUILDING_SPEC` with `stoneCost: 3` and `workTicksRequired: 150`), mode/candidate transitions (`enterPlacementMode`, `exitPlacementMode`, `setPlacementCandidate`), per-cell, work-access, and stone-cost validation (`evaluateBuildingPlacement` rejecting out-of-bounds, blocked terrain/walls, existing map props, placed structures, the village path, the village well, well work positions, the stone work position, active construction work positions, villager routes/connectors, unreachable work spots, and insufficient stone), and deterministic unfinished-site creation (`placeBuildingAt`, `confirmCandidatePlacement`) with zero Phaser or React dependencies.
- `src/game/createGame.ts`, `src/game/isometricMapScene.ts`, `src/game/pointerInput.ts`, and `src/game/mapBridge.ts` render the sample map, three distinct ground-contact geometric placeholder villagers, stone-source, water/stone/construction cues, unfinished `2×2` construction plinths with progress bars, and completed neutral `2×2` technical placeholder structures in Phaser 4 (`Phaser.Scale.RESIZE` paired with a `ResizeObserver` so container resizing does not stretch the world), handle bounded pointer/touch pan, zoom, tile/villager picking, placement mode preview/confirm/cancel input, and per-villager selection/task/construction feedback, and expose a typed `MapController` + `MapSnapshot` boundary to React.
- `src/ui/taskUi.ts`, `src/ui/placementUi.ts`, and `src/App.tsx` own the page shell, visible shared `Water` and `Stone` counters, well/stone/construction-site capacity badges, keyboard-accessible 3-villager roster and task controls (`Gather water` / `G`, `Gather stone` / `T`, `Build site` / `C`), building placement and construction panel (`Place structure (2×2)`, `Confirm placement`, `Cancel placement`, stone cost/availability badge, non-color valid/invalid/needs-stone status badge, in-progress/built counters, per-site status/builder/progress cards with `Assign builder`, `B`/`Enter`/`Escape`/arrow keyboard controls, and `aria-live="polite"` feedback), per-worker DOM progress bars, map navigation controls, and live DOM status readouts (including unfinished/completed `2×2` structure inspection).

General pathfinding, multiple building types, construction animations, refunds or demolition, multiple stone sources, persistence, and production art do not exist yet.

The initial locked dependency set uses Phaser 4.2.1, React 19.3.1, and Vite 8.4.1 (plus Vitest 5.1.2 for unit tests). These are the Cycle 0/1 starting versions, not a promise to automatically update dependencies.

## Dependency direction

`React UI -> typed application boundary -> simulation model`

`Phaser scene -> renderable view of simulation state`

Keep simulation rules and save data independent from either display layer. Introduce shared services only when a selected feature needs them.

## Data and persistence

The game will be local-first. Save data should use a versioned schema and migrations when implemented. The full world state should not be stored in `localStorage`. No save code is present yet.

## Deployment

Vercel is planned (not connected yet) for static web hosting and pull-request previews:

- **Build settings:** Vite framework preset, Node.js `24` (matching `.nvmrc`), locked install (`npm ci`), build command `npm run build`, static output directory `dist`.
- **PR workflow:** Short-lived feature-branch PRs may generate Vercel Preview URLs for visual and browser QA; production deploys only from `main` after review and passing GitHub Actions checks.
- **Storage and secrets:** The app is a static browser bundle with no server functions yet. Any `VITE_*` variable is public to users, and each preview URL has a separate browser origin from production so local IndexedDB saves do not carry across origins.

Native packaging with Capacitor is a later decision after the web version is stable.
