# Project status

- **Current milestone:** First playable village ([issue #12](https://github.com/mu7arram/yemeni-highland-village/issues/12) merged via [PR #14](https://github.com/mu7arram/yemeni-highland-village/pull/14); [issue #13](https://github.com/mu7arram/yemeni-highland-village/issues/13) merged via [PR #15](https://github.com/mu7arram/yemeni-highland-village/pull/15); [issue #16](https://github.com/mu7arram/yemeni-highland-village/issues/16) merged via [PR #18](https://github.com/mu7arram/yemeni-highland-village/pull/18); [issue #19](https://github.com/mu7arram/yemeni-highland-village/issues/19) merged via [PR #20](https://github.com/mu7arram/yemeni-highland-village/pull/20); [issue #21](https://github.com/mu7arram/yemeni-highland-village/issues/21) merged via [PR #22](https://github.com/mu7arram/yemeni-highland-village/pull/22); [issue #23](https://github.com/mu7arram/yemeni-highland-village/issues/23) merged via [PR #25](https://github.com/mu7arram/yemeni-highland-village/pull/25))
- **Current work:** [Village water-source concept study (#17)](https://github.com/mu7arram/yemeni-highland-village/issues/17) documentation closeout in review via [PR #24](https://github.com/mu7arram/yemeni-highland-village/pull/24) (shallow well remains a concept only, not runtime art); no new gameplay task has been selected after [issue #23](https://github.com/mu7arram/yemeni-highland-village/issues/23)
- **Repository:** `mu7arram/yemeni-highland-village` (public)
- **Tracking:** [Cycle 0 (#1)](https://github.com/mu7arram/yemeni-highland-village/issues/1), [Foundation documentation and configuration review (#3)](https://github.com/mu7arram/yemeni-highland-village/issues/3), [Cycle 1 unit-test foundation (#7)](https://github.com/mu7arram/yemeni-highland-village/issues/7), [Cycle 1 interactive isometric map (#8)](https://github.com/mu7arram/yemeni-highland-village/issues/8), [Deterministic villager movement prototype (#12)](https://github.com/mu7arram/yemeni-highland-village/issues/12), [Image-generation provider decision (#13)](https://github.com/mu7arram/yemeni-highland-village/issues/13), [Single-villager water-gathering loop (#16)](https://github.com/mu7arram/yemeni-highland-village/issues/16), [Small independently controllable villager group (#19)](https://github.com/mu7arram/yemeni-highland-village/issues/19), [First placeholder building placement loop (#21)](https://github.com/mu7arram/yemeni-highland-village/issues/21), and [Add a deterministic stone-gathering task (#23)](https://github.com/mu7arram/yemeni-highland-village/issues/23) complete; [Create a reviewed village water-source concept study (#17)](https://github.com/mu7arram/yemeni-highland-village/issues/17) documentation closeout in review via [PR #24](https://github.com/mu7arram/yemeni-highland-village/pull/24)

## Completed

- GitHub repository connected to the local `Yemeni_Village` workspace.
- Cycle 0 foundation ([issue #1](https://github.com/mu7arram/yemeni-highland-village/issues/1), [PR #2](https://github.com/mu7arram/yemeni-highland-village/pull/2)) merged to `main` (`5d1957a`): starter React/TypeScript/Vite/Phaser shell, initial `.gitignore`, project instructions, documentation, GitHub templates, and least-privilege CI workflow.
- Foundation documentation and configuration review ([issue #3](https://github.com/mu7arram/yemeni-highland-village/issues/3), [PR #4](https://github.com/mu7arram/yemeni-highland-village/pull/4)) merged to `main` (`4952cae`): root `AGENTS.md` GitHub task/PR writing rules, `GEMINI.md`/rules/skills deduplication and Definition of Done, `asset-art-director` alignment, hardened secret/MCP `.gitignore` patterns, `art-workbench/README.md`, Vercel/Vite and Antigravity automation guidance, UI/UX and performance documentation refinements, and status/guide updates.
- Cycle 0 and foundation review tasks tracked on the GitHub project board.
- First-playable planning decisions approved; Cycle 1 unit-test foundation ([issue #7](https://github.com/mu7arram/yemeni-highland-village/issues/7)) and isometric map foundation ([issue #8](https://github.com/mu7arram/yemeni-highland-village/issues/8)) scoped.
- Cycle 1 unit-test foundation ([issue #7](https://github.com/mu7arram/yemeni-highland-village/issues/7), [PR #9](https://github.com/mu7arram/yemeni-highland-village/pull/9)) merged to `main` (`a7f0525`): Vitest `5.1.2`, `npm test`, pure TypeScript smoke test, and CI test step.
- Cycle 1 interactive isometric map ([issue #8](https://github.com/mu7arram/yemeni-highland-village/issues/8), [PR #10](https://github.com/mu7arram/yemeni-highland-village/pull/10)) merged to `main` (`f5d3803`, including follow-up pointer-cancellation fix `3743749`): 2:1 (`128×64`) isometric coordinate & camera-bounds module (`src/world/iso.ts`), `16×16` flat-grid sample map (`src/world/sampleMap.ts`), container-responsive `IsometricMapScene` (`Phaser.Scale.RESIZE` + `ResizeObserver`), pointer-cancellation cleanup (`src/game/pointerInput.ts`), accessible React controls & live DOM status, Vitest coverage (`17` tests), and updated `DECISIONS.md` (`D-008`), `ARCHITECTURE.md`, and `PLAYER_GUIDE.md`.
- Deterministic villager movement prototype ([issue #12](https://github.com/mu7arram/yemeni-highland-village/issues/12), [PR #14](https://github.com/mu7arram/yemeni-highland-village/pull/14)) merged to `main` (`bcba8bd`); issue #12 closed: pure fixed-tick movement simulation (`src/sim/villagerMovement.ts`), route validation, 5 Vitest unit tests (`src/sim/villagerMovement.test.ts`), and geometric placeholder villager rendering in `IsometricMapScene` (`src/game/isometricMapScene.ts`). Note: the Phaser scene integration test gap from PR #14 is covered by [issue #16](https://github.com/mu7arram/yemeni-highland-village/issues/16) (`src/game/isometricMapScene.test.ts`).
- Image-generation provider decision and candidate study log ([issue #13](https://github.com/mu7arram/yemeni-highland-village/issues/13), [PR #15](https://github.com/mu7arram/yemeni-highland-village/pull/15)) merged to `main` (`6c0720a`); issue #13 closed: `D-009` (`docs/DECISIONS.md`), manual candidate workflow (`docs/ASSET_PIPELINE.md`), and Candidate Studies 01–03 (`docs/ASSET_GENERATION_PROMPTS.md`, with generated images isolated in ignored `art-workbench/`).
- Single-villager water-gathering loop ([issue #16](https://github.com/mu7arram/yemeni-highland-village/issues/16), [PR #18](https://github.com/mu7arram/yemeni-highland-village/pull/18)) merged to `main` (`3ef20db`): player-directed villager selection, validated walkable route to the village well, fixed-tick gathering progress, visible water counter (`+1` per completion) with return to the default route, keyboard-accessible React controls and live status feedback, unit tests (`src/sim/waterGathering.test.ts`), and Phaser scene integration tests (`src/game/isometricMapScene.test.ts`, also covering the PR #14 scene test gap).
- Small independently controllable villager group ([issue #19](https://github.com/mu7arram/yemeni-highland-village/issues/19), [PR #20](https://github.com/mu7arram/yemeni-highland-village/pull/20)) merged to `main` (`a1bbc00`): three distinct placeholder villagers (`villager-1`, `villager-2`, `villager-3`) with pairwise non-overlapping starting loops, individual pointer/keyboard/roster selection, independent per-villager route/task/progress state sharing the village water stock, and two concurrent well-adjacent work positions (`(6, 7)` and `(7, 6)`).
- First placeholder building placement loop ([issue #21](https://github.com/mu7arram/yemeni-highland-village/issues/21), [PR #22](https://github.com/mu7arram/yemeni-highland-village/pull/22)) merged to `main` (`f2cd861`): one neutral geometric technical `2×2` placeholder structure with an explicit ground-contact anchor (`src/sim/buildingPlacement.ts`), serializable placement mode and placed-building state inside `VillageSimulationState`, validation rejecting out-of-bounds, blocked terrain, existing props/buildings, village path, village well, well work positions, and villager routes, Phaser scene preview/confirmation/rendering (`src/game/isometricMapScene.ts`), accessible React placement controls and live status feedback (`src/ui/placementUi.ts`, `src/App.tsx`), deterministic simulation tests (`src/sim/buildingPlacement.test.ts`), UI/controller tests (`src/ui/placementUi.test.ts`), and Phaser scene integration tests (`src/game/isometricMapScene.test.ts`).
- Deterministic stone-gathering task ([issue #23](https://github.com/mu7arram/yemeni-highland-village/issues/23), [PR #25](https://github.com/mu7arram/yemeni-highland-village/pull/25)) merged to `main` (`e39501c`), issue `#23` closed: designates the upper placeholder limestone boulder (`boulder-upper` at `(14, 1)`) as a single-capacity stone source (`(14, 2)` work spot in `src/sim/stoneGathering.ts`) with validated connectors for all three villagers, fixed-tick stone gathering (`DEFAULT_STONE_GATHER_TICKS = 120`), `+1` shared village stone on completion, placement protection (`stone-work-position`, `villager-route`), accessible `Stone` counter, `Stone spot: X / 1 open` badge, `Gather stone` (`T`) controls (`src/ui/taskUi.ts`, `src/App.tsx`), and unit/UI/scene tests (`src/sim/stoneGathering.test.ts`, `src/ui/taskUi.test.ts`, `src/game/isometricMapScene.test.ts`).

## In progress

- **Art-study documentation closeout (in review):** Village water-source concept study ([issue #17](https://github.com/mu7arram/yemeni-highland-village/issues/17), [PR #24](https://github.com/mu7arram/yemeni-highland-village/pull/24)) — recorded Study 04 scene-fit review (`fit-preview.html`), shallow-well selection, conservative cleanup verification (`next-pass/cleanup-01/shallow-well-cleanup-01.png` in `review.html`), cultural verification flags, and early prompting/intake-cleanup rules in `docs/ASSET_GENERATION_PROMPTS.md` and `docs/ASSET_PIPELINE.md`. Concept only (not production-ready or promoted to runtime); geometric placeholders remain in runtime code and all workbench files stay in ignored `art-workbench/`.

## Blocked

- None blocking Cycle 1. Manual concept/candidate exploration is approved under `D-009` using an age- and region-eligible Nano Banana model via text-only prompts in the Gemini app (`docs/DECISIONS.md`), while the Gemini API is not eligible for the current under-18 user and audience; production art still requires separate visual, cultural, and rights approval and provenance, and Vercel previews wait on user approval to connect Vercel.

## Not implemented

- General pathfinding, building costs/resource consumption, multiple building types, construction work tasks, multiple stone sources, local save/load, production art/audio, mobile app, Vercel deployment, and game-facing generative AI.

## Next step

[Issue #17](https://github.com/mu7arram/yemeni-highland-village/issues/17) documentation closeout is in review via [PR #24](https://github.com/mu7arram/yemeni-highland-village/pull/24) (the shallow well remains a concept only, not runtime art; runtime still uses geometric placeholders). No new gameplay task has been selected after [issue #23](https://github.com/mu7arram/yemeni-highland-village/issues/23); await Codex review/merge of PR #24 and user selection of the next first-playable cycle task.

## Foundation verification

### Cycle 0 / PR #2 baseline

- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm run build`: passed (`dist/index.html` 0.94 kB / gzip 0.56 kB, CSS 3.66 kB / gzip 1.35 kB, JS 1,589.52 kB / gzip 426.16 kB; Vite warned that the initial Phaser chunk is above 500 KB).
- Browser QA (`vite preview` at `1280x800` and `320x568`, plus `vite dev` React `StrictMode` at `1280x800`): passed with 0 console errors, 0 failed network requests, single `<canvas>` with `role="img"` and `aria-label`, clean responsive wrapping, and visible keyboard focus outline on `.wordmark`.
- Remote GitHub Actions `Project checks` workflow: [passed on PR #2](https://github.com/mu7arram/yemeni-highland-village/actions/runs/48462125429).

### PR #4 documentation and configuration review

- Remote GitHub Actions `Project checks` workflow: [passed on PR #4](https://github.com/mu7arram/yemeni-highland-village/actions/runs/48524958464).
- No local tests or builds were rerun for PR #4 (documentation and configuration review only).

### Cycle 1 unit-test foundation (issue #7 / PR #9)

- Merged to `main` (`a7f0525`): `vitest` (`5.1.2`), `npm test` (`vitest run`), pure TypeScript smoke test (`src/smoke.test.ts`), and `npm test` step in `.github/workflows/ci.yml`.

### Cycle 1 interactive isometric map (issue #8 / PR #10)

- Merged to `main` (`f5d3803`, including follow-up pointer-cancellation fix `3743749`).
- `npm test` (`vitest run`): passed after `3743749` (4 test files, 17 tests passed, including `src/game/pointerInput.test.ts`).
- `npm run typecheck`: passed after `3743749`.
- `npm run lint`: passed after `3743749`.
- `npm run build`: passed after `3743749` (`dist/index.html` 0.94 kB / gzip 0.56 kB, CSS 5.89 kB / gzip 1.87 kB, JS 1,612.60 kB / gzip 432.49 kB; pre-existing Vite >500 KB chunk size warning).
- Browser QA (`vite preview` prior to `3743749` at `1280x800`, resized `900x700`, and `320x568` mobile emulation): passed checked desktop and `320px` layout items with 0 console errors, 0 failed network requests, container-responsive single `<canvas>` without stretching (`868x480` at `1280x800`, `808x468` at `900x700`, `263x200` at `320x568`), desktop pointer click selection and hover readout, DOM pan/zoom/tile-step buttons with bounded zoom (`45%`–`160%`), selected-cell `aria-live="polite"` status separated from visible hover readout, off-canvas drag release guard, keyboard navigation (`Arrow` keys, `W`/`D`, `+`/`-`, `0`) with visible `:focus-visible` outline, and `>= 44px` control buttons wrapping cleanly at `320px`. Unverified in this browser environment: touch-specific tap-to-select (the `320px` check used a DevTools click on the already-selected `(7, 7)` tile rather than a confirmed touch event), continuous touch pan, two-finger pinch zoom, continuous in-canvas pointer drag pan / wheel zoom, and `200%` text scaling.

### Deterministic villager movement prototype (issue #12 / PR #14, merged)

- Merged to `main` (`bcba8bd`); issue #12 closed.
- `npm test` (`vitest run`): passed (5 test files, 22 tests passed, including 5 tests in `src/sim/villagerMovement.test.ts`).
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm run build`: passed (`dist/index.html` 0.94 kB / gzip 0.56 kB, CSS 5.89 kB / gzip 1.87 kB, JS 1,616.89 kB / gzip 433.83 kB; pre-existing Vite >500 KB chunk size warning).
- Browser QA (`vite preview` at `1280×800` and `320×568`): passed with 0 console errors, 0 failed network requests, visible geometric placeholder villager moving along the central footpath/clearing route without overlapping walls/props, crisp focus outlines on canvas and controls, `ArrowRight` tile selection update, and responsive canvas without horizontal overflow (`868×480` at `1280×800`, `263.2×200` at `320×568`).

### Image-generation provider decision and candidate studies (issue #13 / PR #15, merged)

- Merged to `main` (`6c0720a`); issue #13 closed (documentation-only PR).

### Single-villager water-gathering loop (issue #16 / PR #18, merged)

- Merged to `main` (`3ef20db`); covers both issue #16 and the Phaser scene integration test gap from PR #14 (`src/game/isometricMapScene.test.ts`).
- `npm test` (`vitest run`): passed (7 test files, 31 tests passed, including `src/sim/waterGathering.test.ts` and `src/game/isometricMapScene.test.ts`).
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm run build`: passed (`dist/index.html` 0.94 kB / gzip 0.56 kB, CSS 7.95 kB / gzip 2.23 kB, JS 1,630.49 kB / gzip 437.11 kB; pre-existing Vite >500 KB chunk size warning).
- Browser QA (`vite preview` at `1280×800` and `320×568` mobile emulation): passed with 0 console errors, 0 failed network requests, single `<canvas>` (`868×480` at `1280×800`, `263.2×200` at `320×568`), zero horizontal overflow, `>= 44×44px` controls, visible `:focus-visible` outlines, keyboard (`V`/`G`) and button selection/task flow, progress bar updates, and water count incrementing `0 -> 1` before returning to the default route. Unverified in this browser environment: `200%` text scaling and touch tap directly on the canvas villager.

### Small independently controllable villager group (issue #19 / PR #20, merged)

- Merged to `main` (`a1bbc00`).
- `npm test` (`vitest run`): passed (7 test files, 32 tests passed across `src/smoke.test.ts`, `src/world/iso.test.ts`, `src/world/sampleMap.test.ts`, `src/sim/villagerMovement.test.ts`, `src/sim/waterGathering.test.ts`, `src/game/pointerInput.test.ts`, and `src/game/isometricMapScene.test.ts`).
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm run build`: passed (`dist/index.html` 0.94 kB / gzip 0.56 kB, CSS 8.75 kB / gzip 2.42 kB, JS 1,640.44 kB / gzip 439.82 kB; pre-existing Vite >500 KB chunk size warning).
- Browser QA (`vite preview` at `1280×800` and `320×568` mobile emulation): passed with 0 console errors, 0 failed network requests, single `<canvas>` (`868×480` at `1280×800`, `263.2×200` at `320×568`), visible `:focus-visible` outlines, keyboard navigation (`ArrowRight`, `1`, `G`) and DOM roster selection (`Villager 1`, `Villager 2`, `Villager 3`), two concurrent gatherers at distinct well-adjacent tiles (`(6, 7)` and `(7, 6)`) without canvas overlap, independent overhead and DOM progress bars, clean rejection of the 3rd villager while both well spots are occupied (`0 / 2 open`, water remaining `0`), `Water` incrementing `0 -> 2` with both villagers returning to their idle loops, and clean `320×568` wrapping with `>= 44px` controls and no visible clipping/overflow. Limitations: `evaluate_script` was blocked by user deny rule so overflow was verified via layout CSS styles and full-page screenshots rather than `scrollWidth`, and `200%` text scaling / hardware touch events were not tested.

### First placeholder building placement loop (issue #21 / PR #22, merged)

- Merged to `main` (`f2cd861`).
- `npm test` (`vitest run`): passed (9 test files, 39 tests passed across `src/smoke.test.ts`, `src/world/iso.test.ts`, `src/world/sampleMap.test.ts`, `src/sim/villagerMovement.test.ts`, `src/sim/waterGathering.test.ts`, `src/sim/buildingPlacement.test.ts`, `src/game/pointerInput.test.ts`, `src/game/isometricMapScene.test.ts`, and `src/ui/placementUi.test.ts`).
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm run build`: passed (`dist/index.html` 0.94 kB / gzip 0.56 kB, CSS 9.81 kB / gzip 2.57 kB, JS 1,657.41 kB / gzip 443.41 kB; pre-existing Vite >500 KB chunk size warning).
- Browser QA (`vite preview` at `1280×800` and `320×568` mobile emulation): passed with 0 console errors, 0 failed network requests, single `<canvas>` in `.game-canvas`, entering placement mode via `Place structure (2×2)` with invalid default `(7, 7)` footpath preview (`✕ Invalid site`, disabled `Confirm placement`, terracotta `×` tile markers), moving to open `Col 10, Row 8` (`✓ Valid 2×2 site`, teal outline + neutral ghost preview), placing `Placeholder Structure (2×2)` (`Placed: 1`, `Blocked` tile inspection), clean overlap rejection at `Col 11, Row 8` (`overlaps an already placed structure`), clean `Cancel placement`, visible `:focus-visible` outlines, working villager water-gathering loop alongside placement, and clean `320×568` wrapping without visible clipping or overflow. Limitations: `evaluate_script` was blocked by user deny rule so DOM selectors and horizontal overflow were checked via accessibility snapshots and visual screenshot inspection rather than `scrollWidth`, and `200%` text scaling / hardware touch events were not tested.

### Deterministic stone-gathering task (issue #23 / PR #25, merged)

- Merged to `main` (`e39501c`); issue #23 closed.
- `npm test` (`vitest run`): passed (11 test files, 45 tests passed across `src/smoke.test.ts`, `src/world/iso.test.ts`, `src/world/sampleMap.test.ts`, `src/sim/villagerMovement.test.ts`, `src/sim/waterGathering.test.ts`, `src/sim/stoneGathering.test.ts`, `src/sim/buildingPlacement.test.ts`, `src/game/pointerInput.test.ts`, `src/game/isometricMapScene.test.ts`, `src/ui/placementUi.test.ts`, and `src/ui/taskUi.test.ts`).
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm run build`: passed (`dist/index.html` 0.94 kB / gzip 0.56 kB, CSS 9.94 kB / gzip 2.60 kB, JS 1,668.07 kB / gzip 445.15 kB; pre-existing Vite >500 KB chunk size warning).
- Browser QA (`vite preview` via headless Google Chrome CDP at `1280×800` and `320×568` mobile emulation): passed with 0 console errors, 0 failed network requests, single `<canvas>` inside `.game-canvas` (`868×480` at `1280×800`, `263.2×200` at `320×568`), zero horizontal overflow (`scrollWidth === innerWidth` at `1280px` and `320px`), `>= 44px` control buttons (`minW: 47.7px, minH: 44px` at `320px`), visible `:focus-visible` outlines (`3px solid rgb(38, 58, 49)` on keyboard-focused controls and canvas frame), initial `Water: 0` / `Stone: 0` and `Well spots: 2 / 2 open` / `Stone spot: 1 / 1 open`, selecting `Villager 2` and assigning `Gather stone` (`Stone spot: 0 / 1 open`, status message announcing `(Col 14, Row 2)`), clean single-capacity rejection without queuing when selecting `Villager 1` and clicking `Gather stone` (`The limestone boulder work position is currently occupied.`, `Villager 1` staying `Walking`), concurrent `Gather water` by `Villager 1` (`Well spots: 1 / 2 open`), live `Villager 2 stone gathering progress` bar, completion incrementing `Water: 1` and `Stone: 1` with `Stone spot: 1 / 1 open` and `Well spots: 2 / 2 open`, and keyboard `2` + `T` assignment while the map canvas is focused. Unverified in this environment: `200%` text scaling and hardware touch events.

### Village water-source concept study documentation closeout (issue #17 / PR #24, in review)

- Documentation-only closeout in review via PR #24 (`codex/issue-17-water-source-docs`); selected shallow-well artwork remains a cleaned concept only in ignored `art-workbench/` (not production-ready and not promoted to runtime; `src/`, `public/`, `docs/ASSET_MANIFEST.md`, and `docs/ASSET_CREDITS.md` untouched).
- `git diff --check`: passed (no whitespace or patch-format issues).
- No test suite or build was rerun for this documentation-only change.
