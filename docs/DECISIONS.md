# Decisions

Record important decisions here. Statuses distinguish approved choices from questions that remain open.

## D-001 — Initial setting and presentation

- **Status:** Approved
- **Date:** 2026-12-07
- **Decision:** Start with a fictional rural village inspired by Yemen's western highlands, viewed in 2D isometric, using soft illustrated / hand-painted storybook art.
- **Reason:** This gives the project a coherent regional starting point while leaving room for researched and reviewed details.
- **Consequence:** Do not mix regional styles indiscriminately or describe the fictional setting as a documentary reconstruction.

## D-002 — Browser-first web stack

- **Status:** Approved
- **Date:** 2026-12-07
- **Decision:** Use TypeScript, React, Vite, and Phaser 4 for the browser project.
- **Consequence:** React owns surrounding interface; Phaser owns game rendering and in-world interaction. Keep simulation rules separate from both.

## D-003 — Local-first single-player start

- **Status:** Approved
- **Date:** 2026-12-07
- **Decision:** The initial release is a single-player browser game with local saves and no account or backend requirement.
- **Consequence:** Design a versioned save schema and explain that browser storage belongs to a specific browser origin and device profile.

## D-004 — Mobile packaging later

- **Status:** Approved
- **Date:** 2026-12-07
- **Decision:** Consider Capacitor for iOS and Android only after browser gameplay is stable.
- **Consequence:** Keep touch input and responsive interface needs in view; do not create native projects during foundation work.

## D-005 — Runtime AI and Rust

- **Status:** Deferred
- **Date:** 2026-12-07
- **Decision:** Do not add player-facing generative AI or Rust to the first foundation. Revisit after the initial game direction is more concrete or a measured need appears.
- **Consequence:** Villager behavior can begin with deterministic simulation rules. No AI service or Rust/WASM module is present.

## D-006 — Separate asset repository

- **Status:** Deferred
- **Date:** 2026-12-07
- **Decision:** Revisit whether assets should have a standalone repository after the asset categories, reuse needs, and release workflow are clearer.
- **Consequence:** Keep asset specifications and provenance in this repository for now.

## D-007 — Rights for project-owned code and original media

- **Status:** Approved
- **Date:** 2026-12-09
- **Decision:** Keep project-owned source code and original artwork/audio all rights reserved. Do not apply an open-source or Creative Commons license to them. Third-party materials retain their own licenses and terms.
- **Consequence:** The root `LICENSE` and README state the project policy. Record each asset's source, creator, and license in `docs/ASSET_CREDITS.md`; do not imply that this project owns or relicenses third-party material.

## D-008 — Isometric map and projection conventions

- **Status:** Approved
- **Date:** 2026-12-10
- **Decision:** Use a 2:1 isometric projection with a `128×64` logical ground tile and an initial `16×16` flat navigation grid. Keep terraces as visual layers (upper, middle, lower), allowing stone retaining walls to block cells without adding elevation levels, ramps, or height-dependent pathfinding. Anchor visuals at ground contact, separate building/prop footprints from art with deterministic anchor-based depth sorting, and use code-drawn geometric placeholders until art assets are approved.
- **Consequence:** Grid/world/screen projection and camera clamping live in `src/world/iso.ts` independently of Phaser and React; `Phaser.Scale.RESIZE` keeps the canvas proportional to its container without stretching; no unapproved production art enters runtime folders.

## D-009 — Image-generation provider and candidate workflow

