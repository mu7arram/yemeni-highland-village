# Art workbench (unreviewed candidates only)

This directory isolates unapproved image-generation outputs, style studies, and external asset candidates from the production app.

- Everything inside `art-workbench/` except this `README.md` is ignored by Git (see `.gitignore`).
- Never import files from `art-workbench/` into `src/`, copy them into `public/`, or bundle them into `dist/`.
- Every candidate requires human visual, cultural, and rights review before promotion through `docs/ASSET_PIPELINE.md`, with provenance recorded in `docs/ASSET_MANIFEST.md` and `docs/ASSET_CREDITS.md`.
