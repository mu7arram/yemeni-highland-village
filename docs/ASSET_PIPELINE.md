# Asset pipeline

## Current status

There is no production asset pipeline or generation API configured. Under `D-009` (`docs/DECISIONS.md`), only manual candidate exploration through the Gemini app using text-only prompts and an age- and region-eligible Nano Banana model ([Gemini image help](https://support.google.com/gemini/answer/14286560?hl=en)) is approved. The Gemini API is not eligible for this project's current under-18 user and audience because [Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms) require users to be 18+ and restrict API Clients directed toward or likely to be accessed by under-18s (see `D-009` for cost, credential, and revisit criteria).

## Isolation and credential rules

- Unreviewed candidates live only in ignored `art-workbench/` and must never be imported by `src/` or bundled into `dist/`.
- Image generation is kept separate from coding-model selection and browser runtime code; any future generation CLI/script runs outside the browser using ignored local credentials, never `VITE_*` variables.
- The final runtime asset directory (for approved exports, distinct from master source files) will be selected before promoting the first approved asset.

## Proposed flow

1. Define asset role, technical specification, regional research, and rights.
2. Draft a prompt and references for review in `docs/ASSET_GENERATION_PROMPTS.md`.
3. Keep generated or sourced candidates in ignored `art-workbench/`.
4. Review cultural fit, style, silhouette, scale, and rights with the user.
5. Process only approved candidates into optimized runtime files.
6. Validate format, dimensions, transparency, file size, naming, and anchors.
7. Update `docs/ASSET_MANIFEST.md` and `docs/ASSET_CREDITS.md` before integrating into a scene.

Generation, batch processing, and promotion remain manual and user-approved until a later workflow is designed.
