# Asset pipeline

## Current status

There is no production asset pipeline or generation API configured. Nano Banana through the Gemini app is approved for manual candidate exploration only (D-009).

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
