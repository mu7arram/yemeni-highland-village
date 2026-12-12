# Project status

- **Current milestone:** First playable village ([issue #12](https://github.com/mu7arram/yemeni-highland-village/issues/12) merged via [PR #14](https://github.com/mu7arram/yemeni-highland-village/pull/14); [issue #13](https://github.com/mu7arram/yemeni-highland-village/issues/13) merged via [PR #15](https://github.com/mu7arram/yemeni-highland-village/pull/15); [issue #16](https://github.com/mu7arram/yemeni-highland-village/issues/16) merged via [PR #18](https://github.com/mu7arram/yemeni-highland-village/pull/18))
- **Current work:** Small independently controllable villager group ([issue #19](https://github.com/mu7arram/yemeni-highland-village/issues/19)) implemented locally for review; [reviewed village water-source concept study (#17)](https://github.com/mu7arram/yemeni-highland-village/issues/17) continues separately as ongoing art work
- **Repository:** `mu7arram/yemeni-highland-village` (public)
- **Tracking:** [Cycle 0 (#1)](https://github.com/mu7arram/yemeni-highland-village/issues/1), [Foundation documentation and configuration review (#3)](https://github.com/mu7arram/yemeni-highland-village/issues/3), [Cycle 1 unit-test foundation (#7)](https://github.com/mu7arram/yemeni-highland-village/issues/7), [Cycle 1 interactive isometric map (#8)](https://github.com/mu7arram/yemeni-highland-village/issues/8), [Deterministic villager movement prototype (#12)](https://github.com/mu7arram/yemeni-highland-village/issues/12), [Image-generation provider decision (#13)](https://github.com/mu7arram/yemeni-highland-village/issues/13), and [Single-villager water-gathering loop (#16)](https://github.com/mu7arram/yemeni-highland-village/issues/16) complete; [Create a reviewed village water-source concept study (#17)](https://github.com/mu7arram/yemeni-highland-village/issues/17) ongoing art work; [Add a small independently controllable villager group (#19)](https://github.com/mu7arram/yemeni-highland-village/issues/19) in review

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

## In progress

- **Current gameplay task:** Small independently controllable villager group ([issue #19](https://github.com/mu7arram/yemeni-highland-village/issues/19)) — three distinct placeholder villagers (`villager-1`, `villager-2`, `villager-3`) with pairwise non-overlapping starting loops, individual pointer/keyboard/roster selection, independent per-villager route/task/progress state sharing the village water stock, two concurrent well-adjacent work positions (`(6, 7)` and `(7, 6)`) with clean rejection when occupied or invalid, deterministic simulation tests (`src/sim/waterGathering.test.ts`), pointer-picking tests (`src/game/pointerInput.test.ts`), and Phaser scene integration tests (`src/game/isometricMapScene.test.ts`), implemented locally in a dedicated gameplay worktree for review.
- **Ongoing art work:** Water-source concept study ([issue #17](https://github.com/mu7arram/yemeni-highland-village/issues/17)) continues separately in its own workflow; placeholder visuals remain in runtime code and Issue #17's art-study files remain untouched.

## Blocked

- None blocking Cycle 1. Manual concept/candidate exploration is approved under `D-009` using an age- and region-eligible Nano Banana model via text-only prompts in the Gemini app (`docs/DECISIONS.md`), while the Gemini API is not eligible for the current under-18 user and audience; production art still requires separate visual, cultural, and rights approval and provenance, and Vercel previews wait on user approval to connect Vercel.

## Not implemented

- General pathfinding, other task or resource types, building placement, local save/load, production art/audio, mobile app, Vercel deployment, and game-facing generative AI.

## Next step

Current gameplay task: [Add a small independently controllable villager group (#19)](https://github.com/mu7arram/yemeni-highland-village/issues/19) (currently implemented locally for review); after review and merge of issue #19, await user selection of the next first-playable cycle task while [issue #17](https://github.com/mu7arram/yemeni-highland-village/issues/17) art work proceeds separately.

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

### Small independently controllable villager group (issue #19, in review)

- `npm test` (`vitest run`): passed (7 test files, 32 tests passed across `src/smoke.test.ts`, `src/world/iso.test.ts`, `src/world/sampleMap.test.ts`, `src/sim/villagerMovement.test.ts`, `src/sim/waterGathering.test.ts`, `src/game/pointerInput.test.ts`, and `src/game/isometricMapScene.test.ts`).
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm run build`: passed (`dist/index.html` 0.94 kB / gzip 0.56 kB, CSS 8.75 kB / gzip 2.42 kB, JS 1,640.44 kB / gzip 439.82 kB; pre-existing Vite >500 KB chunk size warning).
- Browser QA (`vite preview` at `1280×800` and `320×568` mobile emulation): passed with 0 console errors, 0 failed network requests, single `<canvas>` (`868×480` at `1280×800`, `263.2×200` at `320×568`), visible `:focus-visible` outlines, keyboard navigation (`ArrowRight`, `1`, `G`) and DOM roster selection (`Villager 1`, `Villager 2`, `Villager 3`), two concurrent gatherers at distinct well-adjacent tiles (`(6, 7)` and `(7, 6)`) without canvas overlap, independent overhead and DOM progress bars, clean rejection of the 3rd villager while both well spots are occupied (`0 / 2 open`, water remaining `0`), `Water` incrementing `0 -> 2` with both villagers returning to their idle loops, and clean `320×568` wrapping with `>= 44px` controls and no visible clipping/overflow. Limitations: `evaluate_script` was blocked by user deny rule so overflow was verified via layout CSS styles and full-page screenshots rather than `scrollWidth`, and `200%` text scaling / hardware touch events were not tested.
