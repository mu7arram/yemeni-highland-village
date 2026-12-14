# Development log

## 2026-12-07 — Cycle 0 started

- Connected the local workspace to the private GitHub repository and synchronized `main`.
- Added and pushed ignore rules for the startup guide and macOS metadata.
- Created the Cycle 0 task and added it to the GitHub project board.
- Added the Antigravity instructions, rules, skills, read-only Asset Art Director, project docs, GitHub templates, and a least-privilege CI workflow.
- Added the minimal React/Phaser/Vite foundation shell and lockfile; typecheck, lint, and production build passed.
- Build note: Vite reported a 1.59 MB JavaScript chunk (426 KB gzip), above its 500 KB warning threshold.
- **Status:** Cycle 0 foundation is ready for review; gameplay and production art have not started.

## 2026-12-09 — Cycle 0 audit, polish, and browser verification

- Repository visibility was updated to public.
- Hardened Phaser 4 canvas ARIA attribute attachment (`BOOT` fallback), added a React initialization fallback in `App.tsx`, darkened starter shell accent/footer colors (`#76553d` and `#555e55`) for WCAG AA contrast, added visible `:focus-visible` styling and narrow-width wrapping, added an inline SVG shell favicon to prevent `/favicon.ico` 404s, and scoped ESLint browser vs. Node globals.
- Verified `npm run typecheck`, `npm run lint`, `npm run build` (`1,589.52 kB` JS / `426.16 kB` gzip), and browser QA on `vite preview` (`1280x800` and `320x568`) and `vite dev` (React `StrictMode` single-canvas cleanup), with 0 console errors and 0 failed network requests.
- **Status:** Cycle 0 foundation diff was committed to `cycle-0-foundation` for user and Codex review.

## 2026-12-10 — Foundation maintainer audit and refinements

- Merged Cycle 0 foundation (`PR #2`) to `main` (`5d1957a`) and continued the foundation documentation and configuration review tracked in issue `#3` on branch `foundation-docs-review`.
- Audited AI instructions, conditional rules, skills, custom agent frontmatter, secret/MCP ignores, CI, Vercel/Vite guidance, automation plan, asset provenance/isolation, and tracking documentation.
- Added GitHub issue/board-task and PR writing guidelines to root `AGENTS.md`, deduplicated `GEMINI.md`, rules, and skills, added an explicit Definition of Done (`40-quality.md`) and consolidated human approval gates (`00-project-cycle.md`), and aligned `asset-art-director` description and doc references with its `read_file`-only toolset.
- Hardened `.gitignore` for additional secret/MCP paths, added `art-workbench/README.md`, documented Vercel/Vite static build and PR preview workflow, updated `docs/AUTOMATION.md` for Antigravity hooks/skills/`run_workflow` semantics, added explicit WCAG AA / touch-target thresholds and performance measurement targets, updated `docs/PROJECT_STATUS.md` and `docs/ROADMAP.md`, marked unavailable sections in `docs/PLAYER_GUIDE.md`, and expanded `README.md` documentation links.
- **Status:** Foundation documentation and configuration review (issue `#3`, PR `#4`) merged to `main` (`4952cae`); foundation work is complete and the project is ready for first-playable milestone planning.

## 2026-12-10 — Cycle 1 unit-test foundation (issue #7)

- Added `vitest` (`5.1.2`) as a development-only dependency with `package-lock.json` updated.
- Added the `npm test` script (`vitest run`) and a pure TypeScript smoke test in `src/smoke.test.ts`.
- Added `npm test` to `.github/workflows/ci.yml` and documented `npm test` in `README.md`, `docs/AUTOMATION.md`, and `docs/PROJECT_STATUS.md`.
- **Status:** Merged to `main` (`PR #9`, `a7f0525`).

## 2026-12-10 — Cycle 1 interactive isometric map (issue #8)