- **Status:** Approved
- **Date:** 2026-12-11
- **Decision:** Use Nano Banana manually through the Gemini app for user-reviewed concept candidates only, using text-only prompts under [Gemini image help](https://support.google.com/gemini/answer/14286560?hl=en). Do not adopt an image-generation API/CLI workflow or split into a separate asset repository (`D-006`).
- **Provider and workflow comparison (manual Gemini app vs. API/CLI):**
  - **Cost model:** Manual app use runs on the user's existing Google AI Pro plan within app/plan limits without separate per-image billing, whereas the API bills per token by output resolution and input volume ([Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing/)).
  - **Credential handling:** Manual app use requires no API keys or credential storage in the workspace, whereas an API/CLI workflow requires provisioning and securing API keys outside Git and browser runtime (`VITE_*`) code.
  - **Automation and revisit criteria:** Manual generation avoids premature batch tooling while the visual direction is still being explored; revisit automation or an alternative workflow only when production sprite volume/repeatability needs and provider terms justify it.
- **Reason:** Given the zero-setup fit of the existing Google AI Pro plan for early concept exploration, manual app-based text prompting is a low-friction option for candidate studies while keeping generation isolated from runtime code.
- **Consequences:** Keep candidates in ignored `art-workbench/`, outside runtime code. Use text-only prompts, use only research references with clear rights without uploading third-party images, review privacy and data-retention settings under the [Gemini Apps Privacy Hub](https://support.google.com/gemini/answer/13594961?hl=en) before sharing project material, and record model/version, date, prompt, reference rights, and review outcome in `docs/ASSET_GENERATION_PROMPTS.md`. Under the [Google Terms of Service](https://policies.google.com/terms?hl=en-US), Google does not claim ownership over original user-generated content, while the user remains responsible for Terms compliance and third-party rights; not claiming ownership **does not establish exclusivity or settle commercial-distribution rights**. As decided by the project owner on 2026-12-24, generated pictures are recorded as owned by `mu7arram`, and commercial-distribution terms need checking only if commercial release is planned (see `docs/ASSET_CREDITS.md`). Production assets still require separate human visual, cultural, and rights review.

## D-010 — Daily food and water shortage rule

- **Status:** Approved
- **Date:** 2026-12-24
- **Decision:** Keep shortages cozy and recoverable without illness, villagers leaving, death, or lost buildings. Each growing round consumes `1` water when it starts (not refunded if the villager leaves) and waits at the plot if water is `0`. Once goals 1 to 6 of the `First village chapter` have all been met (including when the guide is skipped; completed chapters always count as active), each dawn consumes `1` food and `1` water per villager (`3` of each), never going below zero. If food or water is short at dawn, villagers become tired until the next dawn with enough of both: gathering, growing, and building take twice as long (`2×`), while walking speed stays unchanged.
- **Reason:** Gives players a meaningful reason to balance water carrying and farming while keeping mistakes gentle and always recoverable even from `0` food and `0` water.
- **Consequence:** Store `isTired` in the versioned village save (updated only at dawn) so mid-day chapter milestones never trigger tiredness immediately. Protect new players from drinking/tiredness until goals 1–6 are met, keep Goal 7 food-only, and show days remaining plus evening/night pre-dawn shortage warnings.

## D-011 — Village soundscape via approved audio files and Web Audio

- **Status:** Approved
- **Date:** 2026-12-26 (supersedes the 2026-12-24 synthesized-only policy)
- **Decision:** Integrate the owner-selected exported `.m4a` (AAC-LC) audio clips in `public/assets/audio/` — 18 generated with OpenAI Sound and 1 CC0 field recording by Félix Blume ([Freesound #705300](https://freesound.org/people/felix.blume/sounds/705300/)) — mixed at runtime with the browser's Web Audio API. Preserve untouched originals in ignored `art-workbench/set-03-village-soundscape/originals/`. المهاجل, music, recorded speech, and singing remain out of scope.
- **Reason:** Replaces the earlier oscillator/noise synthesis with warmer, natural highland ambience, occasional animal/bird calls, and grounded work cues while staying under `1 MiB` (`979.1 KiB`) with zero new runtime dependencies.
- **Consequence:** Sound defaults on at a modest volume (`35%`), unlocks on the first click, tap, or key press, pauses when the tab is hidden, persists mute/volume separately in `localStorage` (falling back safely if unavailable), skips missing or failed audio files gracefully without blocking gameplay, and keeps every sound paired with a visible equivalent. Ambient scheduling does not touch simulation state or saves. Music, المهاجل, recorded speech, and singing remain deferred until separately decided.

## D-012 — Deterministic BFS route finding for the 16×16 map

- **Status:** Approved
- **Date:** 2026-12-24
- **Decision:** Replace authored per-villager connector paths with one shared deterministic breadth-first shortest-path route finder (`src/sim/pathfinding.ts`) on the 4-direction `16×16` grid, breaking ties in a fixed cardinal order (`north`, `east`, `south`, `west`). Protect all work spots, unfinished sites, growing fields, villager home spots, idle loops, and villagers from being cut off from the footpath or shut in by new buildings.
- **Reason:** Hand-authored connectors broke as soon as buildings blocked them, allowed houses to shut each other in (~1 in 10 in random fills), and could not scale to 9 villagers or multiple dynamic fields.
- **Consequence:** Identical village layouts always yield identical shortest routes. Existing v1–v6 saves with older non-shortest routes continue to load and walk cleanly without jumping.

## D-013 — Save schema v7 for village growth, multi-field farming, and second chapter

- **Status:** Approved
- **Date:** 2026-12-24
- **Decision:** Raise the IndexedDB save schema from `6` to `7` (`src/sim/villageSave.ts`) while migrating versions `1`–`6` cleanly. Add `kind: BuildingKind` (`placeholder-structure`, `growing-field`, `rain-cistern`), `completedSequence`, `nextCompletedSequence`, `arrivedFamilies`, per-villager `homeCell`, `fieldStates` (per-field `watered` and `workTicksElapsed`), `secondChapter`, and `lastUpkeep.{villagersFed, cisternWaterAdded, arrivedFamilyHouseId, arrivedVillagerIds}`.
- **Reason:** Supports variable population (`3` to `9`), oldest-finished-house family arrivals without double-spawning, independent multi-field progress, Rain Cistern dawn water bonuses, and second-chapter tracking while keeping older saves playable.
- **Consequence:** Loader checks villager count against `3 + arrivedFamilies.length * 2` and checks `lastUpkeep` against `villagersFed` (allowing `remainingWater` to rise by `cisternWaterAdded`). Shut-in completed houses from older saves load cleanly, count as homes, and place arriving family members on the nearest reachable distinct free cells.

## D-014 — Full-window map with controls on top

- **Status:** Implemented in [PR #52](https://github.com/mu7arram/yemeni-highland-village/pull/52) on 2026-12-25.
- **Date:** 2026-12-24
- **Decision:** The map fills the browser window and the page never scrolls. Controls sit on top of the map, with one panel open at a time. A separate button uses the browser's own full-screen mode where it exists.
- **Reason:** The map was a small box in a long page, so players had to scroll between the village and its controls.
- **Consequence:** New features need a place in an existing panel or the bar above the menu, not a new page section. Land outside the `16×16` map is scenery only. A larger playable map is a separate decision, because it affects routes and saves.

## D-015 — Villager 1 walk atlas, 47 ticks/cell pace, and save schema v8 migration

- **Status:** Approved and released ([issue #74](https://github.com/mu7arram/yemeni-highland-village/issues/74), [PR #75](https://github.com/mu7arram/yemeni-highland-village/pull/75), `7c44a0c`)
- **Date:** 2027-01-01
- **Decision:** Integrate Villager 1's accepted Revision 3 Variant B 128 px walk atlas (`public/assets/village/villager-1-walk-atlas.webp` + minimal Phaser JSON metadata) strictly for `villager-1` (`villager-2`..`villager-9` remain static), set `DEFAULT_TICKS_PER_CELL = 47` (`940 ms`/cell at `20 ms`/tick) for all walkers and arriving families, and raise the save schema from `v7` to **v8** with an explicit one-time migration rescaling legacy `35`-tick `segmentTick` values (`Math.round(old * 47 / 35)`) while keeping work counters, inventories, day ticks, and chapters unchanged.
- **Reason:** Owner preferred `47` ticks/cell and `128 px` atlas resolution on both iPhone 14 Pro and Galaxy S9 during Issue #73 preview testing; explicit v8 migration prevents existing v1–v7 saves from jumping backward inside their current tile.
- **Consequence:** Transient animation state stays out of saves. `villager-1.webp` remains for static fallback and shared characters (`villager-4`, `villager-7`). Southbound movement mirrors front-facing frames horizontally (swapping satchel side and upper-left lighting). No economy rebalancing is included; frequent-swap stress tests amplify travel overhead at `47` ticks/cell (`18/6/15` → `4/0/7` at `600`-tick swaps; `0` shortages at `1200`-tick swaps).

## Open decisions

- Future production-art automation or provider workflow (revisit when production volume needs and provider terms warrant it).
- Music source, rights, and cultural fit (left out until separately decided).

### Pre-rendered character animation

**Future recommendation pending evaluation and owner approval.** Hybrid 2D remains the current production technique. Ideally evaluate this option before substantial investment in additional character or animal animation sets. The study needs separate approval. This record authorizes no 3D implementation, engine migration, artwork replacement or change to the current cycle.

**Proposed workflow.** Create original stylized Yemeni characters and animals in Blender with hand-painted textures. Use skeletal rigs, animation blending and inverse kinematics for natural movement and planted feet. Render multiple isometric directions through an orthographic camera and export optimized transparent sprite atlases for Phaser. Retain editable models, rigs and textures for reuse and possible future real-time 3D or 2.5D rendering.

**Isolated comparison.** Limit the proposed study to one villager. Compare the Blender renders with the shipped Villager 1 atlas from D-015 on identical routes at 47 ticks per cell, matching camera, display size and zoom. Include walking, turns, stops and work arrivals. Keep the experiment outside production.

- Review anatomy, foot contact, directional transitions and consistency of clothing, lighting and accessories. Preserve Yemeni cultural identity and the village’s hand-painted style.
- Compare authoring and revision time, reuse of rigs and motion, and the effort to extend each technique to additional characters and animals.
- Compare download size, decoded texture memory and frame times on the iPhone 14 Pro and Galaxy S9 at normal and maximum zoom.

Present the trade-offs for owner review before any adoption decision.
