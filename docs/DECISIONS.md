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

## Open decisions

- Final asset-generation provider and any paid/API workflow.