- Added the pure 2:1 (`128×64`) isometric coordinate, footprint-anchor, depth-key, and camera-bounds module (`src/world/iso.ts`) plus the `16×16` flat-grid sample highland village map (`src/world/sampleMap.ts`) with Vitest coverage (`src/world/iso.test.ts`, `src/world/sampleMap.test.ts`).
- Replaced `BootScene` with `IsometricMapScene` (`src/game/isometricMapScene.ts`), `src/game/mapBridge.ts`, and `Phaser.Scale.RESIZE` + `ResizeObserver` wiring (`src/game/createGame.ts`) rendering geometric placeholders with bounded pan/zoom and tile hover/selection.
- Added accessible React navigation controls, keyboard handling, and a live DOM tile-inspection panel (separating selected-cell `aria-live="polite"` announcements from visible hover feedback) in `src/App.tsx` and `src/App.css`, and updated `docs/DECISIONS.md` (`D-008`), `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/PLAYER_GUIDE.md`, and `docs/PROJECT_STATUS.md`.
- Verified `npm test` (13 tests passed), `npm run typecheck`, `npm run lint`, `npm run build`, and focused browser QA at desktop (`1280×800`, `900×700`) and narrow mobile (`320×568` at `100%` text scale) with 0 console errors and 0 failed network requests: verified responsive `<canvas>`, desktop pointer click selection and hover readout, DOM control buttons (`45%`–`160%` zoom bounds), keyboard navigation (`Arrow` keys, `W`/`D`, `+`/`-`, `0`) with visible `:focus-visible` outline, and off-canvas drag guard. Touch-specific tap-to-select, continuous touch pan, pinch zoom, in-canvas pointer drag pan / wheel zoom, and `200%` text scaling are implemented or remain unverified due to desktop/CDP browser environment limits.
- **Status:** Committed on `cycle-1-isometric-map` (`2a82462`) for review.

## 2026-12-11 — Cycle 1 pointer-cancellation fix and PR #10 merge

- Extracted pure pointer-end interaction handling (`src/game/pointerInput.ts`) and added 4 Vitest unit tests (`src/game/pointerInput.test.ts`) so canceled touch pointers (`pointer.wasCanceled`) never trigger tile selection while reliably clearing active pointer, drag, and pinch state in `src/game/isometricMapScene.ts` (`3743749`).
- Verified `npm test` (4 test files, 17 tests passed), `npm run typecheck`, `npm run lint`, and `npm run build` (`1,612.60 kB` JS / `432.49 kB` gzip) after `3743749`; earlier browser QA checks and unverified touch / `200%` text-scaling limitations remain as logged on `2026-12-10`.
- **Status:** Merged to `main` (`PR #10`, `f5d3803`); issue #8 is complete.

## 2026-12-11 — Deterministic villager movement prototype (issue #12)

- Added pure, Phaser/React-independent villager movement simulation and route validation (`src/sim/villagerMovement.ts`) with a fixed `20 ms` (`50 Hz`) simulation tick, bounded frame-delta accumulation (`100 ms` cap), and an authored 14-cell walkable loop around the central clearing and well (`DEFAULT_VILLAGER_ROUTE`).
- Added 5 Vitest unit tests (`src/sim/villagerMovement.test.ts`) verifying deterministic replay across identical tick sequences, cardinal direction facing and zero-drift looping, bounded elapsed-time accumulation, and rejection of out-of-bounds, blocked, or non-adjacent routes.
- Rendered one ground-contact geometric placeholder villager in `IsometricMapScene` (`src/game/isometricMapScene.ts`) synced to `gridToWorld(villager.position)` with anchor-based painter's depth sorting (`getDepthKey(worldPos, 2)`), and updated the preview caption in `src/App.tsx`.
- Verified `npm test` (5 test files, 22 tests passed), `npm run typecheck`, `npm run lint`, `npm run build` (`1,616.89 kB` JS / `433.83 kB` gzip), and focused browser QA (`vite preview` at `1280×800` and `320×568`) with 0 console errors and 0 failed network requests.
- **Status:** Merged to `main` (`PR #14`, `bcba8bd`); issue #12 closed.

## 2026-12-11 — Image-generation workflow decision (issue #13)

- Recorded `D-009` (`docs/DECISIONS.md`), manual candidate workflow (`docs/ASSET_PIPELINE.md`), and Candidate Studies 01–03 (`docs/ASSET_GENERATION_PROMPTS.md`, with generated images isolated in ignored `art-workbench/`).
- **Status:** Merged to `main` (`PR #15`, `6c0720a`); issue #13 closed.

## 2026-12-11 — Single-villager water-gathering loop (issue #16)

