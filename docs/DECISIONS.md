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
- **Decision:** Use Nano Banana manually through the Gemini app for user-reviewed concept candidates only, using text-only prompts on a model version eligible for the user's age and region under [Gemini image help](https://support.google.com/gemini/answer/14286560?hl=en) (which states personal accounts require 13+ or local digital consent age to generate images with eligible older Nano Banana models, while **Nano Banana 3 and image editing require 18+** and are therefore **not eligible for continued use** for an under-18 user). Do not adopt an image-generation API/CLI workflow or split into a separate asset repository (`D-006`).
- **Provider and workflow comparison (manual Gemini app vs. API/CLI):**
  - **Cost model:** Manual app use runs on the user's existing Google AI Pro plan within app/plan limits without separate per-image billing, whereas the API bills per token by output resolution and input volume ([Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing/)).
  - **Credential handling:** Manual app use requires no API keys or credential storage in the workspace, whereas an API/CLI workflow requires provisioning and securing API keys outside Git and browser runtime (`VITE_*`) code.
  - **Automation and revisit criteria:** Manual generation avoids premature batch tooling while the visual direction is still being explored; revisit automation or an alternative workflow only when both production sprite volume/repeatability needs and provider eligibility (including age and audience terms) justify it.
  - **Eligibility constraints:** [Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms) require users to be **18+** and prohibit API Clients directed toward or likely to be accessed by under-18 users. The Gemini API is therefore **not eligible for this project's current under-18 user and audience**; do not use adult accounts or age gates as workarounds.
- **Reason:** Given the 18+ restriction on the Gemini API and the zero-setup fit of the existing Google AI Pro plan for early concept exploration, manual app-based text prompting is the only eligible low-friction option for candidate studies while keeping generation isolated from runtime code.
- **Consequences:** Keep candidates in ignored `art-workbench/`, outside runtime code. Use text-only prompts unless current official guidance confirms an age-eligible reference workflow, use only research references with clear rights without uploading third-party images, review privacy and data-retention settings under the [Gemini Apps Privacy Hub](https://support.google.com/gemini/answer/13594961?hl=en) before sharing project material, and record model/version, date, prompt, reference rights, and review outcome in `docs/ASSET_GENERATION_PROMPTS.md`. Under the [Google Terms of Service](https://policies.google.com/terms?hl=en-US), Google does not claim ownership over original user-generated content, while the user remains responsible for Terms compliance and third-party rights; not claiming ownership **does not establish exclusivity or settle commercial-distribution rights**. Exact regional availability, plan quotas, and final commercial game-distribution terms remain unverified and must be checked against current provider terms before any production promotion. Production assets still require separate human visual, cultural, and rights review.

## Open decisions

- Future production-art automation or provider workflow (current Gemini API options are ineligible under the 18+ requirement in [Gemini API Additional Terms](https://ai.google.com/gemini-api/terms); revisit only if both production volume needs and user/audience eligibility change).
