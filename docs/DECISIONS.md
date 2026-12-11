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
- **Decision:** Use Nano Banana through the Gemini app for manually generated, user-reviewed art candidates instead of setting up an image-generation API/CLI workflow or a separate asset repository right now. Use the model version available to the account and eligible for the user's age and region; official Gemini Apps support states personal accounts require age 13+ (or local digital consent age) to generate images and 18+ to edit images or use newer tiers such as Nano Banana 3, while exact regional availability and Google AI Pro model quotas vary by country/account and remain unverified against final release needs.
- **Reason:** The user's existing Google AI Pro plan provides a low-friction way to explore soft hand-painted storybook concepts and compare candidates without API billing setup, credential management, or a new subscription, while keeping image generation isolated from browser runtime code.
- **Consequences:** Keep candidates in ignored `art-workbench/`, outside runtime code. Use only references with clear upload rights, review Gemini activity/privacy settings before sharing project material, and record model/version, date, prompt, reference rights, and review outcome in `docs/ASSET_GENERATION_PROMPTS.md`. Google's Terms state Google does not claim ownership over original user-generated content, while the user remains responsible for Terms / Prohibited Use Policy compliance and third-party rights; exact commercial game distribution terms for generated/derived assets remain unverified and require checking current provider terms before any production promotion. This decision approves candidate exploration only; production assets still require separate visual, cultural, and rights approval and provenance.

## Open decisions

- Whether to add a paid/API image-generation workflow; the approved starting workflow uses Nano Banana through the Gemini app.