- Added open-path validation and shared step helpers to `src/sim/villagerMovement.ts` and created the pure water-gathering simulation in `src/sim/waterGathering.ts` (one-shot gather-water task, validated walkable route to well-adjacent `(6, 7)`, fixed-tick gathering progress, `+1` water completion, and return to the default loop without general pathfinding).
- Extended `src/game/pointerInput.ts`, `src/game/mapBridge.ts`, `src/game/createGame.ts`, and `src/game/isometricMapScene.ts` for villager pointer selection, selection/route/progress visuals, and `assignGatherWaterTask` bridge commands.
- Added visible water count, keyboard-accessible villager selection/task controls (`V`/`G`/`Escape` and DOM buttons), progress bar, and discrete live status announcements in `src/App.tsx` and `src/App.css`.
- Added unit tests (`src/sim/waterGathering.test.ts`, expanded `src/sim/villagerMovement.test.ts` and `src/game/pointerInput.test.ts`) and Phaser scene integration tests (`src/game/isometricMapScene.test.ts`, also covering the PR #14 scene test gap).
- Verified `npm test` (7 test files, 31 tests passed), `npm run typecheck`, `npm run lint`, `npm run build` (`1,630.49 kB` JS / `437.11 kB` gzip, `7.95 kB` CSS / `2.23 kB` gzip), and focused browser QA (`vite preview` at `1280×800` and `320×568` mobile emulation) with 0 console errors and 0 failed network requests.
- **Status:** Merged to `main` (`PR #18`, `3ef20db`); issue #16 closed.

## 2026-12-12 — Small independently controllable villager group (issue #19)

- Expanded `src/sim/waterGathering.ts` from one villager to three villagers (`villager-1`, `villager-2`, `villager-3`) with pairwise non-overlapping authored idle loops, authored walkable connectors to two distinct well-adjacent work positions (`(6, 7)` and `(7, 6)`), independent per-villager task/progress/return state, shared village water stock (`+1` per completion, including same-tick dual completions), and clean rejection (`no-available-work-cell`) when both well positions are occupied or invalid.
- Updated `src/game/pointerInput.ts` (`pickVillagerAtWorldPoint`), `src/game/mapBridge.ts`, `src/game/createGame.ts`, and `src/game/isometricMapScene.ts` to render three distinct placeholder villagers, handle individual clicking and `V` / `1`–`3` / `G` / `Escape` controls, and display independent route overlays and overhead progress bars.
- Updated `src/App.tsx` and `src/App.css` with a 3-villager roster, well-capacity status badge, concurrent progress bars, discrete live status feedback, and `>= 44px` responsive controls.
- Updated deterministic unit and Phaser scene integration tests (`src/sim/waterGathering.test.ts`, `src/game/pointerInput.test.ts`, `src/game/isometricMapScene.test.ts`) and updated `docs/PROJECT_STATUS.md`, `docs/ARCHITECTURE.md`, and `docs/PLAYER_GUIDE.md`.
- Verified `npm test` (7 test files, 32 tests passed), `npm run typecheck`, `npm run lint`, `npm run build` (`1,640.44 kB` JS / `439.82 kB` gzip, `8.75 kB` CSS / `2.42 kB` gzip), and focused browser QA (`vite preview` at `1280×800` and `320×568`) with 0 console errors and 0 failed network requests.
- **Status:** Merged to `main` (`PR #20`, `a1bbc00`); issue #19 closed.

## 2026-12-12 — First placeholder building placement loop (issue #21)

- Added the pure, Phaser/React-independent building placement simulation in `src/sim/buildingPlacement.ts` and attached `buildingPlacement` to `VillageSimulationState` in `src/sim/waterGathering.ts`: one neutral technical `2×2` placeholder structure (`PLACEHOLDER_BUILDING_SPEC`) with explicit ground-contact anchor (`getFootprintAnchor`), explicit mode/candidate transitions (`enterPlacementMode`, `exitPlacementMode`, `setPlacementCandidate`), and validation rejecting out-of-bounds, blocked terrain/walls, existing props/buildings, the village footpath, the village well, both well work positions, and villager routes/connectors.
- Extended `src/game/mapBridge.ts`, `src/game/createGame.ts`, and `src/game/isometricMapScene.ts` to expose placement commands and typed preview/feedback snapshots, render grounded `2×2` neutral geometric placeholder blocks at `getDepthKey(anchorWorld, 1)`, render valid/invalid canvas previews with non-color cues (`×` markers, warning vs. valid outlines, neutral ghost, and anchor marker), and place or reject candidate clicks while preserving drag-pan and canceled-touch guards.
- Added accessible UI helpers (`src/ui/placementUi.ts`) and updated `src/App.tsx` and `src/App.css` with the Building placement panel (`Place structure (2×2)`, `Confirm placement`, `Cancel placement`, non-color status badge, placed counter, `B`/`Enter`/`Escape`/arrow keyboard controls, `aria-live="polite"` feedback, and placed-structure tile inspection).
- Added deterministic unit tests (`src/sim/buildingPlacement.test.ts`), UI/controller integration tests (`src/ui/placementUi.test.ts`), and Phaser scene integration tests (`src/game/isometricMapScene.test.ts`), and updated `docs/ARCHITECTURE.md`, `docs/PROJECT_STATUS.md`, and `docs/PLAYER_GUIDE.md`.
- Verified `npm test` (9 test files, 39 tests passed), `npm run typecheck`, `npm run lint`, `npm run build` (`1,657.41 kB` JS / `443.41 kB` gzip, `9.81 kB` CSS / `2.57 kB` gzip), and focused browser QA (`vite preview` at `1280×800` and `320×568` mobile emulation) with 0 console errors and 0 failed network requests.
- **Status:** Merged to `main` (`PR #22`, `f2cd861`); issue #21 closed.

## 2026-12-12 — Deterministic stone-gathering task (issue #23)

- Added `src/sim/stoneGathering.ts` defining the designated upper placeholder boulder stone source (`STONE_PROP_ID = 'boulder-upper'` at `(14, 1)`), single walkable adjacent work position (`DEFAULT_STONE_WORK_CELL = { col: 14, row: 2 }`), fixed gathering duration (`DEFAULT_STONE_GATHER_TICKS = 120`), and source/work-cell helpers independent of Phaser and React.
- Extended `src/sim/waterGathering.ts` with `GatherStoneTask`, authored walkable `stoneWorkConnector` routes for all three villagers, shared `stone` stock (`+1` on task completion, including simultaneous water + stone completions on the same tick), single-capacity work-spot enforcement (`no-available-work-cell`, no queuing), and preserved per-villager water-gathering behavior.
- Updated `src/sim/buildingPlacement.ts` to protect the stone work position (`stone-work-position`) and villager stone-gathering connectors (`villager-route`).
- Extended `src/game/mapBridge.ts`, `src/game/createGame.ts`, and `src/game/isometricMapScene.ts` to expose `assignGatherStoneTask` and stone snapshot fields, mark `boulder-upper` with a subtle geometric quarry cue, render a stone block cue and warm stone progress bar while gathering stone, and draw stone task route/target diamond overlays.
- Created `src/ui/taskUi.ts` and updated `src/App.tsx` and `src/App.css` with an accessible `Stone` resource counter, `Stone spot: X / 1 open` capacity badge, `Gather stone` control button, `T` keyboard shortcut (with modifier guard), stone/water DOM progress bars, contextual hints, and discrete `aria-live="polite"` status updates.
- Added unit, UI, and Phaser scene integration tests (`src/sim/stoneGathering.test.ts`, `src/sim/buildingPlacement.test.ts`, `src/ui/taskUi.test.ts`, and `src/game/isometricMapScene.test.ts`) and updated `docs/ARCHITECTURE.md`, `docs/PROJECT_STATUS.md`, `docs/DEVELOPMENT_LOG.md`, and `docs/PLAYER_GUIDE.md`.
- Verified `npm test` (11 test files, 45 tests passed), `npm run typecheck`, `npm run lint`, `npm run build` (`1,668.07 kB` JS / `445.15 kB` gzip, `9.94 kB` CSS / `2.60 kB` gzip), and focused browser QA (`vite preview` via headless Chrome CDP at `1280×800` and `320×568` mobile emulation) with 0 console errors and 0 failed network requests (`200%` text scaling and hardware touch events remain unverified in this environment).
- **Status:** Merged to `main` (`PR #25`, `e39501c`); issue #23 closed.

## 2026-12-12 — Village water-source concept study documentation closeout (issue #17)

- Reconciled and finalized Candidate Study 04 (`Shared village water source`) in `docs/ASSET_GENERATION_PROMPTS.md`: recorded the initial and next-pass prompts/logs, user-reported `Nano Banana 3` provenance (with unknown generation dates kept explicitly unknown), scene-fit review (`fit-preview.html`) across all five terrain colors (`#e3d9c0`, `#d8ccb0`, `#c8bd98`, `#c9c0ac`, `#b7aa8f`) plus `#2b2722` dark matte and alpha checkerboard, measured base slopes (`dy/dx ≈ 0.548` cistern; `≈ 0.542` shallow well vs. strict `0.500`), `(6, 7)` work-cell clearance up to about `96–104 px`, and the cistern's wider baked south-east shadow vs. the shallow well's tighter silhouette.
- Recorded Mu7arram's selection of the shallow-well concept direction and confirmed conservative cleanup derivative (`art-workbench/study-04-water-source/next-pass/cleanup-01/shallow-well-cleanup-01.png`, `2048×2048` RGBA, `2,048,818` bytes; `0` pixels with `alpha ≥ 220` altered; canvas veil, corner/far specks, bright exterior wisps, and AA rim decontaminated; all `1,194 px` of ground-contact shadow retained; `review.html` verified at `1×`–`3×`), along with cultural verification flags and an explicit non-promotion gate (selected, cleaned concept only; rights, cultural verification, and production export specs remain unresolved).
- Documented the early prompting and conservative intake-cleanup rule in `docs/ASSET_GENERATION_PROMPTS.md` and `docs/ASSET_PIPELINE.md`, requiring technical/footprint/background/shadow constraints upfront, the manual text-only workflow under `D-009`, untouched originals in ignored `art-workbench/`, conservative edge cleanup without broad color-keying, and game-scale side-by-side comparison.
- Updated `docs/PROJECT_STATUS.md` and `docs/DEVELOPMENT_LOG.md`; kept `src/`, `public/`, `docs/ASSET_MANIFEST.md`, and `docs/ASSET_CREDITS.md` untouched.
- Verified with `git diff --check` (no test suite run for documentation-only update).
- **Status:** Merged to `main` (`PR #24`, `b676846`); selected shallow-well artwork remains a concept only, not production-ready or runtime art.

## 2026-12-13 — Villager-driven construction loop (issue #26)

- Added pure construction rules and deterministic spine-and-corridor routing in `src/sim/construction.ts` (`CONSTRUCTION_STONE_COST = 3`, `DEFAULT_CONSTRUCTION_TICKS = 150`, `validateWalkablePathWithoutBuildings`, `resolveConstructionWorkPosition`, and `buildVillagerConnectorToWorkCell`) without general pathfinding or Phaser/React dependencies.
- Extended `src/sim/buildingPlacement.ts` so valid `2×2` placements verify reachable adjacent work positions (`no-work-access`), protect active site work spots (`construction-work-position`), enforce `3` stone (`insufficient-stone` ranked below spatial checks), and create `under-construction` site records (`workCell`, `workTargetCell`, `workTicksCompleted`, `workTicksRequired`, `stoneCost`).
- Extended `src/sim/waterGathering.ts` with atomic site placement and `3` stone deduction (`placeVillageBuildingAt`, `confirmVillageBuildingPlacement`), single-builder assignment (`assignConstructBuildingTask`, rejecting a second builder with `construction-site-occupied` without queuing), builder task switching preserving site progress without stone refunds (`buildVirtualEntryForSwitchedBuilder`), fixed-tick site completion into the existing `2×2` placeholder structure, and preserved concurrent water/stone gathering.
- Updated `src/game/mapBridge.ts`, `src/game/createGame.ts`, and `src/game/isometricMapScene.ts` to expose `assignConstructBuildingTask` and `ConstructionSiteSnapshot`, render unfinished site plinths with corner guide posts and progress bars that transition to the completed neutral placeholder structure on completion, show construction cues on builders and open site work cells, and distinguish spatially valid sites lacking stone in placement previews.
- Updated `src/ui/placementUi.ts`, `src/ui/taskUi.ts`, `src/App.tsx`, and `src/App.css` with stone cost/availability badges, `Needs 3 stone` placement feedback, `Build site` / `C` controls, per-site cards showing status, builder, work spot, progress bar, and `Assign builder` (with site-specific `aria-label` attributes), discrete live announcements for switching and completion, and updated tile inspection.
- Added and updated unit, placement, UI, and Phaser scene integration tests (`src/sim/construction.test.ts`, `src/sim/buildingPlacement.test.ts`, `src/ui/placementUi.test.ts`, `src/ui/taskUi.test.ts`, and `src/game/isometricMapScene.test.ts`) and updated `docs/PROJECT_STATUS.md`, `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT_LOG.md`, and `docs/PLAYER_GUIDE.md`.
- Verified `npm test` (12 test files, 54 tests passed), `npm run typecheck`, `npm run lint`, `npm run build` (`1,694.71 kB` JS / `450.54 kB` gzip, `10.85 kB` CSS / `2.76 kB` gzip), and focused browser QA (`vite preview` via Chrome DevTools MCP at `1280×800` and `320×568` mobile emulation prior to the site-specific `aria-label` refinement) with 0 console errors and 0 failed network requests (`evaluate_script` was blocked by user deny rule; `200%` text scaling and hardware touch events remain unverified in this environment).
- **Status:** Merged to `main` (`PR #27`, `30f3705`); issue #26 closed.

## 2026-12-13 — Local village save and load (issue #29)

- Added the pure, versioned save schema, serializer, summary helper, and strict validator/hydrator in `src/sim/villageSave.ts` (`VILLAGE_SAVE_SCHEMA_VERSION = 1`, `VILLAGE_SAVE_MAP_ID = 'sample-highland-village-16x16'`) covering village resources, completion counters, `nextBuildingNumber`, unfinished/completed `2×2` structures with construction progress, and per-villager route/task/return state without Phaser, React, or browser storage dependencies.
- Added the IndexedDB persistence adapter in `src/persistence/villageSaveStore.ts` (`createIndexedDbVillageSaveStore`) using a single `'primary'` slot in the `yemeni-highland-village` database (`village-saves` object store) with safe failure handling for unavailable storage, blocked/failed opens, read/write failures, and `QuotaExceededError`.
- Extended `src/game/mapBridge.ts`, `src/game/createGame.ts`, and `src/game/isometricMapScene.ts` with `exportSave` and `loadSave` commands, full Phaser visual destruction/rebuild on load, `sessionRevision` snapshot tracking, and safe rejection of invalid or unsupported payloads without altering the active session.
- Added `src/ui/saveUi.ts`, updated `src/ui/taskUi.ts` (`sessionRevision` guard on `describeTaskTransition`), and updated `src/App.tsx` and `src/App.css` with an accessible `Local village save` panel (`Save village`, `Load saved village` enabled only when a validated save is available, conditional `Retry storage check` for read errors, save-availability badge, saved summary, and `aria-live="polite"` feedback).
- Added and updated focused tests (`src/sim/villageSave.test.ts`, `src/persistence/villageSaveStore.test.ts`, `src/ui/saveUi.test.ts`, `src/ui/taskUi.test.ts`, `src/ui/placementUi.test.ts`, `src/game/isometricMapScene.test.ts`) and updated `docs/ARCHITECTURE.md`, `docs/SECURITY_MODEL.md`, `docs/PROJECT_STATUS.md`, `docs/DEVELOPMENT_LOG.md`, and `docs/PLAYER_GUIDE.md`.
- Verified `npm test` (15 test files, 67 tests passed), `npm run typecheck`, `npm run lint`, and `npm run build` (`1,726.34 kB` JS / `457.26 kB` gzip, `11.67 kB` CSS / `2.82 kB` gzip) after the review fix ensuring `Load saved village` stays disabled unless a validated save is available (with `Retry storage check` for storage-read errors), plus post-fix focused browser QA (`vite preview` via Chrome DevTools MCP at `1280×800` and `320×568` mobile emulation) with `0` console errors and `0` failed network requests verifying initial `○ No local save` / disabled `Load saved village` / absent `Retry storage check`, keyboard `:focus-visible` + `Enter` save, reload persistence (`✓ Save available`), load restoration on desktop and `320×568`, and clean wrapping (alongside the pre-fix full gameplay save/reload run with `Water: 2`, `Built: 1`, `In progress: 1`, and active tasks continuing to `Water: 3`, `Built: 2`). `chrome_devtools/evaluate_script` is blocked by a user-configured deny rule, so live browser IndexedDB injection for `! Incompatible save` and `! Storage error` + `Retry storage check` could not be triggered in Chrome and remains verified by `src/ui/saveUi.test.ts` and `src/persistence/villageSaveStore.test.ts`; `200%` text scaling and hardware touch events remain unverified in this environment.
- **Status:** Merged to `main` (`PR #31`, `1be9930`); issue #29 closed.

## 2026-12-14 — Villager-driven food-growing loop (issue #32)

- Added one neutral geometric growing plot (`growing-plot` at `(5, 13)` on lower terraced farmland in `src/world/sampleMap.ts`) and pure food-growing constants/helpers (`src/sim/foodGrowing.ts`: `FOOD_PLOT_PROP_ID = 'growing-plot'`, `DEFAULT_FOOD_WORK_CELL = { col: 6, row: 13 }`, `DEFAULT_FOOD_TEND_TICKS = 140`, `DEFAULT_FOOD_HARVEST_YIELD = 2`, `findFoodPlotProp`, `isFoodPlotAdjacentWorkCell`) without crop-specific claims or production art.
- Extended `src/sim/waterGathering.ts`, `src/sim/buildingPlacement.ts`, and `src/sim/construction.ts` with `TendPlotTask`, authored walkable `foodWorkConnector` paths for all three villagers, fixed-tick tending progress, `+2` food harvest yield once per completed cycle, single-occupant enforcement without queuing (`getOccupiedFoodWorkCells`, `getAvailableFoodWorkCells`, `isFoodWorkCellAvailable`), builder switching preserving site progress, and placement/construction protection (`food-work-position`, `villager-route`).
- Upgraded `src/sim/villageSave.ts` to `VILLAGE_SAVE_SCHEMA_VERSION = 2` (`VillageSaveV2`) persisting `resources.food`, `completedFoodTasks`, and active/returning `tend-plot` tasks while migrating schema `1` saves by preserving existing state and initializing `food` and `completedFoodTasks` to `0`; updated `src/persistence/villageSaveStore.ts`.
- Extended `src/game/mapBridge.ts`, `src/game/createGame.ts`, and `src/game/isometricMapScene.ts` to render the furrowed geometric growing plot, tending cues/progress bars, overlay markers, and `assignTendPlotTask` / food snapshot fields.
- Updated `src/ui/taskUi.ts`, `src/ui/saveUi.ts`, `src/App.tsx`, and `src/App.css` with a shared `Food` counter, `Plot spot: X / 1 open` badge, `Tend plot` button, `F` keyboard shortcut (with modifier guard), DOM tending progress bar, discrete `aria-live="polite"` harvest/occupancy announcements, and `Food` in the local-save summary.
- Added and updated focused tests (`src/sim/foodGrowing.test.ts`, `src/world/sampleMap.test.ts`, `src/sim/stoneGathering.test.ts`, `src/sim/buildingPlacement.test.ts`, `src/sim/villageSave.test.ts`, `src/ui/placementUi.test.ts`, `src/ui/taskUi.test.ts`, `src/ui/saveUi.test.ts`, `src/game/isometricMapScene.test.ts`) and updated `docs/ARCHITECTURE.md`, `docs/PROJECT_STATUS.md`, `docs/DEVELOPMENT_LOG.md`, and `docs/PLAYER_GUIDE.md`.
- Verified `npm test` (16 test files, 78 tests passed), `npm run typecheck`, `npm run lint`, `npm run build` (`1,741.03 kB` JS / `459.62 kB` gzip, `11.79 kB` CSS / `2.84 kB` gzip), and focused browser QA (`vite dev` at `1280×800` and `320×640`) with `0` console errors and `0` failed network requests, verifying `Food` counter, `Plot spot` badge, keyboard `3` + `f` assignment, clean single-occupant rejection, tending progress, `+2` food harvest, mid-tending save/refresh/load restoration (`Food: 2 -> 4`), visible `:focus-visible` outlines, and clean `320×640` wrapping with `>= 44px` button heights and zero horizontal overflow. `200%` text scaling and hardware touch events remain unverified in this environment.
- **Status:** In review on `codex/issue-32-food-growing`.
